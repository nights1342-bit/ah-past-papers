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
      assert.equal(await page.locator('.whatsnew h1').textContent(), 'What\'s new');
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

  // ---------------------------------------------------------------- the window that announces the newest release
  const popup = (page) => page.locator('dialog.whatsnew-dialog[open]');
  const seenKey = (page) => page.evaluate(() => localStorage.getItem('ah-whatsnew-seen-v1'));

  await test('first visit: the newest release opens in a window that stays until it is closed, and is not remembered until then', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { seenWhatsNew: null, goToNotes: false });
    try {
      const { page } = s;
      await popup(page).waitFor();
      const shown = await page.locator('dialog.whatsnew-dialog .release-head h3').textContent();
      assert.match(shown, /^1\.\d+$/);
      assert.ok((await page.locator('dialog.whatsnew-dialog li').count()) >= 1, 'it lists what changed');
      assert.equal(await page.locator('dialog.whatsnew-dialog .release-latest').count(), 0);
      assert.match(await page.locator('dialog.whatsnew-dialog .release-more').textContent(), /^You can find every older change log in the What's new tab\.$/);
      await page.waitForTimeout(3500);
      assert.equal(await popup(page).count(), 1, 'it does not go away by itself');
      assert.equal(await seenKey(page), null, 'open is not the same as read: nothing is remembered yet');
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.textContent), 'What\'s new', 'the screen reader starts at its heading');
      await page.reload();
      await popup(page).waitFor();
      await page.click('dialog.whatsnew-dialog .btn.primary');
      await page.waitForSelector('dialog.whatsnew-dialog', { state: 'detached' });
      assert.equal(await seenKey(page), shown, 'closing it is what is remembered');
      await page.reload();
      await page.waitForSelector('.tabs-wrap');
      await page.waitForTimeout(1500);
      assert.equal(await page.locator('dialog.whatsnew-dialog').count(), 0, 'the same release does not come back');
      // someone whose last closed release was an older one is shown the newest once more, and Escape closes it too
      await page.evaluate(() => localStorage.setItem('ah-whatsnew-seen-v1', '1.0'));
      await page.reload();
      await popup(page).waitFor();
      await page.keyboard.press('Escape');
      await page.waitForSelector('dialog.whatsnew-dialog', { state: 'detached' });
      assert.equal(await seenKey(page), shown);
      // the tab's newest release is the one the window showed
      await openTab(page);
      assert.equal((await readReleases(page))[0].version, shown);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('the sentence at the bottom of the window takes you to the What\'s new tab and closes the window', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { path: '/owner.html', seenWhatsNew: null, goToNotes: false });
    try {
      const { page } = s;
      await popup(page).waitFor();
      await page.click('dialog.whatsnew-dialog .release-more .link-btn');
      await page.waitForSelector('dialog.whatsnew-dialog', { state: 'detached' });
      await page.waitForSelector('.whatsnew .release');
      assert.equal(await page.evaluate(() => window.location.hash), '#whatsnew');
      assert.ok((await page.locator('.whatsnew .release').count()) >= 9);
      assert.notEqual(await seenKey(page), null, 'going to the tab closes the window, so the release counts as read');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('with the entry password page in front, the window waits and appears only once the password is accepted', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { seenWhatsNew: null, goToNotes: false, gatePassword: 'letmein' });
    try {
      const { page } = s;
      await page.waitForSelector('.gate input[name="site-password"]');
      await page.waitForTimeout(1200);
      assert.equal(await page.locator('dialog.whatsnew-dialog').count(), 0, 'nothing in front of the password page');
      await page.fill('.gate input[name="site-password"]', 'wrong');
      await page.press('.gate input[name="site-password"]', 'Enter');
      await page.waitForSelector('.gate .account-error:not(:empty)');
      assert.equal(await page.locator('dialog.whatsnew-dialog').count(), 0, 'a wrong password shows nothing either');
      await page.fill('.gate input[name="site-password"]', 'letmein');
      await page.press('.gate input[name="site-password"]', 'Enter');
      await popup(page).waitFor();
      assert.equal(await page.locator('.gate').count(), 0);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('phone width: the window fits the screen and its Close button can be reached', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { viewport: { width: 390, height: 640 }, hasTouch: true, isMobile: true, seenWhatsNew: null, goToNotes: false });
    try {
      const { page } = s;
      await popup(page).waitFor();
      const fit = await page.evaluate(() => {
        const d = document.querySelector('dialog.whatsnew-dialog');
        const r = d.getBoundingClientRect();
        return { inside: r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight, sideways: d.scrollWidth - d.clientWidth };
      });
      assert.deepEqual(fit, { inside: true, sideways: 0 });
      await page.locator('dialog.whatsnew-dialog .btn.primary').scrollIntoViewIfNeeded();
      await page.tap('dialog.whatsnew-dialog .btn.primary');
      await page.waitForSelector('dialog.whatsnew-dialog', { state: 'detached' });
      noErrors(s);
    } finally { await s.close(); }
  });
} finally {
  await browser.close();
  await site.close();
}
done();
