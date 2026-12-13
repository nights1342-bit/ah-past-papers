// The What's new tab in a real browser (headless Chromium), on both copies of the site and at phone width.
// Needs Playwright. Run with:  node tests/browser/whatsnew-ui.mjs   (skips with a message when Playwright is not installed)
import assert from 'node:assert/strict';
import { counter } from '../_sections.mjs';
import { playwright, serveSite, fakeAccounts, openSite } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('Playwright is not installed: browser checks skipped.'); process.exit(0); }

const { test, done } = counter();
const site = await serveSite();
const browser = await pw.chromium.launch();
const noErrors = (s) => assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);

// What the tab shows, read from the page: [{ version, date, latest, points: [...] }, ...] top to bottom.
const readReleases = (page) => page.evaluate(() => [...document.querySelectorAll('.whatsnew .release')].map((sec) => ({
  version: sec.querySelector('h3').textContent,
  date: sec.querySelector('.release-date').textContent,
  latest: Boolean(sec.querySelector('.release-latest')),
  points: [...sec.querySelectorAll('li')].map((li) => li.textContent),
})));

async function openTab(page) {
  await page.click('#tab-whatsnew');
  await page.waitForSelector('.whatsnew .release');
}

try {
  let studentReleases;
  await test('student copy: the What\'s new tab lists the releases newest first, each with a date and bullet points', async () => {
    const s = await openSite(browser, site, fakeAccounts());
    try {
      const { page } = s;
      await openTab(page);
      assert.equal(await page.evaluate(() => window.location.hash), '#whatsnew');
      assert.equal(await page.locator('#tab-whatsnew').getAttribute('aria-selected'), 'true');
      assert.match(await page.title(), /What's new/);
      assert.equal(await page.locator('.whatsnew h2').textContent(), 'What\'s new');
      studentReleases = await readReleases(page);
      assert.ok(studentReleases.length >= 9, `${studentReleases.length} releases`);
      const minors = studentReleases.map((r) => Number(/^1\.(\d+)$/.exec(r.version)[1]));
      assert.deepEqual(minors, minors.map((_, i) => minors.length - 1 - i), 'newest first, down to 1.0');
      assert.equal(studentReleases[studentReleases.length - 1].version, '1.0');
      assert.deepEqual(studentReleases.map((r) => r.latest), studentReleases.map((_, i) => i === 0), 'only the newest is marked Latest');
      studentReleases.forEach((r) => { assert.match(r.date, /^\d{1,2} [A-Z][a-z]+ 2026$/, r.date); assert.ok(r.points.length >= 1, `${r.version} has points`); });
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('owner copy: the same tab, the same words, and no mention of the owner or the marker in it', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { path: '/owner.html' });
    try {
      const { page } = s;
      await openTab(page);
      assert.deepEqual(await readReleases(page), studentReleases);
      const text = await page.locator('.whatsnew').textContent();
      assert.doesNotMatch(text, /\b(owner|marker|worker|cloudflare|supabase)\b/i);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('the tab can be left and come back with the browser\'s Back button, and Home opens the home page as before', async () => {
    const s = await openSite(browser, site, fakeAccounts());
    try {
      const { page } = s;
      await openTab(page);
      await page.click('#tab-home');
      await page.waitForSelector('.whatsnew', { state: 'detached' });
      await page.goBack();
      await page.waitForSelector('.whatsnew .release');
      assert.equal(await page.evaluate(() => window.location.hash), '#whatsnew');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('phone width: the tab can be reached and nothing runs off the side of the screen', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
    try {
      const { page } = s;
      await page.evaluate(() => document.querySelector('#tab-whatsnew').click());
      await page.waitForSelector('.whatsnew .release');
      const wide = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        cards: [...document.querySelectorAll('.release')].filter((c) => c.getBoundingClientRect().right > window.innerWidth + 1).length,
      }));
      assert.deepEqual(wide, { page: 0, cards: 0 });
      noErrors(s);
    } finally { await s.close(); }
  });
} finally {
  await browser.close();
  await site.close();
}
done();
