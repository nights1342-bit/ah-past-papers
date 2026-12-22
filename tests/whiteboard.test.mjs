// Checks the whiteboard note without a browser: the drawing and how it is saved and read back, the limits, the geometry of the line, shape
// and ruler tools, the paper, and that every kind of item is drawn with the calls it should make. Run with:  node tests/whiteboard.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['whiteboard'], ['BOARD_LIMITS', 'BOARD_MAX_UNITS', 'BOARD_SHAPES', 'DRAW_COLOURS', 'screenInk', 'printInk', 'normaliseHex', 'shapePolyline', 'createBoard', 'makeStroke', 'makeShape', 'boardAdd', 'boardUndo', 'boardRedo', 'boardClear', 'boardUsedHeight', 'boardHasInk', 'boardItemsInView', 'serializeBoard', 'parseBoard', 'snapAngle', 'squareTo', 'lineStats', 'lineStatsText', 'RULER_DEFAULT', 'rulerClamp', 'rulerLocal', 'rulerWorld', 'rulerContains', 'rulerHandle', 'rulerOnHandle', 'rulerEdgeNear', 'rulerSnapPoint', 'rulerTurnedTo', 'rulerTicks', 'paperLines', 'drawPaper', 'drawBoardItem', 'boardPenWidth', 'boardEraserWidth', 'BOARD_WIDTH_RANGE', 'PDF_BOARD', 'pdfBoardLayout', 'pdfPageAt', 'pdfBlankPage', 'pdfInsertPage', 'pdfRemovePage', 'pdfBoardFileName', 'pdfNoteIdFromFileName', 'findPdfBoard', 'listedNotes']);
const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const same = (a, b, m) => assert.deepEqual(plain(a), plain(b), m);
const near = (a, b, m, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${m || ''} ${a} is not ${b}`);
const pt = (x, y) => ({ x, y });
const line = (n, y = 0.1) => Array.from({ length: n }, (_, i) => pt(i * 0.002, y));

await test('a stroke keeps its points rounded to four decimals, clamped to the board, with the span it covers; stray points are dropped', () => {
  const s = api.makeStroke({ kind: 'pen', colour: '#C62828', width: 0.004, points: [pt(0.12345678, 0.2), pt(0.12346, 0.20001), pt(-3, 99), pt(NaN, 1), null, pt(0.5, 0.5)] });
  same(s.p, [0.1235, 0.2, 0, 24, 0.5, 0.5]);
  assert.equal(s.c, '#c62828');
  assert.equal(s.k, 'pen');
  near(s.minY, 0.2 - 0.002 - 0.03);
  near(s.maxY, 24 + 0.002 + 0.03);
  assert.equal(api.makeStroke({ points: [] }), null);
  assert.equal(api.makeStroke({ points: [pt(NaN, NaN)] }), null);
  assert.equal(api.makeStroke({ kind: 'laser', points: [pt(0, 0)] }), null);
  assert.equal(api.makeStroke({ points: 'x' }), null);
  assert.equal(api.makeStroke({ colour: 'red', points: [pt(0, 0)] }).c, '#111111', 'only #rrggbb colours are kept');
  assert.equal(api.makeStroke({ colour: 'url(javascript:1)', points: [pt(0, 0)] }).c, '#111111');
  assert.equal(api.makeStroke({ width: 5, points: [pt(0, 0)] }).w, 0.03);
  assert.equal(api.makeStroke({ width: -1, points: [pt(0, 0)] }).w, 0.0015);
  assert.equal(api.makeStroke({ width: 'wide', points: [pt(0, 0)] }).w, 0.004);
  assert.equal(api.makeStroke({ points: [pt(0.3, 0.3)] }).p.length, 2, 'a single tap is a dot');
});

await test('a stroke with too many points is thinned evenly instead of refused, and keeps its first and last point', () => {
  const pts = Array.from({ length: 20000 }, (_, i) => pt(i / 20000, 0.5 + (i % 2) * 0.01));
  const s = api.makeStroke({ points: pts });
  assert.equal(s.p.length / 2, api.BOARD_LIMITS.pointsPerStroke);
  assert.equal(s.p[0], 0);
  assert.equal(s.p[s.p.length - 2], 1, 'the last point (19999/20000, rounded) is kept');
});

await test('shapes: each kind is made from two corners; a tap makes nothing; a shape remembers where it reaches', () => {
  for (const [name, code] of api.BOARD_SHAPES.map(([n, c]) => [n, c])) {
    const sh = api.makeShape({ shape: name, colour: '#1d4ed8', width: 0.006, from: pt(0.1, 0.2), to: pt(0.5, 0.6) });
    assert.equal(sh.t, code, name);
    same(sh.a, [0.1, 0.2, 0.5, 0.6]);
    assert.ok(sh.minY < 0.2 && sh.maxY > 0.6);
  }
  assert.equal(api.makeShape({ shape: 'star', from: pt(0, 0), to: pt(1, 1) }), null);
  assert.equal(api.makeShape({ shape: 'line', from: pt(0.5, 0.5), to: pt(0.5001, 0.5) }), null);
  assert.equal(api.makeShape({ shape: 'line', from: pt(NaN, 0), to: pt(1, 1) }), null);
  assert.equal(api.makeShape({ shape: 'line', from: null, to: pt(1, 1) }), null);
});

await test('the board: items are added in order; undo and redo walk back and forth; clear gives back what it took; the limits stop a drawing growing without end', () => {
  const b = api.createBoard();
  const a = api.makeStroke({ points: line(3) });
  const c = api.makeShape({ shape: 'rect', from: pt(0, 0.5), to: pt(0.2, 0.7) });
  assert.equal(api.boardAdd(b, a), true);
  assert.equal(api.boardAdd(b, c), true);
  assert.equal(api.boardAdd(b, null), false);
  assert.equal(api.boardHasInk(b), true);
  near(api.boardUsedHeight(b), c.maxY);
  const undone = api.boardUndo(b);
  assert.equal(undone, c);
  assert.equal(b.items.length, 1);
  assert.equal(api.boardRedo(b, undone), true);
  assert.equal(api.boardUndo(api.createBoard()), null);
  assert.equal(api.boardClear(b).length, 2);
  assert.equal(b.items.length, 0);
  // an eraser stroke alone is not ink
  const e = api.createBoard();
  api.boardAdd(e, api.makeStroke({ kind: 'er', points: line(2) }));
  assert.equal(api.boardHasInk(e), false);
  // limits
  const full = api.createBoard();
  for (let i = 0; i < api.BOARD_LIMITS.items; i++) assert.equal(api.boardAdd(full, api.makeShape({ shape: 'line', from: pt(0, 0), to: pt(1, 0.1) })), true);
  assert.equal(api.boardAdd(full, api.makeShape({ shape: 'line', from: pt(0, 0), to: pt(1, 0.1) })), false, 'item limit');
  const heavy = api.createBoard();
  let added = 0;
  while (api.boardAdd(heavy, api.makeStroke({ points: Array.from({ length: 3000 }, (_, i) => pt(i % 2 ? 0.1 : 0.9, 0.5 + i / 10000)) }))) added++;
  assert.equal(added, 66, 'the point limit (200,000) stops it after 66 strokes of 3,000 points');
});

await test('only what is on screen is drawn: items are picked by the band they reach into', () => {
  const b = api.createBoard();
  api.boardAdd(b, api.makeStroke({ points: line(3, 0.1) }));
  api.boardAdd(b, api.makeStroke({ points: line(3, 5) }));
  api.boardAdd(b, api.makeShape({ shape: 'oval', from: pt(0, 9), to: pt(0.4, 10) }));
  assert.equal(api.boardItemsInView(b, 0, 1).length, 1);
  assert.equal(api.boardItemsInView(b, 4.9, 5.1).length, 1);
  assert.equal(api.boardItemsInView(b, 0, 20).length, 3);
  assert.equal(api.boardItemsInView(b, 6, 8).length, 0);
});

await test('save and read back: the drawing comes back the same; the saved text holds nothing but what is needed to draw it', () => {
  const b = api.createBoard();
  b.paper = 'grid';
  api.boardAdd(b, api.makeStroke({ kind: 'hi', colour: '#c2410c', width: 0.01, points: line(4, 0.3) }));
  api.boardAdd(b, api.makeShape({ shape: 'arrow', colour: '#15803d', from: pt(0.1, 0.1), to: pt(0.9, 0.4) }));
  api.boardAdd(b, api.makeStroke({ kind: 'er', width: 0.02, points: line(2, 0.3) }));
  const text = api.serializeBoard(b);
  const data = JSON.parse(text);
  assert.equal(data.v, 1);
  assert.equal(data.paper, 'grid');
  same(Object.keys(data.items[0]).sort(), ['c', 'k', 'p', 't', 'w']);
  same(Object.keys(data.items[1]).sort(), ['a', 'c', 't', 'w']);
  const back = api.parseBoard(text);
  assert.equal(back.paper, 'grid');
  assert.equal(api.serializeBoard(back), text, 'saving what was read gives the same text');
  same(back.items.map((i) => i.t), ['p', 'a', 'p']);
  assert.ok(Number.isFinite(back.items[0].minY), 'the span is worked out again');
});

await test('reading a file that is damaged or hostile: nothing runs, nothing breaks, what is good is kept, the limits hold', () => {
  for (const bad of [null, undefined, '', 'not json', '[]', '{}', '{"v":2,"items":[]}', '{"v":1}', '{"v":1,"items":"x"}', 5, 'x'.repeat(9 * 1024 * 1024)]) assert.equal(api.parseBoard(bad), null, String(bad).slice(0, 20));
  const text = JSON.stringify({ v: 1, paper: 'dots<script>', items: [
    { t: 'p', k: 'pen', c: '#111111', w: 0.004, p: [0.1, 0.1, 0.2, 0.2] },
    { t: 'p', k: 'pen', c: 'javascript:alert(1)', w: 99, p: [0.1, 0.1, 5, -5] },
    { t: 'p', k: 'pen', p: [0.1] },
    { t: 'p', k: 'pen', p: 'abc' },
    { t: 'p', k: 'bomb', p: [0, 0] },
    { t: 'z', a: [0, 0, 1, 1] },
    { t: 'r', c: '#111111', w: 0.004, a: [0, 0, 1] },
    { t: 'r', c: '#111111', w: 0.004, a: [0.1, 0.1, 0.5, 0.5] },
    'text', null, 7,
  ] });
  const b = api.parseBoard(text);
  assert.equal(b.paper, 'plain', 'an unknown paper is plain');
  assert.equal(b.items.length, 3, 'two strokes (one with its colour and width repaired) and one shape');
  assert.equal(b.items[1].c, '#111111');
  assert.equal(b.items[1].w, 0.03);
  same(b.items[1].p, [0.1, 0.1, 1, 0]);
  const many = JSON.stringify({ v: 1, items: Array.from({ length: 9000 }, () => ({ t: 'l', c: '#111111', w: 0.004, a: [0, 0, 1, 1] })) });
  assert.equal(api.parseBoard(many).items.length, api.BOARD_LIMITS.items);
  const long = JSON.stringify({ v: 1, items: [{ t: 'p', k: 'pen', c: '#111111', w: 0.004, p: Array.from({ length: 20000 }, (_, i) => i / 20000) }] });
  assert.equal(api.parseBoard(long).items.length, 0, 'one stroke past the limit is left out, not cut');
});

await test('straight lines: angles snap to steps of 15 degrees at the same length; a square keeps the longer side and the direction', () => {
  const a = pt(0.5, 0.5);
  const s = api.snapAngle(a, pt(0.9, 0.52));
  near(Math.atan2(s.y - a.y, s.x - a.x), 0, 'close to flat becomes flat', 1e-9);
  near(Math.hypot(s.x - a.x, s.y - a.y), Math.hypot(0.4, 0.02), 'same length', 1e-9);
  const d = api.snapAngle(a, pt(0.6, 0.6));
  near(Math.atan2(d.y - a.y, d.x - a.x), Math.PI / 4, 'a diagonal stays a diagonal', 1e-9);
  const u = api.snapAngle(a, pt(0.5, 0.2));
  near(u.x, 0.5, 'straight up', 1e-9);
  same(api.snapAngle(a, a), { x: 0.5, y: 0.5 });
  same(api.snapAngle(a, pt(0.9, 0.5), 0), { x: 0.9, y: 0.5 });
  same(api.squareTo(pt(0.1, 0.1), pt(0.4, 0.2)), { x: 0.4, y: 0.4 });
  same(api.squareTo(pt(0.4, 0.4), pt(0.3, 0.0)), { x: 0, y: 0 }, 'dragged up and to the left');
  same(api.squareTo(pt(0.1, 0.1), pt(0.1, 0.1)), { x: 0.1, y: 0.1 });
});

await test('the line readout: length in board units (100 across) and the angle a maths class would measure', () => {
  same(api.lineStats(pt(0, 0.5), pt(0.25, 0.5)), { length: 25, angle: 0 });
  same(api.lineStats(pt(0.2, 0.5), pt(0.2, 0.3)), { length: 20, angle: 90 }, 'drawn upwards on the screen is +90');
  same(api.lineStats(pt(0.2, 0.5), pt(0.2, 0.7)), { length: 20, angle: -90 });
  same(api.lineStats(pt(0.5, 0.5), pt(0.4, 0.5)), { length: 10, angle: 180 });
  const s = api.lineStats(pt(0, 0), pt(0.3, -0.3));
  assert.equal(s.angle, 45);
  assert.equal(s.length, 42.4);
  assert.equal(api.lineStatsText(pt(0, 0.5), pt(0.25, 0.5)), 'Length 25.0 · Angle 0.0°');
  assert.equal(api.lineStats(pt(0, 0), pt(0, 0)).angle, 0, 'no minus zero');
});

await test('the ruler: points go into its own frame and back; its body, its handle and its two edges are found; a pen near an edge is put on the edge', () => {
  const r = { x: 0.5, y: 0.5, angle: 0, length: 0.8, thickness: 0.1 };
  const l = api.rulerLocal(r, pt(0.7, 0.55));
  near(l.u, 0.2); near(l.v, 0.05);
  const back = api.rulerWorld(r, l.u, l.v);
  near(back.x, 0.7); near(back.y, 0.55);
  const turned = { ...r, angle: Math.PI / 2 };
  const l2 = api.rulerLocal(turned, pt(0.5, 0.9));
  near(l2.u, 0.4); near(l2.v, 0, 'a ruler standing up: a point below its centre is along it');
  assert.equal(api.rulerContains(r, pt(0.5, 0.5)), true);
  assert.equal(api.rulerContains(r, pt(0.5, 0.56)), false);
  assert.equal(api.rulerContains(r, pt(0.5, 0.56), 0.02), true);
  assert.equal(api.rulerContains(r, pt(1.0, 0.5)), false);
  const hnd = api.rulerHandle(r);
  near(hnd.x, 0.9); near(hnd.y, 0.5);
  assert.equal(api.rulerOnHandle(r, pt(0.9, 0.5)), true);
  assert.equal(api.rulerOnHandle(r, pt(0.5, 0.5)), false);
  assert.equal(api.rulerEdgeNear(r, pt(0.3, 0.44)), -1, 'near the upper edge (y = 0.45)');
  assert.equal(api.rulerEdgeNear(r, pt(0.3, 0.56)), 1);
  assert.equal(api.rulerEdgeNear(r, pt(0.3, 0.5)), 0, 'in the middle of the bar is far from both edges');
  assert.equal(api.rulerEdgeNear(r, pt(0.3, 0.3)), 0);
  assert.equal(api.rulerEdgeNear(r, pt(0.98, 0.44)), 0, 'beyond the end');
  const snapped = api.rulerSnapPoint(r, pt(0.3, 0.46), -1);
  near(snapped.x, 0.3); near(snapped.y, 0.45);
  const clamped = api.rulerSnapPoint(r, pt(1.4, 0.46), -1);
  near(clamped.x, 0.9, 'it stays inside the ends of the ruler');
  const t = api.rulerTurnedTo(r, pt(0.5, 0.9));
  near(t.angle, Math.PI / 2);
  assert.equal(t.x, 0.5);
  // a tilted ruler: drawing along its edge gives a straight tilted line
  const tilt = { ...r, angle: Math.PI / 6 };
  const p1 = api.rulerSnapPoint(tilt, api.rulerWorld(tilt, -0.2, -0.05), -1);
  const p2 = api.rulerSnapPoint(tilt, api.rulerWorld(tilt, 0.3, -0.05), -1);
  near(Math.atan2(p2.y - p1.y, p2.x - p1.x), Math.PI / 6, 'the angle of the ruler', 1e-9);
});

await test('the ruler is kept sensible, and its marks are in board units: one every 2, a longer one with a number every 10', () => {
  assert.deepEqual(plain(api.rulerClamp({})), plain(api.RULER_DEFAULT));
  const c = api.rulerClamp({ x: 99, y: -4, angle: 'x', length: 9, thickness: 0 });
  assert.equal(c.x, 1.2); assert.equal(c.y, 0); assert.equal(c.angle, 0); assert.equal(c.length, 1.4); assert.equal(c.thickness, 0.04);
  const ticks = api.rulerTicks({ ...api.RULER_DEFAULT, length: 0.5 });
  assert.equal(ticks.length, 26, '0 to 50 board units in steps of 2');
  assert.equal(ticks.filter((t) => t.major).length, 6);
  same(ticks.filter((t) => t.label).map((t) => t.label), ['0', '10', '20', '30', '40', '50']);
  near(ticks[0].u, -0.25);
  near(ticks[ticks.length - 1].u, 0.25);
});

await test('paper: plain has no lines; a grid is 20 squares across with a stronger line every fifth; lines follow the scroll', () => {
  assert.equal(api.paperLines('plain', 1000, 700, 0).length, 0);
  assert.equal(api.paperLines('dots', 1000, 700, 0).length, 0);
  assert.equal(api.paperLines('grid', 0, 700, 0).length, 0);
  const g = api.paperLines('grid', 1000, 700, 0);
  const vertical = g.filter((l) => l.x1 === l.x2);
  const horizontal = g.filter((l) => l.y1 === l.y2);
  assert.equal(vertical.length, 19);
  assert.equal(vertical.filter((l) => l.major).length, 3);
  same(horizontal.map((l) => l.y1).slice(0, 3), [50, 100, 150]);
  assert.equal(horizontal.filter((l) => l.major).length, 2, 'lines 5 and 10 (250 and 500) are strong; 15 would be at 750');
  const scrolled = api.paperLines('grid', 1000, 700, 975);
  assert.deepEqual(plain(scrolled.filter((l) => l.y1 === l.y2).map((l) => l.y1).slice(0, 2)), [25, 75], 'the grid line at 1000 is 25 pixels into the strip');
  const lined = api.paperLines('lined', 1600, 500, 0);
  assert.equal(lined.every((l) => l.y1 === l.y2), true);
  assert.equal(lined[0].y1, 100);
});

// A pretend canvas that writes down what it is asked to do.
function recorder() {
  const calls = [];
  const state = {};
  const handler = {
    get(_t, name) {
      if (name === 'calls') return calls;
      if (name === 'state') return state;
      return (...args) => { calls.push([name, ...args.map((a) => (typeof a === 'number' ? Math.round(a * 1000) / 1000 : a))]); };
    },
    set(_t, name, value) { state[name] = value; calls.push([`set ${name}`, value]); return true; },
  };
  return new Proxy({}, handler);
}
const names = (ctx) => ctx.calls.map((c) => c[0]);

await test('drawing: a pen stroke is a curve through its points; a highlighter is wide and see-through; an eraser takes away; a dot is a circle', () => {
  const W = 1000;
  const pen = api.makeStroke({ kind: 'pen', colour: '#1d4ed8', width: 0.005, points: [pt(0.1, 0.1), pt(0.2, 0.15), pt(0.3, 0.1), pt(0.4, 0.2)] });
  let ctx = recorder();
  api.drawBoardItem(ctx, pen, W, 0);
  assert.ok(names(ctx).includes('quadraticCurveTo') && names(ctx).includes('stroke'));
  assert.equal(ctx.calls.find((c) => c[0] === 'set strokeStyle')[1], '#6689ea', 'a dark blue from the time the page was white is shown lighter on black');
  assert.equal(ctx.calls.find((c) => c[0] === 'set lineWidth')[1], 5);
  assert.equal(ctx.calls.find((c) => c[0] === 'set globalCompositeOperation')[1], 'source-over');
  assert.deepEqual(names(ctx).filter((n) => n === 'save' || n === 'restore'), ['save', 'restore']);
  const moveTo = ctx.calls.find((c) => c[0] === 'moveTo');
  assert.deepEqual(moveTo.slice(1), [100, 100]);
  ctx = recorder();
  api.drawBoardItem(ctx, pen, W, 60);
  assert.deepEqual(ctx.calls.find((c) => c[0] === 'moveTo').slice(1), [100, 40], 'scrolled 60 pixels down');
  ctx = recorder();
  api.drawBoardItem(ctx, api.makeStroke({ kind: 'hi', colour: '#c2410c', width: 0.01, points: line(3) }), W, 0);
  assert.equal(ctx.calls.find((c) => c[0] === 'set globalAlpha')[1], 0.35);
  assert.equal(ctx.calls.find((c) => c[0] === 'set lineWidth')[1], 30, 'three times as wide as a pen of the same setting');
  ctx = recorder();
  api.drawBoardItem(ctx, api.makeStroke({ kind: 'er', width: 0.02, points: line(3) }), W, 0);
  assert.equal(ctx.calls.find((c) => c[0] === 'set globalCompositeOperation')[1], 'destination-out');
  ctx = recorder();
  api.drawBoardItem(ctx, api.makeStroke({ points: [pt(0.5, 0.5)] }), W, 0);
  assert.ok(names(ctx).includes('arc') && names(ctx).includes('fill'));
});

await test('drawing: every shape makes the path it should, and the arrow gets two head strokes', () => {
  const W = 1000;
  const draw = (shape) => { const ctx = recorder(); api.drawBoardItem(ctx, api.makeShape({ shape, from: pt(0.1, 0.2), to: pt(0.5, 0.4) }), W, 0); return ctx; };
  let ctx = draw('line');
  assert.deepEqual(names(ctx).filter((n) => n === 'moveTo' || n === 'lineTo'), ['moveTo', 'lineTo']);
  ctx = draw('arrow');
  assert.equal(names(ctx).filter((n) => n === 'moveTo').length, 3);
  assert.equal(names(ctx).filter((n) => n === 'lineTo').length, 3);
  ctx = draw('rect');
  assert.deepEqual(ctx.calls.find((c) => c[0] === 'rect').slice(1), [100, 200, 400, 200]);
  ctx = draw('oval');
  const e = ctx.calls.find((c) => c[0] === 'ellipse');
  assert.deepEqual(e.slice(1, 5), [300, 300, 200, 100]);
  ctx = draw('triangle');
  assert.deepEqual(ctx.calls.filter((c) => c[0] === 'moveTo' || c[0] === 'lineTo').map((c) => c.slice(0, 3)), [['moveTo', 300, 200], ['lineTo', 500, 400], ['lineTo', 100, 400]]);
  assert.ok(names(ctx).includes('closePath'));
  // a rectangle dragged up and to the left is the same rectangle
  ctx = recorder();
  api.drawBoardItem(ctx, api.makeShape({ shape: 'rect', from: pt(0.5, 0.4), to: pt(0.1, 0.2) }), W, 0);
  assert.deepEqual(ctx.calls.find((c) => c[0] === 'rect').slice(1), [100, 200, 400, 200]);
});

await test('the paper is drawn as lines in two strengths, nothing for plain paper', () => {
  let ctx = recorder();
  api.drawPaper(ctx, 'plain', 1000, 700, 0);
  assert.equal(ctx.calls.length, 0);
  ctx = recorder();
  api.drawPaper(ctx, 'grid', 1000, 700, 0);
  assert.equal(names(ctx).filter((n) => n === 'stroke').length, 2);
  assert.ok(names(ctx).filter((n) => n === 'moveTo').length > 20);
});

await test('line width sliders map to board widths that are always inside the allowed range, thicker as the slider goes up', () => {
  const R = api.BOARD_WIDTH_RANGE;
  let last = 0;
  for (let s = 1; s <= 16; s++) { const w = api.boardPenWidth(s); assert.ok(w >= R.min && w <= R.max, `pen ${s}`); assert.ok(w > last, `pen ${s} thicker`); last = w; }
  last = 0;
  for (let s = 1; s <= 18; s++) { const w = api.boardEraserWidth(s); assert.ok(w >= R.min && w <= R.max, `eraser ${s}`); assert.ok(w > last, `eraser ${s} bigger`); last = w; }
  assert.equal(api.boardPenWidth(-5), api.boardPenWidth(1));
  assert.equal(api.boardPenWidth(999), api.boardPenWidth(16));
  assert.equal(api.boardEraserWidth('x'), api.boardEraserWidth(1));
  assert.ok(api.boardEraserWidth(18) > api.boardPenWidth(16), 'the biggest eraser is bigger than the thickest pen');
});

// ---------------------------------------------------------------- a whiteboard whose paper is a PDF
const PAGES = () => [{ s: 'p', n: 1, a: 1.4142 }, { s: 'p', n: 2, a: 1 }, { s: 'p', n: 3, a: 1.4142 }];
const pdfBoard = () => api.createBoard({ note: 'pdf-note_1', pages: PAGES() });

await test('PDF board: the pages are stacked down the board with a small gap, and a place on the board is found on its page', () => {
  const L = api.pdfBoardLayout(PAGES());
  near(L.rows[0].top, 0); near(L.rows[0].bottom, 1.4142);
  near(L.rows[1].top, 1.4342); near(L.rows[1].bottom, 2.4342);
  near(L.rows[2].top, 2.4542); near(L.rows[2].bottom, 3.8684);
  near(L.total, 3.8884, 'the whole board is as tall as its pages and the last gap');
  same(api.pdfBoardLayout([]), { rows: [], total: 0 });
  assert.equal(api.pdfPageAt(L, 0.5), 0);
  assert.equal(api.pdfPageAt(L, 1.42), 0, 'in the gap: the page above');
  assert.equal(api.pdfPageAt(L, 1.5), 1);
  assert.equal(api.pdfPageAt(L, -3), 0, 'above the first page');
  assert.equal(api.pdfPageAt(L, 99), 2, 'below the last page');
  assert.equal(api.pdfPageAt(api.pdfBoardLayout([]), 1), -1, 'no pages, no page');
  assert.equal(api.PDF_BOARD.version, 2);
});

await test('PDF board: adding a page moves the writing below it down and taking it away puts every item back exactly; the ends and the PDF pages are guarded', () => {
  const b = pdfBoard();
  api.boardAdd(b, api.makeStroke({ points: [pt(0.1, 0.2), pt(0.3, 0.3)], maxY: b.maxUnits })); // on page 1
  api.boardAdd(b, api.makeStroke({ points: [pt(0.1, 1.3), pt(0.3, 1.45)], maxY: b.maxUnits })); // starts on page 1 and runs into the gap: stays
  api.boardAdd(b, api.makeShape({ shape: 'rect', from: pt(0.1, 1.6), to: pt(0.4, 2.0), maxY: b.maxUnits })); // page 2
  api.boardAdd(b, api.makeStroke({ points: [pt(0.5, 3.0), pt(0.6, 3.1)], maxY: b.maxUnits })); // page 3
  const before = api.serializeBoard(b);
  const r = api.pdfInsertPage(b, 0, api.pdfBlankPage(1.4142, 'lined'));
  assert.equal(r.index, 1);
  near(r.dy, 1.4342);
  near(r.fromY, 1.4142);
  same(b.pdf.pages.map((p) => p.s), ['p', 'b', 'p', 'p']);
  same(b.pdf.pages[1], { s: 'b', a: 1.4142, paper: 'lined' });
  same(b.items[0].p, [0.1, 0.2, 0.3, 0.3], 'writing on the first page stays');
  same(b.items[1].p, [0.1, 1.3, 0.3, 1.45], 'a stroke that starts above the new page stays');
  same(b.items[2].a, [0.1, 3.0342, 0.4, 3.4342], 'the shape on page 2 moved down by a page and a gap');
  same(b.items[3].p, [0.5, 4.4342, 0.6, 4.5342]);
  near(b.items[2].minY, 3.0342 - b.items[2].w / 2 - 0.03, 'its span moved too');
  near(b.maxUnits, api.pdfBoardLayout(b.pdf.pages).total, 'the board grew with its pages');
  api.pdfRemovePage(b, 1);
  assert.equal(api.serializeBoard(b), before, 'taking the page away again gives back exactly what was saved');
  api.pdfRemovePage(b, 0); // a page of the PDF itself cannot be removed
  assert.equal(b.pdf.pages.length, 3);
  // at the end: nothing to move, the document just grows
  const end = api.pdfInsertPage(b, b.pdf.pages.length - 1, api.pdfBlankPage(1.4142, 'plain'));
  assert.equal(end.index, 3);
  assert.equal(api.serializeBoard(b).includes('"s":"b"'), true);
  assert.equal(api.pdfInsertPage(b, 99, api.pdfBlankPage(1.4142, 'grid')).index, 4, 'past the end counts as the end');
  assert.equal(api.pdfInsertPage(api.createBoard(), 0, api.pdfBlankPage(1, 'plain')), null, 'a board with no PDF has no pages to add to');
  assert.equal(api.pdfInsertPage(api.createBoard({ note: 'n', pages: [] }), 0, api.pdfBlankPage(1, 'plain')), null, 'nor one whose pages are not known yet');
  same(api.pdfBlankPage(NaN, 'dots'), { s: 'b', a: api.PDF_BOARD.blankAspect, paper: 'plain' }, 'a nonsense page shape or paper is repaired');
});

await test('PDF board: saved as version 2 with its page list and read back the same; a plain whiteboard is saved exactly as before', () => {
  assert.equal(api.serializeBoard(api.createBoard()), '{"v":1,"paper":"plain","items":[]}');
  const b = pdfBoard();
  api.pdfInsertPage(b, 2, api.pdfBlankPage(1.4142, 'grid'));
  api.boardAdd(b, api.makeStroke({ points: [pt(0.1, 4.5), pt(0.2, 4.6)], maxY: b.maxUnits }));
  const text = api.serializeBoard(b);
  const data = JSON.parse(text);
  assert.equal(data.v, 2);
  same(data.pdf.note, 'pdf-note_1');
  same(data.pdf.pages[3], { s: 'b', a: 1.4142, paper: 'grid' });
  const back = api.parseBoard(text);
  assert.equal(api.serializeBoard(back), text);
  same(back.pdf, b.pdf);
  near(back.maxUnits, api.pdfBoardLayout(back.pdf.pages).total);
  assert.equal(back.items.length, 1, 'writing as far down as page 4 is kept: a PDF board is taller than a plain one');
  near(back.items[0].p[1], 4.5);
  assert.equal(api.parseBoard(JSON.stringify({ v: 1, items: [] })).pdf, null);
  assert.equal(api.parseBoard(JSON.stringify({ v: 1, items: [] })).maxUnits, api.BOARD_MAX_UNITS);
});

await test('PDF board: a damaged or hostile page list is refused as a whole (a PDF board that shifts its pages would misplace the writing), and a plain board ignores one', () => {
  const file = (pdf, v = 2) => JSON.stringify({ v, paper: 'plain', items: [{ t: 'l', c: '#111111', w: 0.004, a: [0.1, 0.1, 0.5, 0.5] }], pdf });
  const ok = { note: 'n_1', pages: [{ s: 'p', n: 1, a: 1.4 }, { s: 'b', a: 1.4142, paper: 'lined' }] };
  assert.equal(api.parseBoard(file(ok)).pdf.pages.length, 2);
  assert.equal(api.parseBoard(file({ note: 'n_1', pages: [] })).pdf.pages.length, 0, 'a PDF board whose pages are not known yet is valid');
  const bad = [
    { ...ok, note: '../x' }, { ...ok, note: 5 }, { ...ok, note: '' }, { ...ok, note: 'a'.repeat(65) }, { ...ok, note: 'a b' },
    { note: 'n_1' }, { ...ok, pages: 'x' }, { ...ok, pages: null }, { ...ok, pages: [null] },
    { ...ok, pages: Array.from({ length: 501 }, (_, i) => ({ s: 'p', n: i + 1, a: 1.4 })) },
    { ...ok, pages: [{ s: 'p', n: 1, a: 0 }] }, { ...ok, pages: [{ s: 'p', n: 1, a: 99 }] }, { ...ok, pages: [{ s: 'p', n: 1, a: -1 }] },
    { ...ok, pages: [{ s: 'p', n: 1, a: null }] }, { ...ok, pages: [{ s: 'p', n: 1, a: '1.4' }] },
    { ...ok, pages: [{ s: 'z', n: 1, a: 1.4 }] }, { ...ok, pages: [{ s: 'p', n: 0, a: 1.4 }] }, { ...ok, pages: [{ s: 'p', n: 1.5, a: 1.4 }] },
    { ...ok, pages: [{ s: 'p', a: 1.4 }] }, { ...ok, pages: [{ s: 'b' }] },
    5, 'x', [], null,
  ];
  for (const b of bad) assert.equal(api.parseBoard(file(b)), null, JSON.stringify(b).slice(0, 80));
  assert.equal(api.parseBoard(file(undefined)), null, 'version 2 without a PDF part is not a board this page knows');
  const plainWith = api.parseBoard(file(ok, 1));
  assert.equal(plainWith.pdf, null, 'a version 1 file never has a PDF');
  assert.equal(plainWith.items.length, 1, 'and keeps its writing');
  assert.equal(api.parseBoard(file({ ...ok, pages: [{ s: 'b', a: 1.4142, paper: 'dots<script>' }] })).pdf.pages[0].paper, 'plain', 'an unknown paper is plain');
});

await test('PDF board: it holds more writing than a plain whiteboard but still has a limit, and a point cannot be put below its last page', () => {
  const items = Array.from({ length: 13000 }, () => ({ t: 'l', c: '#111111', w: 0.004, a: [0, 0, 1, 1] }));
  const big = api.parseBoard(JSON.stringify({ v: 2, items, pdf: { note: 'n', pages: [{ s: 'p', n: 1, a: 1.4 }] } }));
  assert.equal(big.items.length, api.PDF_BOARD.items);
  assert.equal(api.PDF_BOARD.items, 12000);
  assert.equal(api.boardAdd(big, api.makeShape({ from: pt(0, 0), to: pt(1, 1), maxY: big.maxUnits })), false, 'full');
  const b = pdfBoard();
  near(api.makeStroke({ points: [pt(0.5, 99)], maxY: b.maxUnits }).p[1], b.maxUnits, 'clamped to the last page');
  near(api.makeStroke({ points: [pt(0.5, 99)] }).p[1], 24, 'a plain board still ends at 24');
  near(api.makeShape({ from: pt(0, 0), to: pt(0.5, 99), maxY: 3 }).a[3], 3);
});

await test('PDF board: a PDF note finds its board through the board\'s file name, the oldest one if two were made at once, and nothing else is taken for it', () => {
  assert.equal(api.pdfBoardFileName('abc_12-X'), 'pdf-abc_12-X.json');
  assert.equal(api.pdfBoardFileName('../x'), null);
  assert.equal(api.pdfBoardFileName(''), null);
  assert.equal(api.pdfNoteIdFromFileName('pdf-abc_12-X.json'), 'abc_12-X');
  for (const bad of ['whiteboard.json', 'pdf-.json', 'pdf-../x.json', 'pdf-a b.json', `pdf-${'a'.repeat(65)}.json`, 'pdf-a.pdf', 'xpdf-a.json', null, undefined, 5]) assert.equal(api.pdfNoteIdFromFileName(bad), null, String(bad));
  const note = (id, kind, name, createdAt = 1) => ({ id, kind, createdAt, file: name === null ? null : { name } });
  const notes = [note('b1', 'board', 'whiteboard.json'), note('late', 'board', 'pdf-p1.json', 50), note('early', 'board', 'pdf-p1.json', 10), note('t', 'text', null), note('f', 'file', 'pdf-p1.json'), note('other', 'board', 'pdf-p2.json')];
  assert.equal(api.findPdfBoard(notes, 'p1').id, 'early');
  assert.equal(api.findPdfBoard(notes, 'p2').id, 'other');
  assert.equal(api.findPdfBoard(notes, 'p3'), null);
  assert.equal(api.findPdfBoard(null, 'p1'), null);
  assert.equal(api.findPdfBoard(notes, '../x'), null);
});

await test('the Notes list shows a PDF that has been written on as one note: the board that holds the writing is not listed beside it, and the PDF carries the time of the latest change to either', () => {
  const pdf = (id, updatedAt, type = 'application/pdf') => ({ id, kind: 'file', createdAt: 1, updatedAt, title: id, file: { name: `${id}.pdf`, type } });
  const board = (id, name, createdAt, updatedAt) => ({ id, kind: 'board', createdAt, updatedAt, title: id, file: name === null ? null : { name } });
  const notes = [pdf('p1', 100), board('w1', 'pdf-p1.json', 5, 300), pdf('p2', 200), { id: 't', kind: 'text', createdAt: 1, updatedAt: 50, title: 't', file: null }, board('plain', 'whiteboard.json', 1, 10)];
  const got = api.listedNotes(notes, true);
  assert.deepEqual(got.notes.map((n) => n.id), ['p1', 'p2', 't', 'plain'], 'the writing\'s board is gone from the list, everything else stays in order');
  const p1 = got.notes.find((n) => n.id === 'p1');
  assert.equal(p1.writtenOn, true);
  assert.equal(p1.updatedAt, 300, 'the PDF is as recent as the writing on it');
  assert.equal(got.notes.find((n) => n.id === 'p2').writtenOn, undefined, 'a PDF nobody wrote on is as it was');
  assert.equal(got.notes.find((n) => n.id === 'p2').updatedAt, 200);
  assert.equal(got.companions.get('p1').id, 'w1', 'and the board that holds the writing can be found');
  assert.equal(got.companions.has('p2'), false);
  assert.equal(notes[0].updatedAt, 100, 'the notes it was given are not changed');
  assert.equal(notes[0].writtenOn, undefined);

  // a PDF that is older than its writing keeps its own time when the writing is older
  const older = api.listedNotes([pdf('p1', 900), board('w1', 'pdf-p1.json', 5, 300)], true).notes[0];
  assert.equal(older.updatedAt, 900);

  // a board whose PDF is not there (deleted, or not arrived yet) is listed as a whiteboard, so its writing can be reached
  const orphan = api.listedNotes([board('w9', 'pdf-gone.json', 5, 300), pdf('p1', 100)], true);
  assert.deepEqual(orphan.notes.map((n) => n.id), ['w9', 'p1']);
  assert.equal(orphan.notes[0].writtenOn, undefined);
  // a picture is not a PDF: a board named after it is not its writing
  const picture = api.listedNotes([pdf('img', 100, 'image/png'), board('w2', 'pdf-img.json', 5, 300)], true);
  assert.deepEqual(picture.notes.map((n) => n.id), ['img', 'w2']);
  // two boards made at once for one PDF: the oldest is the writing, the other stays listed so nothing is hidden for good
  const twins = api.listedNotes([pdf('p1', 100), board('late', 'pdf-p1.json', 50, 400), board('early', 'pdf-p1.json', 10, 300)], true);
  assert.deepEqual(twins.notes.map((n) => n.id), ['p1', 'late']);
  assert.equal(twins.companions.get('p1').id, 'early');
  assert.equal(twins.notes[0].updatedAt, 300, 'the PDF takes the time of the board that is its writing');

  // the copy that cannot write on PDFs lists everything as it always did
  const plain = api.listedNotes(notes, false);
  assert.deepEqual(plain.notes.map((n) => n.id), notes.map((n) => n.id));
  assert.equal(plain.companions.size, 0);
  // rubbish in, nothing out and no error
  for (const bad of [null, undefined, 'x', 5, {}]) assert.equal(api.listedNotes(bad, true).notes.length, 0, String(bad));
  assert.deepEqual(api.listedNotes([null, undefined, 5, pdf('p1', 1)], true).notes.map((n) => n.id), ['p1'], 'entries that are not notes are dropped');
});

await test('dark ink is shown light on the black page and light ink dark on a white one, so neither can vanish', () => {
  const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return (r * 299 + g * 587 + b * 114) / 1000; };
  for (const hex of ['#111111', '#000000', '#1d4ed8', '#c62828', '#15803d', '#1e3a8a', '#4c1d95']) assert.ok(light(api.screenInk(hex)) > 110, `${hex} becomes ${api.screenInk(hex)} on black`);
  assert.ok(light(api.screenInk('#111111')) > 230, 'the old black pen is shown nearly white');
  for (const [, hex] of plain(api.DRAW_COLOURS)) assert.ok(light(api.printInk(hex)) < 135, `${hex} becomes ${api.printInk(hex)} on white`);
  assert.ok(light(api.printInk('#f5f5f7')) < 30, 'the white pen is saved nearly black');
  assert.equal(api.screenInk('nonsense'), 'nonsense');
});

await test('the colour grid: 24 different colours, each a #rrggbb, all readable on the black page, the first five the ones on the toolbar and the keys 1 to 5', () => {
  const grid = plain(api.DRAW_COLOURS);
  assert.equal(grid.length, 24, 'three rows of eight');
  assert.equal(new Set(grid.map(([, hex]) => hex)).size, 24, 'no colour twice');
  assert.equal(new Set(grid.map(([name]) => name)).size, 24, 'every colour has its own name (it is the button label)');
  for (const [name, hex] of grid) {
    assert.ok(name && /^[A-Z][A-Za-z ]+$/.test(name), `${name} is a plain name`);
    assert.match(hex, /^#[0-9a-f]{6}$/, `${name} is written #rrggbb in lower case`);
  }
  same(grid.slice(0, 5), [['White', '#f5f5f7'], ['Blue', '#5fb0ff'], ['Red', '#ff5c7a'], ['Green', '#4ade80'], ['Yellow', '#ffd84d']]);
  for (const [name, hex] of grid) assert.equal(api.screenInk(hex), hex, `${name} is shown as it is on black`);
  for (const [, hex] of grid) assert.equal(api.makeStroke({ colour: hex, points: [pt(0.1, 0.1)] }).c, hex, `a stroke keeps ${hex} as it is`);
});

await test('a hex code typed by hand: with or without #, any case, three digits widen to six; anything else is refused', () => {
  const ok = [['#1d4ed8', '#1d4ed8'], ['1d4ed8', '#1d4ed8'], ['#1D4ED8', '#1d4ed8'], ['  #1d4ed8  ', '#1d4ed8'], ['\t1D4Ed8\n', '#1d4ed8'], ['#abc', '#aabbcc'], ['F00', '#ff0000'], ['#000', '#000000'], ['fff', '#ffffff']];
  for (const [typed, want] of ok) assert.equal(api.normaliseHex(typed), want, JSON.stringify(typed));
  const bad = ['', ' ', '#', '##1d4ed8', '#12', '#1234', '#12345', '#1234567', '#12345678', '#ggg', '#1d4ed8;', 'red', 'rgb(1,2,3)', 'url(javascript:1)', '#1d4 ed8', '0x1d4ed8', '#１２３', null, undefined, 5, {}, [], true];
  for (const typed of bad) assert.equal(api.normaliseHex(typed), '', String(typed));
  assert.equal(api.normaliseHex('#1d4ed8'), api.makeStroke({ colour: api.normaliseHex('1D4ED8'), points: [pt(0, 0)] }).c, 'what it returns is always accepted as a stroke colour');
});

await test('a shape as a path: a line, an arrow with a head, a rectangle, an oval and a triangle, the same outlines the whiteboard draws', () => {
  const a = pt(0.2, 0.3);
  const b = pt(0.6, 0.5);
  same(api.shapePolyline('line', a, b, 0.004), [a, b]);
  // arrow: the line, then a head of two short strokes back from the tip, each turned half a radian off the line
  const arrow = plain(api.shapePolyline('arrow', a, b, 0.004));
  assert.equal(arrow.length, 5);
  same([arrow[0], arrow[1], arrow[3]], [a, b, b]);
  const head = Math.max(0.004 * 4, 0.02);
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  for (const [i, turn] of [[2, Math.PI - 0.5], [4, Math.PI + 0.5]]) {
    near(arrow[i].x, b.x + Math.cos(ang + turn) * head, 'head x', 1e-12);
    near(arrow[i].y, b.y + Math.sin(ang + turn) * head, 'head y', 1e-12);
  }
  near(Math.hypot(arrow[2].x - b.x, arrow[2].y - b.y), head, 'the head is as long as the whiteboard draws it', 1e-12);
  const fat = plain(api.shapePolyline('arrow', a, b, 0.02));
  near(Math.hypot(fat[2].x - b.x, fat[2].y - b.y), 0.08, 'a thick pen has a bigger head', 1e-12);
  // rectangle: closed, and the same whichever corner it was dragged from
  const rect = [pt(0.2, 0.3), pt(0.6, 0.3), pt(0.6, 0.5), pt(0.2, 0.5), pt(0.2, 0.3)];
  same(api.shapePolyline('rect', a, b), rect);
  same(api.shapePolyline('rect', b, a), rect);
  same(api.shapePolyline('rect', pt(0.2, 0.5), pt(0.6, 0.3)), rect);
  // triangle: the point at the top in the middle, then the lower right and lower left corners, and back
  same(api.shapePolyline('triangle', a, b), [pt(0.4, 0.3), pt(0.6, 0.5), pt(0.2, 0.5), pt(0.4, 0.3)]);
  same(api.shapePolyline('triangle', b, a), [pt(0.4, 0.3), pt(0.6, 0.5), pt(0.2, 0.5), pt(0.4, 0.3)]);
  // oval: closed, smooth enough that no corner shows, and every point on the ellipse that fits the box
  const oval = plain(api.shapePolyline('oval', a, b));
  assert.ok(oval.length >= 48, 'enough points that it looks round');
  same(oval[0], oval[oval.length - 1], 'it ends where it started');
  for (const p of oval) near(((p.x - 0.4) / 0.2) ** 2 + ((p.y - 0.4) / 0.1) ** 2, 1, 'on the ellipse', 1e-9);
  near(Math.min(...oval.map((p) => p.x)), 0.2, 'reaches the left of the box', 1e-9);
  near(Math.max(...oval.map((p) => p.y)), 0.5, 'reaches the bottom of the box', 1e-9);
  // a tap is not a shape, and rubbish in gives nothing out
  for (const shape of ['line', 'arrow', 'rect', 'oval', 'triangle']) {
    assert.equal(api.shapePolyline(shape, a, pt(0.2005, 0.3005)), null, `${shape}: a tap`);
    assert.equal(api.shapePolyline(shape, a, pt(NaN, 1)), null, `${shape}: not a number`);
    assert.equal(api.shapePolyline(shape, null, b), null, `${shape}: no start`);
  }
  assert.equal(api.shapePolyline('star', a, b), null);
  assert.equal(api.shapePolyline(undefined, a, b), null);
});

done();
