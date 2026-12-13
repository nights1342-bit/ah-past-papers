// The scroll bar beside every whiteboard and beside the sketch pad, in a real browser (headless Chromium): it stands next to the drawing area
// and not on it, follows the scrolling, and can be dragged, tapped and used with the keys, with a mouse and with a touch screen, in full screen
// and out of it, without drawing anything. Needs Playwright (npm i playwright, or the Claude Code on the web image). Run with:
//   node tests/browser/sidescroll-ui.mjs
// Skips with a message when Playwright is not installed. A real finger or stylus on a real tablet is not covered: the touch checks send the
// same pointer events a touch screen sends.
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

const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
// Where the pad, its scroll bar and the bar's thumb are, and how far the pad has scrolled.
async function geo(page, scrollSel, railSel) {
  await frames(page);
  return page.evaluate(([s, r]) => {
    const sc = document.querySelector(s);
    const rail = document.querySelector(r);
    const thumb = rail.querySelector('.side-thumb');
    const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
    return {
      scroll: box(sc), rail: box(rail), thumb: box(thumb), top: sc.scrollTop, height: sc.scrollHeight, view: sc.clientHeight,
      offsetWidth: sc.offsetWidth, clientWidth: sc.clientWidth, nativeBar: getComputedStyle(sc).scrollbarWidth, role: rail.getAttribute('role'), orientation: rail.getAttribute('aria-orientation'),
      label: rail.getAttribute('aria-label'), touchAction: getComputedStyle(rail).touchAction, innerWidth, innerHeight,
    };
  }, [scrollSel, railSel]);
}
const thumbOffset = (g) => g.thumb.y - g.rail.y;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} should be within ${tol} of ${b}`);
// What a touch screen sends: the finger lands on the thumb (or the bar), slides, and lifts.
const touchDrag = (page, railSel, fromY, toY, pointerId = 7) => page.evaluate(async ([sel, y0, y1, id]) => {
  const rail = document.querySelector(sel);
  const rect = rail.getBoundingClientRect();
  const x = rect.x + rect.width / 2;
  const fire = (target, type, y) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
  fire(document.elementFromPoint(x, y0) || rail, 'pointerdown', y0);
  for (let i = 1; i <= 8; i++) { fire(rail, 'pointermove', y0 + ((y1 - y0) * i) / 8); await new Promise((r) => requestAnimationFrame(r)); }
  fire(rail, 'pointerup', y1);
}, [railSel, fromY, toY, pointerId]);
const inkPixels = (page) => page.evaluate(async () => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const c = document.querySelector('.board-ink');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
  return n;
});
const BOARD = ['.board-scroll', '.board-editor .side-scroll'];
const SKETCH = ['.pad-scroll', '#sketch-root .side-scroll'];

try {
  await test('whiteboard: a scroll bar stands beside the board, not on it, follows the scrolling, and can be dragged with the mouse, tapped, and used with the keys, without drawing anything', async () => {
    const s = await openSite(browser, site, fake, { viewport: { width: 1100, height: 1900 } });
    try {
      const { page } = s;
      await page.click('#note-new-board');
      await page.waitForSelector('.board-editor .side-scroll');
      const g0 = await geo(page, ...BOARD);
      assert.equal(g0.role, 'scrollbar');
      assert.equal(g0.orientation, 'vertical');
      assert.ok(/whiteboard/i.test(g0.label), `the bar says what it scrolls (${g0.label})`);
      assert.ok(g0.rail.x >= g0.scroll.r - 0.5, `beside the board, not over it (bar starts at ${g0.rail.x}, board ends at ${g0.scroll.r})`);
      near(g0.rail.y, g0.scroll.y, 1, 'the bar starts at the top of the board');
      near(g0.rail.h, g0.scroll.h, 1.5, 'and is as tall as the board');
      assert.equal(g0.nativeBar, 'none', 'the browser\'s own scroll bar is switched off, so there are not two (headless Chromium hides scroll bars anyway, so its width cannot show it)');
      assert.equal(g0.offsetWidth, g0.clientWidth, 'and takes no width');
      const ink = await page.locator('.board-ink').boundingBox();
      assert.ok(ink.x + ink.width <= g0.rail.x + 0.5, 'the drawing area stops where the bar starts');
      assert.ok(g0.thumb.h >= 44 && g0.thumb.h < g0.rail.h, `a thumb big enough to hit, smaller than the bar (${g0.thumb.h} of ${g0.rail.h})`);
      near(thumbOffset(g0), 0, 1.5, 'at the top the thumb is at the top');
      assert.equal(g0.touchAction, 'none', 'a finger on the bar scrolls the pad, not the page behind it');

      // it follows the scrolling
      await page.evaluate(() => { document.querySelector('.board-scroll').scrollTop = 300; });
      const g1 = await geo(page, ...BOARD);
      const room1 = g1.rail.h - g1.thumb.h;
      near(thumbOffset(g1), (room1 * g1.top) / (g1.height - g1.view), 2, 'the thumb sits where the scrolling is');
      assert.ok(thumbOffset(g1) > 20, 'and has moved down');

      // dragging the thumb with the mouse
      const c = { x: g1.thumb.x + g1.thumb.w / 2, y: g1.thumb.y + g1.thumb.h / 2 };
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.move(c.x, c.y + 60, { steps: 8 });
      await page.mouse.up();
      const g2 = await geo(page, ...BOARD);
      assert.ok(g2.top > g1.top + 60, `dragging the thumb down 60 px scrolls the board down (${g1.top} to ${g2.top})`);
      assert.ok(thumbOffset(g2) > thumbOffset(g1) + 20 && thumbOffset(g2) <= thumbOffset(g1) + 63, `and the thumb follows the mouse (${thumbOffset(g1)} to ${thumbOffset(g2)})`);
      // upwards, and a drag that goes past the top of the bar stops at the top
      await page.mouse.move(g2.thumb.x + g2.thumb.w / 2, g2.thumb.y + g2.thumb.h / 2);
      await page.mouse.down();
      await page.mouse.move(g2.thumb.x + g2.thumb.w / 2, g2.thumb.y - 400, { steps: 10 });
      await page.mouse.up();
      const g3 = await geo(page, ...BOARD);
      assert.equal(g3.top, 0, 'dragged past the top, the board is at its top');
      near(thumbOffset(g3), 0, 1.5, 'and so is the thumb');

      // a tap below the thumb brings the thumb to the finger
      const y = g3.rail.y + g3.rail.h * 0.8;
      await page.mouse.click(g3.rail.x + g3.rail.w / 2, y);
      const g4 = await geo(page, ...BOARD);
      assert.ok(g4.top > g1.top, `a tap low on the bar scrolls well down (${g4.top})`);

      // the keys
      await page.focus('.board-editor .side-scroll');
      await page.keyboard.press('Home');
      assert.equal((await geo(page, ...BOARD)).top, 0, 'Home goes to the top');
      await page.keyboard.press('PageDown');
      const afterPage = (await geo(page, ...BOARD)).top;
      near(afterPage, g0.view * 0.9, 3, 'Page Down moves most of a screen');
      await page.keyboard.press('ArrowUp');
      assert.ok((await geo(page, ...BOARD)).top < afterPage, 'Arrow Up moves back a little');

      assert.equal(await inkPixels(page), 0, 'none of that drew anything');
      assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);
    } finally { await s.close(); }
  });

  await test('whiteboard on a touch screen: a full screen board has a wide scroll bar beside it, and a finger slides the thumb or taps the bar', async () => {
    const s = await openSite(browser, site, fake, { viewport: { width: 820, height: 1100 }, hasTouch: true, isMobile: true });
    try {
      const { page } = s;
      await page.click('#note-new-board');
      await page.waitForSelector('.board-editor.is-full .side-scroll');
      const g0 = await geo(page, ...BOARD);
      assert.ok(g0.rail.w >= 40, `wide enough for a finger (${g0.rail.w} px)`);
      assert.ok(g0.rail.x >= g0.scroll.r - 0.5, 'beside the board, not over it');
      assert.ok(g0.rail.r <= g0.innerWidth + 0.5 && g0.rail.b <= g0.innerHeight + 0.5, 'and on the screen');
      near(g0.rail.h, g0.scroll.h, 1.5, 'as tall as the board in full screen');
      const startY = g0.thumb.y + g0.thumb.h / 2;
      await touchDrag(page, ...BOARD.slice(1), startY, startY + 80);
      const g1 = await geo(page, ...BOARD);
      assert.ok(g1.top > 80, `a finger sliding the thumb scrolls the board (${g1.top})`);
      assert.ok(thumbOffset(g1) > 20, 'and the thumb has moved');
      const y = g1.rail.y + g1.rail.h - 12;
      await touchDrag(page, ...BOARD.slice(1), y, y, 8);
      assert.ok((await geo(page, ...BOARD)).top > g1.top, 'a finger tapping low on the bar scrolls further down');
      assert.equal(await inkPixels(page), 0, 'a finger on the bar draws nothing');
      assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);
    } finally { await s.close(); }
  });

  await test('sketch pad: the same scroll bar stands beside the pad, in the window and in full screen', async () => {
    const s = await openSite(browser, site, fake, { viewport: { width: 1100, height: 1900 }, goToNotes: false });
    try {
      const { page } = s;
      await page.evaluate(() => { window.location.hash = '#sketch'; });
      await page.waitForSelector('#sketch-canvas');
      await page.waitForSelector('#sketch-root .side-scroll');
      const g0 = await geo(page, ...SKETCH);
      assert.equal(g0.role, 'scrollbar');
      assert.ok(/sketch/i.test(g0.label), `the bar says what it scrolls (${g0.label})`);
      assert.ok(g0.rail.x >= g0.scroll.r - 0.5, 'beside the pad, not over it');
      near(g0.rail.y, g0.scroll.y, 1, 'the bar starts at the top of the pad');
      near(g0.rail.h, g0.scroll.h, 1.5, 'and is as tall as the pad, not as the resize handle under it');
      assert.equal(g0.nativeBar, 'none', 'the browser\'s own scroll bar is switched off');
      assert.equal(g0.offsetWidth, g0.clientWidth, 'and takes no width');
      const canvas = await page.locator('#sketch-canvas').boundingBox();
      assert.ok(canvas.x + canvas.width <= g0.rail.x + 0.5, 'the drawing area stops where the bar starts');
      near(thumbOffset(g0), 0, 1.5, 'at the top');
      const c = { x: g0.thumb.x + g0.thumb.w / 2, y: g0.thumb.y + g0.thumb.h / 2 };
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.move(c.x, c.y + 70, { steps: 8 });
      await page.mouse.up();
      const g1 = await geo(page, ...SKETCH);
      assert.ok(g1.top > 70, `dragging the thumb scrolls the pad (${g1.top})`);
      assert.ok(thumbOffset(g1) > 20, 'and the thumb moves');
      await page.evaluate(() => { document.querySelector('.pad-scroll').scrollTop = 0; });
      near(thumbOffset(await geo(page, ...SKETCH)), 0, 1.5, 'scrolled back to the top, the thumb is back at the top');

      await page.click('button:text-is("Full screen")');
      await page.waitForFunction(() => document.documentElement.classList.contains('pad-full'));
      const f = await geo(page, ...SKETCH);
      assert.ok(f.rail.x >= f.scroll.r - 0.5, 'in full screen it is still beside the pad');
      assert.ok(f.rail.r <= f.innerWidth + 0.5 && f.rail.b <= f.innerHeight + 0.5, 'and on the screen');
      near(f.rail.h, f.scroll.h, 1.5, 'as tall as the pad in full screen');
      const fc = { x: f.thumb.x + f.thumb.w / 2, y: f.thumb.y + f.thumb.h / 2 };
      await page.mouse.move(fc.x, fc.y);
      await page.mouse.down();
      await page.mouse.move(fc.x, fc.y + 70, { steps: 8 });
      await page.mouse.up();
      assert.ok((await geo(page, ...SKETCH)).top > 70, 'and works there');
      assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);
    } finally { await s.close(); }
  });
} finally {
  await browser.close();
  await site.close();
}
done();
