// The site's shell in a real browser: every page opens without an error and with one main heading, moving around works from the keyboard and
// with Back, a paper offers its second copy, and the formula sheets open on a phone. Run with:  node tests/browser/site-ui.mjs
import assert from 'node:assert/strict';
import { counter } from '../_sections.mjs';
import { playwright, serveSite, fakeAccounts, openSite, until } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('Playwright is not installed: browser checks skipped.'); process.exit(0); }

const { test, done } = counter();
const site = await serveSite();
const browser = await pw.chromium.launch();
const fake = fakeAccounts();
const OPEN = { goToNotes: false };
const PHONE = { ...OPEN, pdfViewer: false, hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } };
const go = async (page, hash) => { await page.evaluate((h) => { window.location.hash = h; }, hash); await page.waitForFunction((h) => window.location.hash === h, hash); };
const focused = (page) => page.evaluate(() => document.activeElement.id);

try {
  for (const [name, options] of [['a computer', OPEN], ['a phone', PHONE], ['a computer (owner copy)', { ...OPEN, path: '/owner.html' }], ['a phone (owner copy)', { ...PHONE, path: '/owner.html' }]]) {
    await test(`every page opens on ${name} with one main heading, no error and nothing wider than the screen`, async () => {
      const s = await openSite(browser, site, fake, options);
      const pages = ['#home', '#sketch', '#notes', '#tracker', '#failed', '#tutorial', '#whatsnew'];
      for (const x of ['maths', 'physics', 'mechanics']) pages.push(`#${x}`, ...['papers', 'topics', 'daily', 'style', 'extra', 'worksheet', 'stats', 'formulae', 'info', 'about'].map((y) => `#${x}/${y}`));
      pages.push('#maths/textbook', '#maths/topics/m-diff-rules', '#maths/papers/maths-2024-p1', '#maths/practice/maths-2024-p1/2', '#maths/practice/m-diff-rules/1', '#physics/practice/style-p-fields/2');
      if (options.path) pages.push('#flashcards', '#flashcards/maths', '#flashcards/physics', '#flashcards/mechanics', '#flashcards/m-complex-polar', '#flashcards/study', '#flashcards/study/mechanics', '#flashcards/all/p-fields');
      for (const hash of pages) {
        await go(s.page, hash);
        await s.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const seen = await s.page.evaluate(() => ({ h1: document.querySelectorAll('#app h1').length, wide: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
        assert.equal(seen.h1, 1, `${hash} has ${seen.h1} main headings`);
        assert.ok(seen.wide <= 1, `${hash} is ${seen.wide}px too wide`);
        assert.deepEqual(s.errors, [], hash);
      }
      await s.close();
    });
  }

  await test('only Maths has a textbook page; its card counts the chapters the page lists', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await go(s.page, '#maths');
    const meta = await s.page.locator('a.hub-card[href="#maths/textbook"] .hub-meta').textContent();
    await go(s.page, '#maths/textbook');
    assert.equal(meta, `${await s.page.locator('.topic-grid .topic-card').count()} chapters`);
    await go(s.page, '#physics/textbook');
    await s.page.waitForSelector('.hub-grid');
    await s.close();
  });

  await test('after a link is pressed the focus is on the new page, not lost; Up and Down move along the sidebar', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await s.page.locator('.lib-card').first().focus();
    await s.page.keyboard.press('Enter');
    await s.page.waitForSelector('.ring-card');
    assert.equal(await focused(s.page), 'main');
    await s.page.locator('#tab-maths').focus();
    await s.page.keyboard.press('ArrowDown');
    assert.equal(await focused(s.page), 'tab-physics');
    await s.page.keyboard.press('ArrowUp');
    assert.equal(await focused(s.page), 'tab-maths');
    assert.equal(await s.page.locator('#main-tabs').getAttribute('aria-orientation'), 'vertical');
    await s.close();
  });

  await test('a paper offers its second copy and goes back to the first; Back closes the paper with the page', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await go(s.page, '#physics');
    await go(s.page, '#physics/papers/physics-2024');
    await s.page.locator('.paper-detail button', { hasText: 'Question paper' }).first().click();
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    const copy = dlg.locator('.reader-copy');
    const where = async () => [await dlg.locator('iframe.reader-frame').getAttribute('src'), await dlg.locator('[data-newtab]').last().getAttribute('href')].map((u) => new URL(u).hostname);
    assert.deepEqual(await where(), ['blogs.glowscotland.org.uk', 'blogs.glowscotland.org.uk']);
    assert.match(await copy.textContent(), /jabchem\.org\.uk/);
    await copy.click();
    assert.deepEqual(await where(), ['jabchem.org.uk', 'jabchem.org.uk']);
    assert.equal(await dlg.locator('.reader-host').textContent(), 'jabchem.org.uk');
    await copy.click();
    assert.deepEqual(await where(), ['blogs.glowscotland.org.uk', 'blogs.glowscotland.org.uk']);
    await s.page.goBack();
    await s.page.waitForSelector('.hub-grid');
    assert.equal(await s.page.locator('dialog[open]').count(), 0);
    await s.close();
  });

  await test('a paper with no second copy has no such button', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await go(s.page, '#mechanics/papers/mechanics-2009');
    await s.page.locator('.paper-detail button', { hasText: 'Question paper' }).first().click();
    await s.page.waitForSelector('dialog.reader-dialog[open]');
    assert.equal(await s.page.locator('.reader-copy').isVisible(), false);
    await s.close();
  });

  await test('on a phone both Physics formula sheets are drawn inside the site, without Google, and a failed one says so', async () => {
    const s = await openSite(browser, site, fake, PHONE);
    const asked = [];
    s.page.on('request', (r) => asked.push(r.url()));
    await go(s.page, '#physics/papers');
    await s.page.locator('.page-top button.formulae-open').tap();
    const dlg = s.page.locator('dialog.formulae-viewer[open]');
    const drawn = () => dlg.locator('.pdf-page canvas').count().then((n) => n >= 1);
    await until(drawn, 'the relationships sheet to be drawn');
    const stage = await dlg.locator('.fv-stage').boundingBox();
    const reader = await dlg.locator('.fv-stage .pdf-reader').boundingBox();
    assert.ok(reader.y + reader.height <= stage.y + stage.height + 1 && reader.height > 200, 'the pages scroll inside the window, not past the end of it');
    await s.context.route(/physics-data-sheet\.pdf/, (route) => route.abort());
    await dlg.locator('.fv-tab').nth(1).tap();
    await dlg.locator('[role="alert"]').waitFor();
    await s.context.unroute(/physics-data-sheet\.pdf/);
    await dlg.locator('.fv-tab').nth(1).tap();
    await until(drawn, 'the data sheet to be drawn');
    assert.ok(!asked.some((u) => /google/.test(u)));
    await dlg.locator('.fv-close').tap();
    assert.equal(await dlg.count(), 0);
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('a page left open past midnight shows the new day\'s countdown', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    const days = () => s.page.locator('.dash-cd-num').textContent().then(Number);
    const before = await days();
    await s.page.evaluate(() => { const Real = Date; const later = 86400000; window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + later); } static now() { return Real.now() + later; } }; document.dispatchEvent(new Event('visibilitychange')); });
    assert.equal(await days(), before - 1);
    await s.close();
  });
} finally {
  await browser.close();
  await site.close();
}
done();
