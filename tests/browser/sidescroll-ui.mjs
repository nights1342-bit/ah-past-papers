// The scroll bar beside every whiteboard and beside the sketch pad, in a real browser (headless Chromium): it stands next to the drawing area
// and not on it, follows the scrolling, and can be dragged (at a slowed-down speed), tapped and used with the keys, with a mouse and with a touch
// screen, in full screen and out of it, without drawing anything; and it is locked to fingers and palms while a stylus is writing. Needs Playwright (npm i playwright, or the Claude Code on the web image). Run with:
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
const touchDrag = (page, railSel, fromY, toY, pointerId = 7, pointerType = 'touch') => page.evaluate(async ([sel, y0, y1, id, kind]) => {
  const rail = document.querySelector(sel);
  const rect = rail.getBoundingClientRect();
  const x = rect.x + rect.width / 2;
  const fire = (target, type, y) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: kind, isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
  fire(document.elementFromPoint(x, y0) || rail, 'pointerdown', y0);
  for (let i = 1; i <= 8; i++) { fire(rail, 'pointermove', y0 + ((y1 - y0) * i) / 8); await new Promise((r) => requestAnimationFrame(r)); }
  fire(rail, 'pointerup', y1);
}, [railSel, fromY, toY, pointerId, pointerType]);
// What a stylus sends to the drawing area: it hovers (pointermove with no button), touches down and stays down (pointerdown), and lifts (pointerup).
const penEvent = (page, canvasSel, type, id = 21) => page.evaluate(([sel, kind, pid]) => {
  const c = document.querySelector(sel);
  const r = c.getBoundingClientRect();
  c.dispatchEvent(new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: pid, pointerType: 'pen', isPrimary: true, clientX: r.x + 80, clientY: r.y + 80, button: kind === 'pointermove' ? -1 : 0, buttons: kind === 'pointerdown' ? 1 : 0, pressure: kind === 'pointerdown' ? 0.5 : 0 }));
}, [canvasSel, type, id]);
const setTop = (page, scrollSel, top) => page.evaluate(([s, t]) => { document.querySelector(s).scrollTop = t; }, [scrollSel, top]);
const hasClass = (page, sel, name) => page.evaluate(([s, n]) => document.querySelector(s).classList.contains(n), [sel, name]);
// The pad moves this many pixels of sheet for each pixel the finger moves along the bar. natural is what it would be if the thumb followed the finger.
const naturalSpeed = (g) => (g.height - g.view) / (g.rail.h - g.thumb.h);
// Slower than the thumb following the finger, never slower than the finger.
const slowedBetween = (moved, dy, natural) => moved >= dy * Math.min(natural, 1) - 3 && moved <= dy * Math.max(1, natural * 0.75) + 3;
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
      const n1 = naturalSpeed(g1);
      assert.ok(g2.top > g1.top + 50, `dragging the thumb down 60 px scrolls the board down, not slower than the mouse moves (${g1.top} to ${g2.top})`);
      assert.ok(slowedBetween(g2.top - g1.top, 60, n1), `at the slowed speed: the board moved ${g2.top - g1.top} px for 60 px of mouse (the thumb alone would have moved it ${(60 * n1).toFixed(0)})`);
      assert.ok(thumbOffset(g2) > thumbOffset(g1) + 10 && thumbOffset(g2) <= thumbOffset(g1) + 63, `and the thumb moves down with the mouse, a little behind it (${thumbOffset(g1)} to ${thumbOffset(g2)})`);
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
      assert.ok(g1.top >= 75, `a finger sliding the thumb scrolls the board, at least as far as the finger moved (${g1.top})`);
      assert.ok(slowedBetween(g1.top, 80, naturalSpeed(g1)), `but slower than the thumb alone would (${g1.top} px for 80 px of finger)`);
      assert.ok(thumbOffset(g1) > 10, 'and the thumb has moved');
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
      assert.ok(g1.top >= 65, `dragging the thumb scrolls the pad, at least as far as the mouse moved (${g1.top})`);
      assert.ok(slowedBetween(g1.top, 70, naturalSpeed(g1)), `at the slowed speed (${g1.top} px for 70 px of mouse)`);
      assert.ok(thumbOffset(g1) > 10, 'and the thumb moves');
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
      assert.ok((await geo(page, ...SKETCH)).top >= 65, 'and works there');
      assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);
    } finally { await s.close(); }
  });
  await test('sketch pad: on a long sheet a drag of the thumb scrolls about half as fast as the thumb alone would, so it does not fly past', async () => {
    const s = await openSite(browser, site, fake, { viewport: { width: 1100, height: 1900 }, goToNotes: false });
    try {
      const { page } = s;
      await page.evaluate(() => { window.location.hash = '#sketch'; });
      await page.waitForSelector('#sketch-root .side-scroll');
      for (let i = 0; i < 5; i++) { await setTop(page, SKETCH[0], 1e6); await frames(page); } // each trip to the bottom makes the sheet one screen longer
      await setTop(page, SKETCH[0], 0);
      const g0 = await geo(page, ...SKETCH);
      const natural = naturalSpeed(g0);
      assert.ok(natural > 4, `the sheet is several screens long now (the thumb alone would move the pad ${natural.toFixed(1)} px per px)`);
      const c = { x: g0.thumb.x + g0.thumb.w / 2, y: g0.thumb.y + g0.thumb.h / 2 };
      await page.mouse.move(c.x, c.y);
      await page.mouse.down();
      await page.mouse.move(c.x, c.y + 40, { steps: 8 });
      await page.mouse.up();
      const g1 = await geo(page, ...SKETCH);
      const moved = g1.top - g0.top;
      assert.ok(moved >= 40 * natural * 0.3 && moved <= 40 * natural * 0.7, `a 40 px drag moved the pad ${moved} px, about half of the ${(40 * natural).toFixed(0)} px the thumb alone would (${natural.toFixed(1)} per px)`);
      assert.ok(moved > 40, 'and still more than the mouse itself moved, so it is not sluggish');
      assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);
    } finally { await s.close(); }
  });

  // The same checks for both pads: the bar is locked to a finger or a palm while a stylus is writing, and never to the stylus itself.
  const lockChecks = async (page, [scrollSel, railSel], canvasSel) => {
    const thumbY = async () => { const g = await geo(page, scrollSel, railSel); return g.thumb.y + g.thumb.h / 2; };
    const finger = async (dy = 80) => { const y = await thumbY(); await touchDrag(page, railSel, y, y + dy); return (await geo(page, scrollSel, railSel)).top; };
    const reset = async () => { await setTop(page, scrollSel, 0); await frames(page); };

    assert.ok((await finger()) > 40, 'with nobody writing, a finger on the bar scrolls the pad');
    await reset();

    await penEvent(page, canvasSel, 'pointermove'); // the stylus hovers over the pad
    assert.equal(await finger(), 0, 'a finger on the bar does nothing while the stylus is over the pad');
    assert.equal(await hasClass(page, railSel, 'is-locked'), true, 'and the bar shows that it is locked');
    await page.waitForFunction((r) => !document.querySelector(r).classList.contains('is-locked'), railSel, { timeout: 3000 });

    await penEvent(page, canvasSel, 'pointermove');
    const y = await thumbY();
    await touchDrag(page, railSel, y, y + 80, 9, 'pen');
    assert.ok((await geo(page, scrollSel, railSel)).top > 40, 'the stylus itself can still scroll with the bar');
    await reset();

    await page.waitForTimeout(1300); // the stylus has been away for longer than the bar stays locked
    assert.ok((await finger()) > 40, 'a moment after the stylus has gone, a finger works again');
    await reset();

    await penEvent(page, canvasSel, 'pointerdown'); // a stroke is being written, and it goes on for longer than the stylus tail
    await page.waitForTimeout(1300);
    assert.equal(await finger(), 0, 'while a stroke is being written, a finger on the bar does nothing, however long the stroke takes');
    await penEvent(page, canvasSel, 'pointerup');
    await page.waitForTimeout(1300);
    assert.ok((await finger()) > 40, 'when the stroke has ended and the stylus has gone, the bar works for a finger again');
    await reset();

    // A finger that is already sliding the thumb is let go of when the stylus starts writing: it was a hand coming down on the bar.
    await page.waitForTimeout(1300);
    const seen = await page.evaluate(async ([scrollSel2, railSel2, canvasSel2]) => {
      const sc = document.querySelector(scrollSel2);
      const rail = document.querySelector(railSel2);
      const thumb = rail.querySelector('.side-thumb').getBoundingClientRect();
      const canvas = document.querySelector(canvasSel2).getBoundingClientRect();
      const x = thumb.x + thumb.width / 2;
      const fire = (target, type, y, extra) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 31, isPrimary: true, clientX: x, clientY: y, button: 0, buttons: 1, ...extra }));
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      let y = thumb.y + thumb.height / 2;
      fire(rail, 'pointerdown', y);
      for (let i = 0; i < 4; i++) { y += 10; fire(rail, 'pointermove', y); await frame(); }
      const before = sc.scrollTop;
      document.querySelector(canvasSel2).dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 32, pointerType: 'pen', isPrimary: true, clientX: canvas.x + 80, clientY: canvas.y + 80, buttons: 0 }));
      for (let i = 0; i < 4; i++) { y += 10; fire(rail, 'pointermove', y); await frame(); }
      const after = sc.scrollTop;
      fire(rail, 'pointerup', y, { buttons: 0 });
      return { before, after };
    }, [scrollSel, railSel, canvasSel]);
    assert.ok(seen.before > 20, `the finger was scrolling (${seen.before})`);
    assert.equal(seen.after, seen.before, 'and stopped when the stylus appeared');
  };

  await test('whiteboard: while a stylus is writing the scroll bar ignores fingers and palms (and says so), but not the stylus; it frees itself a moment after the stylus has gone', async () => {
    const s = await openSite(browser, site, fake, { viewport: { width: 1100, height: 1900 } });
    try {
      const { page } = s;
      await page.click('#note-new-board');
      await page.waitForSelector('.board-editor .side-scroll');
      await lockChecks(page, BOARD, '.board-ink');
      assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);
    } finally { await s.close(); }
  });

  await test('sketch pad: while a stylus is writing the scroll bar ignores fingers and palms (and says so), but not the stylus; it frees itself a moment after the stylus has gone', async () => {
    const s = await openSite(browser, site, fake, { viewport: { width: 1100, height: 1900 }, goToNotes: false });
    try {
      const { page } = s;
      await page.evaluate(() => { window.location.hash = '#sketch'; });
      await page.waitForSelector('#sketch-canvas');
      await page.waitForSelector('#sketch-root .side-scroll');
      await lockChecks(page, SKETCH, '#sketch-canvas');
      assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);
    } finally { await s.close(); }
  });
} finally {
  await browser.close();
  await site.close();
}
done();
