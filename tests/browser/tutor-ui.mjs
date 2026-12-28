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
  const fake = fakeAccounts();
  const s = await openSite(browser, site, fake, { goToNotes: false, viewport: { width: 1360, height: 850 }, path: '/owner.html', whoami: { status: 403, body: { error: 'owner_only', owner: false } }, ...options });
  await s.page.emulateMedia({ reducedMotion: 'reduce' });
  try { await fn(s.page); assert.deepEqual(s.errors, []); passed++; console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); }
  await s.close();
}
const go = async (page, hash, wait) => { await page.evaluate((h) => { window.location.hash = h; }, hash); if (wait) await page.waitForSelector(wait); };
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
  assert.deepEqual(await page.locator('.tutor-part > h2').allTextContents(), ['Understand it', 'Worked examples', 'Where people lose marks', 'How SQA has asked it', 'How it could be asked next', 'Check yourself']);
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
