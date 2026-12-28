// Checks the Tutor in a real browser: the topic lists, the sliders of an experiment, worked examples, the quiz, "I understand this", and phone width.
// Run with:  node tests/browser/tutor-ui.mjs   (needs Playwright; it is skipped without it)
import assert from 'node:assert/strict';
import { readSiteData } from '../../tools/site-data.mjs';
import { html } from '../_sections.mjs';
import { playwright, serveSite, fakeAccounts, openSite } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('skipped: Playwright is not installed'); process.exit(0); }
const site = await serveSite();
const browser = await pw.chromium.launch();
let passed = 0;
let failed = 0;
async function test(name, options, fn) {
  const fake = options.fake || fakeAccounts();
  const s = await openSite(browser, site, fake, { goToNotes: false, viewport: { width: 1360, height: 850 }, path: '/owner.html', whoami: { status: 403, body: { error: 'owner_only', owner: false } }, ...options });
  await s.page.emulateMedia({ reducedMotion: 'reduce' });
  try { await fn(s.page, fake); assert.deepEqual(s.errors, []); passed++; console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); }
  await s.close();
}
const go = async (page, hash, wait) => { await page.evaluate((h) => { window.location.hash = h; }, hash); if (wait) await page.waitForSelector(wait); };
const owner = { signedInAs: 'user-1', whoami: { status: 200, body: { owner: true, provider: 'workers-ai' } } };
const letGo = (page, lab, name) => page.locator(lab).locator('.lab-ctl', { hasText: name }).locator('input[type="range"]').dispatchEvent('change');
const slide = (page, lab, name, value) => page.locator(lab).locator('.lab-ctl', { hasText: name }).locator('input[type="range"]').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, String(value));

await test('the student copy has no Tutor: not in the menu, the pages or search, and an old link opens Home', { path: '/index.html', whoami: undefined }, async (page) => {
  for (const hash of ['#home', '#mechanics', '#mechanics/topics/k-projectiles', '#whatsnew']) {
    await go(page, hash);
    await page.waitForTimeout(120);
    assert.equal(await page.locator('a[href*="tutor/"], a[href="#tutor"], [data-tab="tutor"]').count(), 0, hash);
  }
  await go(page, '#tutor/k-projectiles');
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.lab, .tutor').count(), 0);
});

await test('the Tutor is the ninth book on the shelf: its cover is there, it counts the topics understood, and it opens the Tutor', {}, async (page) => {
  assert.equal(await page.locator('.shelf-book').count(), 9);
  await page.hover('[data-book="tutor"]');
  assert.match(await page.locator('.shelf-info').textContent(), /60 topics explained, 0 of 60 understood/);
  await page.waitForFunction(() => document.querySelector('[data-book="tutor"] img').naturalWidth === 640);
  await go(page, '#tutor/k-projectiles', '.tutor-hero');
  await page.getByRole('button', { name: 'I understand this' }).first().click();
  await go(page, '#home', '.shelf-info');
  assert.match(await page.locator('.shelf-info').textContent(), /60 topics explained, 1 of 60 understood/);
  await page.locator('.shelf-filters button', { hasText: 'Tutor' }).click();
  assert.equal(await page.locator('.shelf li:visible').count(), 1);
  await page.click('.open-book');
  await page.waitForSelector('.tutor .lib-card');
  assert.equal(await page.evaluate(() => window.location.hash), '#tutor');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await go(page, '#home', '[data-book="tutor"]');
  assert.match(await page.locator('.shelf-info h2').textContent(), /^Tutor$/, 'the book that was out is still out');
  await page.click('[data-book="tutor"]');
  await page.waitForSelector('.tutor .lib-card');
  await page.waitForFunction(() => !document.querySelector('.fly'));
});

await test('the Tutor opens from the menu, lists every topic of a subject, and a topic opens from there', {}, async (page) => {
  await page.click('[data-tab="tutor"], a[href="#tutor"]');
  await page.waitForSelector('.tutor .lib-card');
  assert.equal(await page.locator('.tutor .lib-card').count(), 3);
  assert.ok(await page.locator('a[href^="#tutor/lab/"]').count() >= 60);
  await page.click('.tutor .lib-card[href="#tutor/mechanics"]');
  await page.waitForSelector('.tutor-card');
  assert.equal(await page.locator('.tutor-card').count(), 20);
  await page.click('.tutor-card[href="#tutor/k-projectiles"]');
  await page.waitForSelector('.lab-pic svg');
  assert.deepEqual(await page.locator('.tutor-part > h2').allTextContents(), ['Understand it', 'Worked examples', 'Where people lose marks', 'How SQA has asked it', 'How it could be asked next', 'Check yourself', 'Ask the tutor']);
});

await test('moving a slider changes the drawing, the numbers and the working, and Reset puts them back', {}, async (page) => {
  await go(page, '#tutor/lab/projectile', '.lab-pic svg');
  await page.waitForSelector('.lab-work .katex');
  const all = async () => [await page.locator('.lab-pic').innerHTML(), await page.locator('.lab-now').innerText(), await page.locator('.lab-work-lines').innerText()];
  const before = await all();
  await slide(page, '.lab', 'Angle of projection', 60);
  await page.waitForTimeout(150);
  const after = await all();
  for (const i of [0, 1, 2]) assert.notEqual(after[i], before[i]);
  await page.locator('.lab', { hasText: 'Throw it and see' }).getByRole('button', { name: /^Reset/ }).click();
  await page.waitForTimeout(150);
  assert.deepEqual(await all(), before);
});

await test('Play runs the experiment, and leaving the page stops it', {}, async (page) => {
  await go(page, '#tutor/lab/projectile', '.lab-pic svg');
  const before = await page.locator('.lab-now').innerText();
  await page.click('.lab-play');
  await page.waitForTimeout(500);
  assert.notEqual(await page.locator('.lab-now').innerText(), before);
  await go(page, '#home', '.today-cards, .lib-card');
  assert.equal(await page.locator('.lab').count(), 0);
});

await test('a worked example comes one step at a time, and the quiz says why', {}, async (page) => {
  await go(page, '#tutor/p-shm', '.eg');
  const eg = page.locator('.eg').first();
  assert.equal(await eg.locator('.eg-steps li').count(), 0);
  await eg.locator('.btn.go').click();
  assert.equal(await eg.locator('.eg-steps li').count(), 1);
  await eg.getByRole('button', { name: 'Show all' }).click();
  assert.ok(await eg.locator('.eg-steps li').count() > 3);
  const quiz = page.locator('.quiz').first();
  await quiz.getByRole('button', { name: 'greatest' }).click();
  assert.match(await quiz.locator('.quiz-said').innerText(), /^Not quite/);
  await quiz.getByRole('button', { name: 'zero' }).click();
  assert.match(await quiz.locator('.quiz-said').innerText(), /^Yes/);
});

await test('"I understand this" is kept, and a past question opens from the lesson', {}, async (page) => {
  await go(page, '#tutor/m-matrices', '.tutor-done');
  await page.click('.tutor-done');
  assert.equal(await page.locator('.tutor-done').getAttribute('aria-pressed'), 'true');
  await page.reload(); // a fresh visit opens on Home
  await page.waitForSelector('.today-cards, .lib-card');
  await go(page, '#tutor/m-matrices', '.tutor-done');
  assert.equal(await page.locator('.tutor-done').getAttribute('aria-pressed'), 'true');
  await go(page, '#tutor/maths', '.tutor-card');
  assert.match(await page.locator('.subject-head').innerText(), /^Maths tutor\s+1 of 21/);
  await go(page, '#tutor/m-matrices', '.asked-links a');
  const href = await page.locator('.asked-links a').first().getAttribute('href');
  assert.match(href, /^#maths\/practice\//);
  await page.locator('.asked-links a').first().click();
  await page.waitForFunction((h) => window.location.hash.startsWith(h), href);
});

await test('a target is hit only when the slider is let go, and what may not move is held', {}, async (page) => {
  await go(page, '#tutor/lab/swing', '.lab-pic svg');
  await page.locator('.lab-goals').getByRole('button', { name: 'Try it' }).first().click();
  assert.match(await page.locator('.lab-goal-said').innerText(), /^Not yet/);
  await slide(page, '.lab', 'Starting angle', 60);
  assert.match(await page.locator('.lab-goal-said').innerText(), /Let go/);
  await letGo(page, '.lab', 'Starting angle');
  assert.match(await page.locator('.lab-goal-said').innerText(), /^You did it/);
  await go(page, '#tutor/lab/projectile', '.lab-goals');
  await page.locator('.lab-goals').getByRole('button', { name: 'Try it' }).first().click();
  assert.match(await page.locator('.lab-pic').innerHTML(), /land here/);
  assert.equal(await page.locator('.lab-ctl', { hasText: 'Height of the launch' }).locator('input').isDisabled(), true);
  await page.getByRole('button', { name: 'Show me one way' }).click();
  assert.match(await page.locator('.lab-goal-said').innerText(), /^You did it/);
  await page.locator('.lab-goal').getByRole('button', { name: 'Done' }).click();
  assert.equal(await page.locator('.lab-ctl', { hasText: 'Height of the launch' }).locator('input').isDisabled(), false);
  assert.doesNotMatch(await page.locator('.lab-pic').innerHTML(), /land here/);
});

await test('marking a question wrong leads to the part of the lesson about it, and Correct takes the link away', {}, async (page) => {
  await go(page, '#maths/practice/maths-2026-p1/3', '.q-bar');
  assert.equal(await page.locator('.q-back').isVisible(), false);
  await page.click('.q-mark.is-w');
  const link = page.locator('.q-back a', { hasText: "De Moivre's theorem" });
  await link.waitFor();
  await page.click('.q-mark.is-c');
  assert.equal(await page.locator('.q-back').isVisible(), false);
  await page.click('.q-mark.is-w');
  await link.click();
  await page.waitForSelector('.is-found');
  assert.match(new URL(page.url()).hash, /^#tutor\/m-complex-polar\/s\d+$/);
  assert.equal(await page.locator('.is-found').innerText(), "De Moivre's theorem");
  await page.waitForFunction(() => { const y = document.querySelector('.is-found').getBoundingClientRect().top; return y > 0 && y < 300; });
});

await test('a wrong quiz answer has a button back to that part of the page', {}, async (page) => {
  await go(page, '#tutor/p-shm', '.quiz');
  await page.locator('.quiz').first().getByRole('button', { name: 'greatest' }).click();
  await page.locator('.quiz').first().getByRole('button', { name: /^Read that part again/ }).click();
  assert.equal(await page.locator('h3.is-found').count(), 1);
});

const shared = fakeAccounts();
await test('"I understand this" goes to the account, with the marks from before, and no flashcard is touched', { ...owner, fake: shared }, async (page, fake) => {
  await page.evaluate(() => localStorage.setItem('ah-tutor-v1', JSON.stringify({ 'm-proof': 1 })));
  await go(page, '#tutor/p-shm', '.tutor-done');
  await page.click('.tutor-done');
  assert.match(await page.locator('.tutor-when').innerText(), /^It asks you again on \d+ \w+\.$/);
  const t0 = Date.now();
  while (Object.keys(fake.db.cards.get('user-1')?.cards || {}).length < 2 && Date.now() - t0 < 8000) await page.waitForTimeout(100);
  const row = fake.db.cards.get('user-1');
  assert.deepEqual(Object.keys(row.cards).sort(), ['tutor/m-proof', 'tutor/p-shm']);
  assert.equal(await page.evaluate(() => localStorage.getItem('ah-tutor-v1')), null);
  await go(page, '#flashcards', '.deck-counts');
  assert.match(await page.locator('.deck-counts .is-known').first().innerText(), /^0/);
  row.cards['tutor/p-shm'].d = '2020-01-01'; // time goes by
  row.cards['tutor/p-shm'].t += 1;
});
await test('on another device it is there too, and when the time comes it asks again', { ...owner, fake: shared }, async (page) => {
  await page.waitForSelector('.today-tutor');
  assert.equal((await page.locator('.today-tutor').innerText()).trim(), '1 topic to check again');
  await page.click('.today-tutor');
  await page.click('.tutor-check a[href="#tutor/p-shm"]');
  await page.locator('.tutor-again').getByRole('button', { name: 'Yes, I still do' }).click();
  assert.equal(await page.locator('.tutor-done').getAttribute('aria-pressed'), 'true');
  await go(page, '#tutor', '.lib-card');
  assert.equal(await page.locator('.tutor-check').count(), 0);
});

await test('the owner can ask the tutor: the lesson and the sliders go with the question, and the maths is drawn', owner, async (page) => {
  const sent = [];
  let fail = false;
  await page.route(/workers\.dev\/mark$/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    sent.push(JSON.parse(route.request().postData()));
    const headers = { 'access-control-allow-origin': '*', 'content-type': 'application/x-ndjson' };
    return route.fulfill({ status: 200, headers, body: fail ? '{"t":"error","code":"quota_used"}\n' : '{"t":"text","d":"Because $\\\\sin 2\\\\theta$ is **the same**.\\n- <img src=x onerror=alert(1)>"}\n{"t":"done","truncated":false}\n' });
  });
  await go(page, '#tutor/k-projectiles', '.ask:not([hidden])');
  await slide(page, '.lab[data-lab="projectile"] >> nth=0', 'Angle of projection', 61);
  await page.fill('.ask textarea', 'Why are there two angles?');
  await page.press('.ask textarea', 'Enter');
  await page.waitForSelector('.ask-answer .katex');
  assert.equal(await page.locator('.ask-answer img').count(), 0);
  assert.equal(await page.locator('.ask-answer strong').innerText(), 'the same');
  assert.equal(sent[0].task, 'tutor');
  assert.match(sent[0].turns[0].content, /Why are there two angles\?[\s\S]+Angle of projection 61°/);
  await page.locator('.ask-ready button', { hasText: 'Test me' }).click();
  await page.waitForFunction(() => document.querySelectorAll('.ask-answer .katex').length === 2);
  assert.equal(sent[1].turns.length, 3);
  fail = true;
  await page.fill('.ask textarea', 'And now?');
  await page.click('.ask button[type="submit"]');
  await page.waitForFunction(() => /free allowance/.test(document.querySelector('.ask').textContent));
  assert.equal(await page.inputValue('.ask textarea'), 'And now?');
  assert.equal(await page.locator('.ask-one').count(), 2);
});
await test('anyone else sees no box to type in', {}, async (page) => {
  await go(page, '#tutor/k-projectiles', '.ask-box');
  assert.equal(await page.locator('.ask').isVisible(), false);
  assert.match(await page.locator('.ask-box').innerText(), /Log in/);
});

await test('nothing goes off the side of a phone, on any topic', { viewport: { width: 360, height: 780 } }, async (page) => {
  await go(page, '#tutor', '.tutor .lib-card');
  const ids = Object.values(readSiteData(html).topics).flat().map((t) => t.id);
  for (const at of ['', '/maths', '/physics', '/mechanics', ...ids.map((id) => `/${id}`)]) {
    await go(page, `#tutor${at}`);
    await page.waitForTimeout(at.includes('-') ? 90 : 60);
    const wide = await page.evaluate(() => {
      const w = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth > w) return 'the page itself';
      const out = [...document.querySelectorAll('.tutor .card, .tutor .lab, .tutor .btn, .tutor .card-text, .tutor .tutor-card')].find((el) => el.getBoundingClientRect().right > w + 1);
      return out ? out.textContent.slice(0, 80) : '';
    });
    assert.equal(wide, '', at);
  }
});

await browser.close();
await site.close();
console.log(`\n${passed} checks passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
