// The sketch pad in full screen, in a real browser (headless Chromium), on a phone and on a computer: the buttons for the question or the card
// (Show answer, Correct, Next) stay at the bottom of the screen, the answer can be read there, and the pad scrolls with its scroll bar and with
// nothing else. Needs Playwright (npm i playwright, or the Claude Code on the web image). Run with:  node tests/browser/fullpad-ui.mjs
// Skips with a message when Playwright is not installed. The touch checks use Chromium's own touch input, not a real phone.
import assert from 'node:assert/strict';
import { counter } from '../_sections.mjs';
import { playwright, serveSite, fakeAccounts, openSite } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('Playwright is not installed: browser checks skipped.'); process.exit(0); }

const { test: runTest, done } = counter();
const test = (name, fn) => (process.env.ONLY && !name.includes(process.env.ONLY) ? undefined : runTest(name, fn));
const site = await serveSite();
const browser = await pw.chromium.launch();
const fake = fakeAccounts();

const PHONE = { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true };
const COMPUTER = { viewport: { width: 1280, height: 800 } };
const QUESTION = '#maths/practice/maths-2025-p2/3';
const PADS = { question: ['.ink-scroll', '.q-work .side-scroll', '.ink-canvas'], sketch: ['.pad-scroll', '#sketch-root .side-scroll', '#sketch-canvas'] };
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
const topOf = async (page, sel) => { await frames(page); return page.evaluate((s) => document.querySelector(s).scrollTop, sel); };

async function open(hash, opts, ready) {
  const s = await openSite(browser, site, fake, { goToNotes: false, ...opts });
  await s.page.evaluate((h) => { window.location.hash = h; }, hash);
  await s.page.waitForSelector(ready);
  return s;
}
async function openQuestion(opts) {
  const s = await open(QUESTION, opts, '.q-card .q-canvas');
  await s.page.waitForFunction(() => /Saves|Saved/.test(document.querySelector('.ink-saved').textContent));
  return s;
}
const goFull = async (page) => { await page.click('.pad-bar [data-action="fullscreen"]'); await page.waitForSelector('.q-work.is-full'); await frames(page); };
// Is the middle of this element on the screen and not covered by anything?
const reachable = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  const r = el.getBoundingClientRect();
  if (!r.width || r.top < 0 || r.bottom > window.innerHeight + 0.5) return false;
  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return Boolean(hit && el.contains(hit));
}, sel);
// Real touches: every finger starts at its place in `from` and moves dy.
async function swipe(page, from, dy) {
  const cdp = await page.context().newCDPSession(page);
  const at = (d) => from.map(([x, y], id) => ({ x, y: y + d, id }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at((dy * i) / 8) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}
const inked = (page, sel) => page.evaluate((s) => { const c = document.querySelector(s); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }, sel);

// The pad does not move for a finger, two fingers, the wheel or the Hand tool, and does for the bar.
async function onlyTheBar(page, [scroller, rail, canvas], touch) {
  const box = await page.locator(scroller).boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.8;
  assert.equal(await page.locator('.pad-bar [data-tool="hand"]').isVisible(), false, 'no Hand tool: it only scrolls');
  if (touch) {
    await swipe(page, [[x, y], [x + 60, y]], -box.height * 0.6);
    assert.equal(await topOf(page, scroller), 0, 'two fingers do not scroll');
    await swipe(page, [[x, y]], -box.height * 0.6);
    assert.equal(await topOf(page, scroller), 0, 'one finger does not scroll');
    assert.equal(await inked(page, canvas), true, 'it draws');
    if (await page.locator('.pad-bar [data-action="fingers"]').getAttribute('aria-pressed') === 'true') await page.click('.pad-bar [data-action="fingers"]');
    await swipe(page, [[x, y]], -box.height * 0.6);
    assert.equal(await topOf(page, scroller), 0, 'nor with finger drawing off');
    await page.click('.pad-bar [data-action="fingers"]');
  } else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(200);
    assert.equal(await topOf(page, scroller), 0, 'the wheel over the pad does not scroll');
  }
  const bar = await page.locator(rail).boundingBox();
  const pad = await page.locator(canvas).boundingBox();
  assert.ok(bar.width >= (touch ? 40 : 20) && bar.x >= pad.x + pad.width - 0.5 && bar.x + bar.width <= page.viewportSize().width, 'the bar stands beside the pad');
  const thumb = await page.locator(`${rail} .side-thumb`).boundingBox();
  assert.ok(thumb.height < bar.height - 20, 'there is somewhere to scroll to');
  if (touch) await swipe(page, [[bar.x + bar.width / 2, thumb.y + thumb.height / 2]], 60);
  else {
    await page.mouse.move(bar.x + bar.width / 2, thumb.y + thumb.height / 2);
    await page.mouse.down();
    await page.mouse.move(bar.x + bar.width / 2, thumb.y + thumb.height / 2 + 60, { steps: 6 });
    await page.mouse.up();
  }
  assert.ok(await topOf(page, scroller) >= 40, 'dragging the bar scrolls');
}

try {
  for (const [name, opts] of [['phone', PHONE], ['computer', COMPUTER]]) {
    await test(`question page, ${name}: in full screen the buttons are at the bottom, and the answer opens there with the pad still in view`, async () => {
      const s = await openQuestion(opts);
      try {
        const { page } = s;
        await goFull(page);
        for (const sel of ['.q-show', '.q-mark.is-c', '.q-bar .btn.go']) assert.equal(await reachable(page, sel), true, sel);
        const bar = await page.locator('.q-bar').boundingBox();
        assert.ok(opts.viewport.height - bar.y - bar.height < 16, 'at the bottom');
        await page.click('.q-show');
        assert.equal(await page.locator('.q-show').textContent(), 'Hide answer');
        await page.waitForSelector('.q-answer canvas, .q-answer img');
        assert.equal(await reachable(page, '.q-answer'), true, 'the answer is on the screen');
        assert.equal(await reachable(page, '.q-show'), true, 'and the button is where it was');
        assert.ok((await page.locator('.ink-scroll').boundingBox()).height > 90, 'with room left for the working');
        assert.equal(await page.locator('.q-answer').evaluate((el) => { el.scrollTop = 40; return el.scrollHeight <= el.clientHeight || el.scrollTop > 0; }), true, 'a long answer can be read to its end');
        await page.click('.q-bar .btn.go');
        assert.equal(await page.locator('.q-work.is-full').count(), 1, 'Next stays in full screen');
        assert.equal(await page.locator('.q-answer').isVisible(), false, 'and puts the answer away');
        await page.click('.pad-bar [data-action="fullscreen"]');
        assert.equal(await page.locator('.q-work .q-bar, .q-work .q-answer').count(), 0, 'both are back in their place on the page');
        assert.deepEqual(await page.evaluate(() => [...document.querySelector('.q-main').children].slice(-2).map((x) => x.className)), ['q-bar', 'q-answer']);
        assert.deepEqual(s.errors, []);
      } finally { await s.close(); }
    });

    await test(`question page, ${name}: in full screen the pad has a scroll bar, and only that scrolls it`, async () => {
      const s = await openQuestion(opts);
      try {
        const { page } = s;
        assert.equal(await page.locator(PADS.question[1]).isVisible(), false, 'no bar on the page, where the whole pad is in view');
        await goFull(page);
        await onlyTheBar(page, PADS.question, name === 'phone');
        assert.deepEqual(s.errors, []);
      } finally { await s.close(); }
    });

    await test(`Sketch tab, ${name}: in full screen only the scroll bar scrolls`, async () => {
      const s = await open('#sketch', opts, '#sketch-canvas');
      try {
        const { page } = s;
        if (name === 'computer') await page.click('.pad-bar [data-action="fullscreen"]');
        await page.waitForFunction(() => document.documentElement.classList.contains('pad-full') && document.querySelector('#sketch-canvas').width > 0);
        await frames(page);
        await onlyTheBar(page, PADS.sketch, name === 'phone');
        if (name === 'computer') {
          await page.keyboard.press('h');
          assert.notEqual(await page.locator('[data-tool="hand"]').getAttribute('aria-pressed'), 'true', 'nor by its key');
        }
        assert.deepEqual(s.errors, []);
      } finally { await s.close(); }
    });

    await test(`flashcards, ${name}: in full screen the card is above the pad and its buttons are at the bottom`, async () => {
      const s = await open('#flashcards/study/p-fields', { ...opts, path: '/owner.html' }, '.study-turn');
      try {
        const { page } = s;
        await goFull(page);
        assert.equal(await reachable(page, '.study-turn'), true);
        assert.equal(await page.locator('.q-work .flip').isVisible(), true);
        assert.ok((await page.locator('.ink-scroll').boundingBox()).height > 90, 'with room to sketch');
        await page.click('.study-turn');
        assert.equal(await page.locator('.flip.is-turned').count(), 1);
        await page.waitForTimeout(700);
        const bottom = await page.locator('.study-grades').boundingBox();
        assert.ok(bottom.y + bottom.height <= opts.viewport.height && opts.viewport.height - bottom.y - bottom.height < 30, 'the answers are at the bottom');
        for (let i = 0; i < 80 && !(await page.locator('.study-end').count()); i++) {
          if (await page.locator('.study-turn').count()) await page.click('.study-turn');
          await page.click('.study-grade.is-s');
          await page.waitForFunction(() => document.querySelector('.study-turn, .study-end'));
        }
        assert.equal(await page.locator('.study-end').isVisible(), true, 'the last card leaves full screen, so the summary shows');
        assert.equal(await page.locator('.is-full').count(), 0);
        assert.deepEqual(s.errors, []);
      } finally { await s.close(); }
    });
  }

  await test('question page, a phone held sideways: the buttons stay on the screen when the answer is open, and the working is still in view', async () => {
    const s = await openQuestion({ ...PHONE, viewport: { width: 660, height: 360 } });
    try {
      const { page } = s;
      await page.addStyleTag({ content: ':root { --font: "DejaVu Sans", Verdana, sans-serif; } * { letter-spacing: 0.03em !important; }' }); // wider letters than the site's own, as some phones have
      await goFull(page);
      assert.equal(await reachable(page, '.q-show'), true);
      await page.click('.q-show');
      await page.waitForSelector('.q-answer canvas, .q-answer img');
      for (const sel of ['.q-show', '.q-bar .btn.go', '.q-answer']) assert.equal(await reachable(page, sel), true, sel);
      assert.ok((await page.locator('.ink-scroll').boundingBox()).height > 50);
    } finally { await s.close(); }
  });

  for (const [name, opts] of [['phone', PHONE], ['phone held sideways', { ...PHONE, viewport: { width: 660, height: 360 } }], ['computer', COMPUTER]]) {
    await test(`question page, ${name}: More space is there in full screen, makes the page longer and moves on to the new space`, async () => {
      const s = await openQuestion(opts);
      try {
        const { page } = s;
        await goFull(page);
        const more = '.q-work [data-action="more-space"]';
        assert.equal(await reachable(page, more), true);
        assert.equal(await page.locator('.q-work .ink-foot button:visible').count(), 1, 'the other buttons of that row are for the page');
        assert.ok((await page.locator('.ink-scroll').boundingBox()).height > 60, 'with room left to write');
        const tall = () => page.locator('.ink-pad').evaluate((el) => el.clientHeight);
        const before = await tall();
        await page.click(more);
        assert.equal(await tall(), before + 320);
        const top = await topOf(page, '.ink-scroll');
        assert.ok(top > 40, 'the new space comes into view');
        await page.click(more);
        assert.equal(await tall(), before + 640);
        assert.ok(await topOf(page, '.ink-scroll') > top);
        for (let i = 0; i < 20 && !(await page.locator(more).isDisabled()); i++) await page.click(more);
        assert.equal(await tall(), 4000, 'up to the longest a page can be, where the button stops');
        await page.click('.pad-bar [data-action="fullscreen"]');
        assert.equal(await page.locator(more).isDisabled(), false);
        assert.equal(await page.locator('.ink-foot button:visible').count(), 2, 'the whole row is back on the page');
        assert.deepEqual(s.errors, []);
      } finally { await s.close(); }
    });
  }

  await test('question page: the extra room of full screen is not kept as empty space on the page, and writing far down is', async () => {
    const s = await openQuestion(COMPUTER);
    try {
      const { page } = s;
      const tall = () => page.locator('.ink-pad').evaluate((el) => el.clientHeight);
      const before = await tall();
      await goFull(page);
      assert.ok(await tall() > before);
      const dot = async () => { const b = await page.locator('.ink-scroll').boundingBox(); await page.mouse.move(b.x + 100, b.y + b.height - 30); await page.mouse.down(); await page.mouse.move(b.x + 200, b.y + b.height - 30, { steps: 4 }); await page.mouse.up(); };
      const room = await tall();
      await page.focus(PADS.question[1]);
      await page.keyboard.press('End');
      await dot();
      assert.ok(await tall() > room, 'writing at the end of the page makes it longer');
      await page.keyboard.press('Escape');
      const after = await tall();
      assert.ok(after > before && after < room + 100, `tall enough for the writing, no more (${before}, ${room}, ${after})`);
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction((h) => Math.abs(document.querySelector('.ink-pad').clientHeight - h) < 2, after);
      assert.equal(await inked(page, '.ink-canvas'), true, 'and it is still there');
      assert.deepEqual(s.errors, []);
    } finally { await s.close(); }
  });
} finally {
  await browser.close();
  await site.close();
}
done();
