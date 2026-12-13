// Checks the maths of the scroll bar that sits beside every whiteboard and the sketch pad, without a browser: how big the thumb is and where
// it sits, how far a drag or a tap on the bar moves the pad (a drag is slowed down, never below the speed of the finger), what the keys do, and
// when the bar is locked to fingers and palms because someone is writing. The bar itself (beside the pad, not on it, draggable with a mouse, a
// finger or a stylus) is covered by tests/browser/sidescroll-ui.mjs. Run with:  node tests/sidescroll.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['sideScroll'], ['SIDE_SCROLL', 'sideThumb', 'sideSpeed', 'sideDragTop', 'sideJumpTop', 'sideKeyTop', 'sideLocked', 'sideAllows']);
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

await test('dragging the thumb moves the pad by half as much as it takes for the thumb to follow the finger, and stops at both ends', () => {
  // This pad: the thumb has 375 px of room for 1500 px of sheet, so the thumb alone would carry the pad 4 px for every px of finger. Half of that is 2.
  near(api.sideDragTop({ ...pad, top: 0, dy: 375 }), 750, 'the whole room is half the sheet now');
  near(api.sideDragTop({ ...pad, top: 0, dy: 187.5 }), 375, 'half of it');
  near(api.sideDragTop({ ...pad, top: 750, dy: -93.75 }), 562.5, 'upwards');
  near(api.sideDragTop({ ...pad, top: 1400, dy: 500 }), 1500, 'cannot go past the end');
  near(api.sideDragTop({ ...pad, top: 100, dy: -500 }), 0, 'cannot go above the start');
  near(api.sideDragTop({ ...pad, top: 300, dy: NaN }), 300, 'a broken pointer position changes nothing');
  near(api.sideDragTop({ ...pad, top: 300, dy: 0 }), 300, 'no movement, no scrolling');
});

await test('the drag speed: slower than the thumb following the finger, but never slower than the finger itself, so it is not sluggish', () => {
  assert.ok(api.SIDE_SCROLL.dragGain > 0.25 && api.SIDE_SCROLL.dragGain < 1, 'slower than before, not a crawl');
  assert.ok(api.SIDE_SCROLL.minSpeed >= 1, 'the pad moves at least as far as the finger does');
  near(api.sideSpeed(4), 2, 'a sheet 4 times the bar: half of 4');
  near(api.sideSpeed(12), 6, 'a long sheet: half of 12');
  near(api.sideSpeed(2), 1, 'half of 2 is the speed of the finger');
  near(api.sideSpeed(1.5), 1, 'half of 1.5 would be slower than the finger, so it is the finger speed');
  near(api.sideSpeed(1), 1, 'already as slow as the finger');
  near(api.sideSpeed(0.2), 0.2, 'a sheet barely longer than the bar: the thumb follows the finger exactly, as before');
  for (const bad of [0, -3, NaN, Infinity, undefined]) assert.equal(api.sideSpeed(bad), 0, `${bad} is not a speed`);
  for (const n of [0.01, 0.5, 1, 1.9, 2, 3, 7, 40, 500]) {
    const s = api.sideSpeed(n);
    assert.ok(s <= n + 1e-9, `${n}: never faster than the thumb following the finger`);
    assert.ok(s >= Math.min(n, 1) - 1e-9, `${n}: never slower than the finger, unless the thumb itself is`);
    if (n > 2.5) assert.ok(s < n * 0.75, `${n}: a long sheet is clearly slower than it was`);
  }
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

await test('the bar is locked while someone is writing: a stroke being drawn, or a stylus seen in the last moment; a broken clock never locks it for good', () => {
  assert.ok(api.SIDE_SCROLL.penTailMs >= 500 && api.SIDE_SCROLL.penTailMs <= 3000, 'a short tail after the stylus, long enough to cover the pauses between strokes');
  const t = 10000;
  assert.equal(api.sideLocked({ now: t, until: 0, holding: false }), false, 'nothing going on');
  assert.equal(api.sideLocked({ now: t, until: 0, holding: true }), true, 'a stroke is being drawn');
  assert.equal(api.sideLocked({ now: t, until: t + 1, holding: false }), true, 'the stylus was seen a moment ago');
  assert.equal(api.sideLocked({ now: t, until: t, holding: false }), false, 'and the moment the tail runs out');
  assert.equal(api.sideLocked({ now: t + 5000, until: t, holding: false }), false, 'long ago');
  assert.equal(api.sideLocked({ now: t, until: t + 5000, holding: true }), true, 'both at once');
  for (const bad of [NaN, Infinity, undefined, null]) {
    assert.equal(api.sideLocked({ now: bad, until: t + 1000, holding: false }), false, `a clock reading of ${bad}`);
    assert.equal(api.sideLocked({ now: t, until: bad, holding: false }), false, `an end time of ${bad}`);
  }
  assert.equal(api.sideLocked({}), false, 'no information, no lock');
});

await test('a locked bar turns away fingers and palms only: a stylus, a mouse and anything else may still use it', () => {
  assert.equal(api.sideAllows({ pointerType: 'touch', locked: true }), false, 'a finger or a palm while writing');
  assert.equal(api.sideAllows({ pointerType: 'touch', locked: false }), true, 'a finger when nobody is writing');
  assert.equal(api.sideAllows({ pointerType: 'pen', locked: true }), true, 'the stylus is the one who is writing, and may scroll');
  assert.equal(api.sideAllows({ pointerType: 'mouse', locked: true }), true, 'a mouse');
  assert.equal(api.sideAllows({ pointerType: '', locked: true }), true, 'a pointer of unknown kind');
  assert.equal(api.sideAllows({ locked: true }), true, 'no kind at all');
});

done();
