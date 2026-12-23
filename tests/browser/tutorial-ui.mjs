// The tutorial video in a real browser: the window that shows it once, and the Tutorial tab, on both copies and at phone width.
// Needs Playwright. Run with:  node tests/browser/tutorial-ui.mjs   (skips with a message when Playwright is not installed)
import assert from 'node:assert/strict';
import { counter } from '../_sections.mjs';
import { playwright, serveSite, fakeAccounts, openSite, until } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('Playwright is not installed: browser checks skipped.'); process.exit(0); }

const { test, done } = counter();
const site = await serveSite();
const browser = await pw.chromium.launch();
const FIRST = { seenTutorial: false, seenWhatsNew: null, goToNotes: false };
const PHONE = { viewport: { width: 390, height: 640 }, hasTouch: true, isMobile: true };
const popup = (page) => page.locator('dialog.tutorial-dialog[open]');
const news = (page) => page.locator('dialog.whatsnew-dialog[open]');
const seenKey = (page) => page.evaluate(() => localStorage.getItem('ah-tutorial-seen-v1'));
// Playwright's own Chromium comes without the H.264 decoder that Chrome, Edge, Safari and Firefox have, so playing is only checked where it can be.
const canPlay = (page) => page.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.640028"') !== '');
const noErrors = (s) => assert.deepEqual(s.errors, []);

try {
  for (const [name, path] of [['student copy', '/index.html'], ['owner copy', '/owner.html']]) {
    await test(`${name}: the video opens on the first visit, comes back until it is closed, and never after that`, async () => {
      const s = await openSite(browser, site, fakeAccounts(), { ...FIRST, path });
      const { page } = s;
      await popup(page).waitFor();
      assert.equal(await news(page).count(), 0, 'one window at a time');
      if (await canPlay(page)) await until(() => page.evaluate(() => document.querySelector('.tutorial-dialog video').currentTime > 0.3), 'the video to start by itself');
      assert.equal(await seenKey(page), null, 'open is not the same as closed');
      await page.reload();
      await popup(page).waitFor();
      await page.click('dialog.tutorial-dialog .btn.primary');
      await page.waitForSelector('dialog.tutorial-dialog', { state: 'detached' });
      assert.equal(await seenKey(page), '1');
      await news(page).waitFor(); // the newest release is announced next
      await page.click('dialog.whatsnew-dialog .btn.primary');
      await page.waitForSelector('dialog.whatsnew-dialog', { state: 'detached' });
      await page.reload();
      await page.waitForSelector('#main-panel');
      await page.waitForTimeout(1200);
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.className)), [], 'nothing comes back');
      noErrors(s);
      await s.close();
    });
  }

  await test('Escape closes it too', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { ...FIRST, seenWhatsNew: '999.0' });
    await popup(s.page).waitFor();
    await s.page.keyboard.press('Escape');
    await s.page.waitForSelector('dialog.tutorial-dialog', { state: 'detached' });
    assert.equal(await seenKey(s.page), '1');
    noErrors(s);
    await s.close();
  });

  await test('with the entry password page in front, it waits for the password', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { ...FIRST, gatePassword: 'letmein' });
    const { page } = s;
    await page.waitForSelector('.gate input[name="site-password"]');
    await page.waitForTimeout(800);
    assert.equal(await page.locator('dialog.tutorial-dialog').count(), 0);
    await page.fill('.gate input[name="site-password"]', 'letmein');
    await page.press('.gate input[name="site-password"]', 'Enter');
    await popup(page).waitFor();
    noErrors(s);
    await s.close();
  });

  for (const [name, options] of [['a computer', { viewport: { width: 1280, height: 720 } }], ['a phone', PHONE], ['a phone on its side', { ...PHONE, viewport: { width: 740, height: 360 } }]]) {
    await test(`the window fits ${name}, with the video and Close in it`, async () => {
      const s = await openSite(browser, site, fakeAccounts(), { ...FIRST, ...options, seenWhatsNew: '999.0' });
      const { page } = s;
      await popup(page).waitFor();
      const fit = await page.evaluate(() => {
        const d = document.querySelector('dialog.tutorial-dialog');
        const inside = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1; };
        return { window: inside(d), video: inside(d.querySelector('video')), sideways: d.scrollWidth - d.clientWidth };
      });
      assert.deepEqual(fit, { window: true, video: true, sideways: 0 });
      await page.locator('dialog.tutorial-dialog .btn.primary').click();
      await page.waitForSelector('dialog.tutorial-dialog', { state: 'detached' });
      noErrors(s);
      await s.close();
    });
  }

  await test('the Tutorial tab is in the sidebar, has the video, and pressing a part goes to it', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { goToNotes: false });
    const { page } = s;
    await page.click('#tab-tutorial');
    await page.waitForSelector('.tutorial-page video');
    assert.equal(await page.evaluate(() => window.location.hash), '#tutorial');
    assert.match(await page.title(), /Tutorial/);
    assert.ok((await page.locator('.tutorial-part').count()) > 10);
    if (await canPlay(page)) {
      await until(() => page.evaluate(() => document.querySelector('.tutorial-page video').readyState >= 1), 'the video to load');
      assert.equal(await page.evaluate(() => document.querySelector('.tutorial-page video').paused), true, 'it waits to be played');
      await page.locator('.tutorial-part').nth(5).click();
      await until(() => page.evaluate(() => document.querySelectorAll('.tutorial-part')[5].getAttribute('aria-current') === 'true'), 'the part to be marked');
      assert.equal(await page.locator('.tutorial-problem').isVisible(), false);
    }
    noErrors(s);
    await s.close();
  });
} finally {
  await browser.close();
  await site.close();
}
done();
