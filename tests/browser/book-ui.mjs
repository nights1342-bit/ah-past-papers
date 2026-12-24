// Checks the question book (#book, owner copy only) in a real browser: that nothing is missing from it, that it opens like a past paper, and the PDF.
// Run with:  node tests/browser/book-ui.mjs   (needs Playwright; it is skipped without it)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, playwright, serveSite, fakeAccounts, openSite, until } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('skipped: Playwright is not installed'); process.exit(0); }
const site = await serveSite();
const browser = await pw.chromium.launch();
let failed = 0;
async function test(name, options, fn) {
  const s = await openSite(browser, site, fakeAccounts(), { goToNotes: false, viewport: { width: 1360, height: 900 }, path: '/owner.html', ...options });
  try { await s.page.emulateMedia({ reducedMotion: 'reduce' }); await fn(s.page, s); assert.deepEqual(s.errors, []); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack.split('\n').slice(0, 6).join('\n     ')}`); }
  await s.close();
}
const go = async (page, hash) => { await page.evaluate((h) => { window.location.hash = h; }, hash); await page.waitForTimeout(200); };
const text = (page, sel) => page.locator(sel).first().textContent();
const drawn = (page, sel) => page.waitForFunction((q) => { const c = document.querySelector(q); return c && c.width === 1000 && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 0 && v < 100); }, sel);
const pick = (page, label) => page.locator('.q-parts label', { hasText: label }).locator('select');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

await test('the student copy has no question book: not in the menu, on the home page or at its address', { path: '/index.html' }, async (page) => {
  assert.equal(await page.locator('a[href="#book"], #tab-book').count(), 0);
  assert.ok(!(await page.locator('body').innerText()).includes('Question book'));
  await go(page, '#book');
  assert.equal(await page.locator('.book-make').count(), 0);
  await go(page, '#maths/practice/every-question');
  assert.equal(await page.locator('.practice').count(), 0);
});

await test('the page counts every question of every source', {}, async (page) => {
  await go(page, '#book');
  await page.getByLabel('Whole subjects').check();
  const groups = await page.locator('.book-groups').innerText();
  const papers = Object.values(JSON.parse(`[${html.split('\n').filter((l) => /^\{"id":"(maths|physics|mechanics)-/.test(l)).map((l) => l.replace(/,$/, '')).join(',')}]`)).reduce((n, p) => n + (p.questions || []).length, 0);
  const pdfs = fs.readdirSync(path.join(ROOT, 'extra'), { recursive: true }).filter((f) => f.endsWith('.pdf')).length;
  assert.match(groups, new RegExp(`Past papers ${papers.toLocaleString('en-GB')} questions`));
  assert.match(groups, /Past Paper Style Questions 600 questions/);
  assert.match(groups, /Grade A Challenge 120 questions/);
  assert.match(groups, new RegExp(`Extra Questions ${pdfs - 17} PDFs`), '17 of them only repeat the back of another one');
  assert.doesNotMatch(await text(page, '#main-panel'), /flashcard/i);
});

await test('it opens like a past paper: boxes at the top, then the sketch pad, then Mark my working', { signedInAs: 'owner-1', whoami: { status: 200, body: { owner: true, provider: 'workers-ai' } } }, async (page) => {
  await go(page, '#book');
  await page.click('.book-open a:has-text("Physics")');
  await drawn(page, '.q-card .q-canvas');
  for (const source of ['papers', 'style', 'challenge', 'extra']) {
    await pick(page, 'Questions from').selectOption(source);
    await drawn(page, '.q-card .q-canvas');
    await until(() => page.locator('.mark-card').isVisible(), 'the marking card');
    const tops = await page.evaluate(() => ['.q-strip', '.q-card', '.ink-pad', '.mark-card'].map((q) => document.querySelector(q).getBoundingClientRect().top));
    assert.deepEqual(tops, [...tops].sort((a, b) => a - b), `${source}: the order on the page`);
    assert.match(await text(page, '.mark-target'), /^Marking: .*Physics/, source);
    await page.click('.q-strip button:nth-child(2)');
    await drawn(page, '.q-card .q-canvas');
    assert.equal(await page.locator('.q-strip [aria-current]').innerText(), '2');
    await page.click('.q-show');
    await page.waitForFunction(() => { const c = document.querySelector('.q-answer canvas'); return c && c.width > 0; });
    await page.click('.q-show');
  }
});

await test('Next goes on into the next paper, and marks are the ones of the rest of the site', {}, async (page) => {
  await go(page, '#mechanics/practice/every-question');
  const first = await pick(page, 'Paper, topic').inputValue();
  const boxes = await page.locator('.q-strip button').count();
  await page.keyboard.press('c');
  await page.click('.q-strip button:last-child');
  await page.click('.q-bar .go');
  assert.equal(await pick(page, 'Paper, topic').inputValue(), String(Number(first) + 1));
  assert.equal(await page.evaluate(() => window.location.hash), `#mechanics/practice/every-question/${boxes + 1}`);
  await page.locator('.q-near a').first().click();
  await page.locator('.q-else a').first().click();
  await until(async () => (await page.locator('.q-parts').count()) === 0, 'the paper by itself');
  assert.equal(await page.locator('.q-strip .is-c').count(), 1);
  await go(page, '#mechanics/practice/every-question/99999');
  assert.equal(await page.locator('.practice').count(), 1, 'an address past the end still opens');
});

await test('a page of a PDF that was marked wrong is on the Failed list, by name', {}, async (page) => {
  await go(page, '#mechanics/practice/every-question');
  await pick(page, 'Questions from').selectOption('extra');
  await page.keyboard.press('w');
  await go(page, '#failed');
  assert.match(await text(page, '.failed-item'), /Friction and inclined planes, Homework 6/);
});

await test('it makes one PDF with the questions and the answers, and Stop stops it', {}, async (page) => {
  await go(page, '#book');
  await page.getByLabel('Whole subjects').check();
  await page.click('.book-make');
  await page.getByRole('button', { name: 'Stop' }).click();
  await until(async () => /Stopped/.test(await page.locator('.book-page').innerText()), 'it to stop');
  for (const l of ['Maths', 'Physics']) await page.getByLabel(l, { exact: true }).uncheck();
  for (const l of [/^Past papers/, /^Past Paper Style/, /^Extra/]) await page.getByLabel(l).uncheck();
  await page.click('.book-make');
  await page.waitForSelector('.book-done', { timeout: 60000 });
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('.book-done a')]);
  const pdf = fs.readFileSync(await d.path()).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-') && pdf.endsWith('%%EOF\n'));
  assert.equal((pdf.match(/\/Subtype \/Image/g) || []).length, 40 * 2, 'a question and an answer for each');
  assert.ok(!/could not be loaded/.test(pdf));
});

// The questions of the past papers on a topic, from the data itself.
const onTopic = (id) => html.split('\n').filter((l) => /^\{"id":"(maths|physics|mechanics)-/.test(l)).map((l) => JSON.parse(l.replace(/,$/, ''))).flatMap((p) => p.questions || []).filter((q) => q.topicIds.includes(id)).length;
const bookPicks = (page) => page.locator('.book-topic select');

await test('one topic of a subject, from every source: the PDF has what the page counts', {}, async (page) => {
  await go(page, '#book');
  await bookPicks(page).nth(0).selectOption('physics');
  await bookPicks(page).nth(1).selectOption('p-kinematics');
  const papers = onTopic('p-kinematics');
  const groups = await text(page, '.book-groups');
  assert.ok(groups.includes(`Past papers ${papers} questions`), groups);
  assert.match(groups, /Past Paper Style Questions 10 questions/);
  assert.match(groups, /Grade A Challenge 2 questions/);
  const pages = Number(/Extra Questions (\d+) pages/.exec(groups)[1]);
  assert.ok(pages >= 8);
  await page.click('.book-make');
  await page.waitForSelector('.book-done', { timeout: 90000 });
  assert.match(await text(page, '.book-done h2'), /Kinematic relationships is ready/);
  const [d] = await Promise.all([page.waitForEvent('download'), page.click('.book-done a')]);
  assert.equal(d.suggestedFilename(), 'physics-kinematic-relationships.pdf');
  const pdf = fs.readFileSync(await d.path()).toString('latin1');
  assert.equal((pdf.match(/\/Subtype \/Image/g) || []).length, (papers + 12) * 2 + pages);
  assert.ok(!/could not be loaded/.test(pdf));
});

await test('a topic can be answered on the site: one row of boxes for each source, and only that topic', {}, async (page) => {
  await go(page, '#book');
  await bookPicks(page).nth(0).selectOption('mechanics');
  await bookPicks(page).nth(1).selectOption('k-projectiles');
  await page.click('.book-boxes');
  await drawn(page, '.q-card .q-canvas');
  assert.equal(await page.locator('.q-strip button').count(), onTopic('k-projectiles'));
  assert.equal(await page.evaluate(() => window.location.hash), '#mechanics/practice/every-question-k-projectiles/1');
  await pick(page, 'Questions from').selectOption('extra');
  await drawn(page, '.q-card .q-canvas');
  assert.match(await text(page, '.q-head'), /Page \d+ of \d+/);
  assert.equal(await page.locator('.q-strip [aria-current]').innerText(), '1');
  await pick(page, 'Topic').selectOption('k-shm');
  await until(() => page.evaluate(() => window.location.hash.includes('every-question-k-shm')), 'the other topic');
  await pick(page, 'Topic').selectOption({ label: 'Every topic' });
  await until(async () => (await pick(page, 'Paper, topic').count()) === 1, 'the whole subject');
  await go(page, '#physics/practice/every-question-k-shm');
  assert.equal(await page.locator('.practice').count(), 0, 'a topic of another subject opens nothing');
});

await browser.close();
await site.close();
process.exitCode = failed ? 1 : 0;
