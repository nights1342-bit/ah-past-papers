// Checks the maths of the scroll bar that sits beside every whiteboard and the sketch pad, without a browser: how big the thumb is and where
// it sits, how far a drag or a tap on the bar moves the pad, and what the keys do. The bar itself (beside the pad, not on it, draggable with a
// mouse, a finger or a stylus) is covered by tests/browser/sidescroll-ui.mjs. Run with:  node tests/sidescroll.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['sideScroll'], ['SIDE_SCROLL', 'sideThumb', 'sideDragTop', 'sideJumpTop', 'sideKeyTop']);
const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m}: ${a} should be ${b}`);

// A pad 500 px tall showing a sheet 2000 px tall, with a bar 500 px tall beside it: a quarter of the sheet is in view.
const pad = { height: 2000, view: 500, track: 500 };

await test('the thumb is as big a part of the bar as the part of the sheet in view, and moves from the top of the bar to the bottom as the pad scrolls', () => {
  const top = api.sideThumb({ ...pad, top: 0 });
  assert.equal(top.scrollable, true);
  near(top.size, 125, 'a quarter of the bar');
  near(top.offset, 0, 'at the top');
  near(top.range, 1500, 'the scrolling distance is the sheet minus the part in view');
  near(api.sideThumb({ ...pad, top: 750 }).offset, 187.5, 'halfway down the sheet is halfway down the room the thumb has');
  near(api.sideThumb({ ...pad, top: 1500 }).offset, 375, 'at the bottom the thumb touches the end of the bar (500 - 125)');
});

await test('the thumb never gets smaller than a finger can hit, even on a very long sheet', () => {
  const long = api.sideThumb({ height: 100000, view: 500, track: 500, top: 0 });
  near(long.size, api.SIDE_SCROLL.minThumb, 'the smallest thumb');
  assert.ok(api.SIDE_SCROLL.minThumb >= 44, 'at least 44 px, the size of a touch target');
  near(api.sideThumb({ height: 100000, view: 500, track: 500, top: 99500 }).offset, 500 - api.SIDE_SCROLL.minThumb, 'and it still reaches the end');
  const tiny = api.sideThumb({ height: 100000, view: 20, track: 30, top: 0 });
  assert.ok(tiny.size <= 30, 'a bar shorter than the smallest thumb is filled by the thumb, not overflowed');
});

await test('a pad whose sheet fits in view, or a bar with no room, has nothing to scroll and says so, with numbers that are safe to use', () => {
  for (const bad of [
    { height: 400, view: 500, track: 500, top: 0 },
    { height: 500, view: 500, track: 500, top: 0 },
    { height: 0, view: 0, track: 0, top: 0 },
    { height: NaN, view: 500, track: 500, top: 0 },
    { height: 2000, view: 500, track: NaN, top: 0 },
    { height: Infinity, view: 500, track: 500, top: 0 },
    { height: 2000, view: -5, track: 500, top: 0 },
  ]) {
    const t = api.sideThumb(bad);
    assert.equal(t.scrollable, false, JSON.stringify(bad));
    for (const k of ['size', 'offset', 'range']) assert.ok(Number.isFinite(t[k]) && t[k] >= 0, `${k} is a finite number (${JSON.stringify(bad)})`);
  }
  assert.equal(api.sideDragTop({ height: 400, view: 500, track: 500, top: 0, dy: 80 }), 0, 'nothing to drag');
  assert.equal(api.sideJumpTop({ height: 400, view: 500, track: 500, y: 80 }), 0, 'nothing to jump to');
});

await test('a scroll position outside the sheet (a bounce, a stale value) is drawn at the nearest end, never off the bar', () => {
  near(api.sideThumb({ ...pad, top: -80 }).offset, 0, 'above the top');
  near(api.sideThumb({ ...pad, top: 9999 }).offset, 375, 'below the end');
  near(api.sideThumb({ ...pad, top: NaN }).offset, 0, 'not a number');
});

await test('dragging the thumb moves the pad by as much as the thumb moved along the room it has, and stops at both ends', () => {
  near(api.sideDragTop({ ...pad, top: 0, dy: 375 }), 1500, 'the whole room is the whole sheet');
  near(api.sideDragTop({ ...pad, top: 0, dy: 187.5 }), 750, 'half of it');
  near(api.sideDragTop({ ...pad, top: 750, dy: -93.75 }), 375, 'upwards');
  near(api.sideDragTop({ ...pad, top: 1400, dy: 500 }), 1500, 'cannot go past the end');
  near(api.sideDragTop({ ...pad, top: 100, dy: -500 }), 0, 'cannot go above the start');
  near(api.sideDragTop({ ...pad, top: 300, dy: NaN }), 300, 'a broken pointer position changes nothing');
  near(api.sideDragTop({ ...pad, top: 300, dy: 0 }), 300, 'no movement, no scrolling');
});

await test('a tap on the bar puts the middle of the thumb where the finger is, as far as the ends allow', () => {
  near(api.sideJumpTop({ ...pad, y: 250 }), 750, 'the middle of the bar is the middle of the sheet');
  near(api.sideJumpTop({ ...pad, y: 0 }), 0, 'the top end');
  near(api.sideJumpTop({ ...pad, y: 500 }), 1500, 'the bottom end');
  near(api.sideJumpTop({ ...pad, y: -40 }), 0, 'above the bar');
  near(api.sideJumpTop({ ...pad, y: 900 }), 1500, 'below the bar');
  near(api.sideJumpTop({ ...pad, y: 62.5 + 187.5 / 2 }), 375, 'a quarter of the room: thumb centre at 62.5 + (375 / 4)');
  near(api.sideJumpTop({ ...pad, y: NaN }), 0, 'not a number');
});

await test('the keys on the bar: arrows step, Page keys move most of a screen, Home and End go to the ends; other keys are left alone', () => {
  const k = (key, top) => api.sideKeyTop({ height: 2000, view: 500, top, key });
  near(k('ArrowDown', 100), 140, 'a step of 40');
  near(k('ArrowUp', 100), 60, 'and back');
  near(k('ArrowUp', 10), 0, 'not above the start');
  near(k('PageDown', 0), 450, 'nine tenths of a screen, so a line stays in view');
  near(k('PageUp', 450), 0, 'and back');
  near(k('Home', 900), 0, 'the start');
  near(k('End', 900), 1500, 'the end');
  near(k('ArrowDown', 1490), 1500, 'not past the end');
  assert.equal(k('a', 100), null, 'a letter is not ours');
  assert.equal(k('Tab', 100), null, 'Tab must still move the focus on');
  assert.equal(plain(api.sideKeyTop({ height: 400, view: 500, top: 0, key: 'End' })), 0, 'nothing to scroll');
});

done();
