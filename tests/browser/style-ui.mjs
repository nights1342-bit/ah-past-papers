// Checks the Past Paper Style Questions book and the textbook on the shelf in a real browser, on both copies of the site.
// Run with:  node tests/browser/style-ui.mjs   (needs Playwright; it is skipped without it)
import assert from 'node:assert/strict';
import { playwright, serveSite, fakeAccounts, openSite, until } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('skipped: Playwright is not installed'); process.exit(0); }
const site = await serveSite();
const browser = await pw.chromium.launch();
let passed = 0;
let failed = 0;
async function test(name, options, fn) {
  const s = await openSite(browser, site, fakeAccounts(), { goToNotes: false, viewport: { width: 1360, height: 820 }, ...options });
  try { await s.page.emulateMedia({ reducedMotion: 'reduce' }); await fn(s.page, s); assert.deepEqual(s.errors, []); passed++; console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); }
  await s.close();
}
const go = async (page, hash) => { await page.evaluate((h) => { window.location.hash = h; }, hash); await page.waitForTimeout(150); };
const hash = (page) => page.evaluate(() => window.location.hash);
const text = (page, sel) => page.locator(sel).first().textContent();
const drawn = (page, sel) => page.waitForFunction((q) => { const c = document.querySelector(q); return c && c.width === 1000 && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 0 && v < 90); }, sel);

for (const [copy, options] of [['student copy', {}], ['owner copy', { path: '/owner.html' }]]) {
  await test(`${copy}: the book opens from the shelf, lists the topics of each subject, and a topic opens its questions`, options, async (page) => {
    await page.hover('[data-book="style"]');
    assert.match(await text(page, '.shelf-info'), /60 topics, 0 of 600 questions done/);
    await page.click('[data-book="style"]');
    await until(async () => (await hash(page)) === '#maths/style', 'the book to open');
    assert.equal(await page.locator('.topic-grid .topic-card').count(), 21);
    await page.click('.style-subjects a:has-text("Physics")');
    await until(async () => (await page.locator('.topic-grid .topic-card').count()) === 19, 'the Physics topics');
    await page.click('.style-subjects a:has-text("Mechanics")');
    await until(async () => (await page.locator('.topic-grid .topic-card').count()) === 20, 'the Mechanics topics');
    await page.click('.topic-card:has-text("Moments")');
    await until(async () => /^#mechanics\/practice\/style-k-moments/.test(await hash(page)), 'the questions');
    await drawn(page, '.q-card .q-canvas');
    assert.equal(await page.locator('.q-strip button').count(), 10);
    assert.match(await text(page, '.q-card figcaption'), /Written for this site/);
    assert.equal(await page.getByRole('button', { name: 'Page view' }).count(), 0, 'there is no paper to open');
  });

  await test(`${copy}: the textbook opens Zeta's own site in a new tab, and the site stays where it was`, options, async (page, s) => {
    await page.context().route('https://ebooks.zetapress.co.uk/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>Zeta</title>' }));
    await page.hover('[data-book="maths-textbook"]');
    for (const sel of ['[data-book="maths-textbook"]', '.open-book']) {
      const [tab] = await Promise.all([page.context().waitForEvent('page'), page.click(sel)]);
      await until(() => /^https:\/\/ebooks\.zetapress\.co\.uk\//.test(tab.url()), 'the book in the new tab');
      await tab.close();
      assert.equal(await hash(page), '#home');
      assert.equal(await page.locator('.fly').count(), 0);
    }
    await go(page, '#maths/textbook');
    assert.equal(await page.locator('.topic-grid .topic-card').count(), 26, 'the chapter list is still there');
    assert.equal(await page.locator('input[type=file]').count(), 0);
  });
}

await test('Show answer shows the mark scheme as a picture, and the marks count for the book but not for the past papers', {}, async (page) => {
  await go(page, '#maths/practice/style-m-partial-fractions/3');
  await drawn(page, '.q-card .q-canvas');
  await page.click('.q-show');
  await drawn(page, '.q-answer .q-canvas');
  assert.match(await text(page, '.q-answer'), /Written for this site/);
  assert.doesNotMatch(await text(page, '.q-answer'), /official|SQA/);
  await page.click('[data-mark="c"]');
  await page.click('.btn.go:has-text("Next")');
  await page.click('[data-mark="w"]');
  await until(async () => /2 of 10 marked/.test(await text(page, '.q-side')), 'the count');
  await go(page, '#maths/style');
  assert.match(await text(page, '.topic-card:has-text("Partial fractions")'), /2\/10 done/);
  await go(page, '#maths/papers');
  assert.match(await text(page, '.hero-count'), /^0\//);
  await go(page, '#failed');
  assert.match(await text(page, '.failed-item'), /Question 4.*Partial fractions/);
  await page.click('.failed-item .pad-add');
  await until(async () => /with the picture of the question/.test(await text(page, '.failed-item')), 'the picture to reach the sketch pad');
  await page.click('.failed-item .pad-add');
  await until(async () => (await hash(page)) === '#sketch', 'the sketch pad');
  assert.match(await text(page, '.question-card'), /Partial fractions/);
  await page.getByRole('button', { name: 'Show solution' }).click();
  await drawn(page, '.q-zoom-dialog .q-zoom-canvas');
});

await test('search finds the questions, a wrong address is harmless, and Continue leads back to the question', {}, async (page) => {
  await page.fill('.top-search-input', 'past paper style moments mass at which a plank tilts');
  await page.waitForSelector('.top-hit');
  assert.match(await page.locator('.top-hit').first().getAttribute('href'), /^#mechanics\/practice\/style-k-moments\/2$/);
  await go(page, '#maths/practice/style-k-moments/1');
  assert.equal(await page.locator('.practice').count(), 0, 'a topic of another subject');
  await go(page, '#mechanics/practice/style-k-moments/4');
  await go(page, '#home');
  await page.click('.side-continue');
  await until(async () => (await hash(page)) === '#mechanics/practice/style-k-moments/4', 'the question it was left on');
});

await test('the Grade A Challenge has its own page, count and pictures, and leads back to itself', { path: '/owner.html' }, async (page) => {
  await go(page, '#maths/style');
  await page.click('.style-subjects a:has-text("Grade A Challenge")');
  await until(async () => (await hash(page)) === '#maths/style/challenge', 'its page');
  assert.match(await text(page, '.hero-card'), /42 long questions/);
  await page.click('.style-subjects a:has-text("Physics")');
  await until(async () => (await hash(page)) === '#physics/style/challenge', 'the same set of another subject');
  assert.equal(await page.locator('.topic-grid .topic-card').count(), 19);
  await page.click('.topic-card:has-text("Gravitation")');
  await until(async () => /^#physics\/practice\/hard-p-gravitation/.test(await hash(page)), 'the questions');
  await drawn(page, '.q-card .q-canvas');
  assert.equal(await page.locator('.q-strip button').count(), 2);
  await page.click('.btn.go:has-text("Next")');
  await page.click('.q-show');
  await drawn(page, '.q-answer .q-canvas');
  assert.doesNotMatch(await text(page, '.q-answer'), /official|SQA/);
  await page.click('[data-mark="w"]');
  await page.locator('.q-bar .btn.go').click();
  await until(async () => (await hash(page)) === '#physics/style/challenge', 'the list again after the last question');
  assert.match(await text(page, '.hero-count'), /^1\/38/);
  await go(page, '#physics/style');
  assert.match(await text(page, '.hero-count'), /^0\/190/);
  await go(page, '#failed');
  assert.match(await text(page, '.failed-item'), /Grade A Challenge.*Gravitation/);
});

await test('the student copy has no Grade A Challenge anywhere', {}, async (page) => {
  await go(page, '#physics/style');
  assert.equal(await page.locator('.style-subjects').count(), 1);
  assert.equal(await page.locator('a[href*="challenge"], a[href*="hard-"]').count(), 0);
  await go(page, '#physics/style/challenge');
  assert.match(await text(page, '.hero-count'), /\/190/, 'its address opens the ordinary questions');
  await go(page, '#physics/practice/hard-p-gravitation/1');
  assert.equal(await page.locator('.practice').count(), 0);
  await page.fill('.top-search-input', 'grade a challenge');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('.top-hit').count(), 0);
});

await browser.close();
await site.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
