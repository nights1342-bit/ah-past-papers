// Checks what the sketch pad remembers about a sheet's drawing, without a browser: adding a stroke (a pen line, a rubbed-out line, a straight
// line or shape), taking the last one back and putting it back (Undo and Redo), clearing, and what is in view. The pad itself, with its
// tools, is covered by tests/browser/draw-ui.mjs. Run with:  node tests/sketchhistory.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['sketchHistory'], ['createHistory', 'addStroke', 'undo', 'redo', 'canUndo', 'canRedo', 'clear', 'usedHeight', 'strokesInView']);
const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const pt = (x, y) => ({ x, y });
const stroke = (y, extra = {}) => ({ colour: '#111111', width: 0.004, points: [pt(0.1, y), pt(0.2, y + 0.05)], ...extra });
const ys = (h) => plain(h.strokes.map((s) => s.points[0].y));

await test('a stroke is kept with the lowest and highest point it reaches, inside the sheet; a stroke with no usable point is not kept', () => {
  const h = api.createHistory();
  api.addStroke(h, { colour: '#1d4ed8', width: 0.005, points: [pt(-1, 0.2), pt(2, 0.7), pt(NaN, 3), pt(0.5, Infinity)] });
  assert.equal(h.strokes.length, 1);
  assert.deepEqual(plain(h.strokes[0].points), [pt(0, 0.2), pt(1, 0.7)], 'clamped to the sheet, stray points dropped');
  assert.equal(h.strokes[0].minY, 0.2);
  assert.equal(h.strokes[0].maxY, 0.7);
  assert.equal(h.strokes[0].erase, false);
  api.addStroke(h, { colour: '#111111', width: 0.004, points: [] });
  api.addStroke(h, { colour: '#111111', width: 0.004, points: [pt(NaN, NaN)] });
  assert.equal(h.strokes.length, 1);
  api.addStroke(h, { colour: '#111111', width: 0.03, erase: true, points: [pt(0.5, 900)] });
  assert.equal(h.strokes[1].erase, true);
  assert.equal(h.strokes[1].maxY, 400, 'the sheet is 400 widths long at most');
});

await test('a straight stroke (a ruler line or a shape) is marked straight so its corners are not rounded off; an ordinary stroke is not', () => {
  const h = api.createHistory();
  api.addStroke(h, stroke(0.1, { straight: true }));
  api.addStroke(h, stroke(0.2));
  api.addStroke(h, stroke(0.3, { straight: 'yes' }));
  assert.equal(h.strokes[0].straight, true);
  assert.equal(h.strokes[1].straight, false);
  assert.equal(h.strokes[2].straight, true, 'anything true-ish counts, it is only ever set by the pad');
});

await test('undo takes the last stroke back and redo puts it back, in the order they were drawn', () => {
  const h = api.createHistory();
  assert.equal(api.undo(h), false, 'nothing to undo on an empty sheet');
  assert.equal(api.redo(h), false, 'nothing to redo yet');
  assert.equal(api.canRedo(h), false);
  for (const y of [0.1, 0.2, 0.3]) api.addStroke(h, stroke(y));
  assert.equal(api.undo(h), true);
  assert.equal(api.undo(h), true);
  assert.deepEqual(ys(h), [0.1]);
  assert.equal(api.canRedo(h), true);
  assert.equal(api.redo(h), true);
  assert.deepEqual(ys(h), [0.1, 0.2], 'the stroke taken back last comes back first');
  assert.equal(api.redo(h), true);
  assert.deepEqual(ys(h), [0.1, 0.2, 0.3]);
  assert.equal(api.redo(h), false, 'nothing left to put back');
  assert.equal(api.canRedo(h), false);
});

await test('redo gives back the very same stroke, so a marking that is waiting is not thought to be out of date', () => {
  const h = api.createHistory();
  api.addStroke(h, stroke(0.1));
  api.addStroke(h, stroke(0.2));
  const last = h.strokes[1];
  api.undo(h);
  api.redo(h);
  assert.equal(h.strokes[1], last);
});

await test('drawing something new after an undo ends the redo: the strokes that were taken back are gone for good', () => {
  const h = api.createHistory();
  for (const y of [0.1, 0.2, 0.3]) api.addStroke(h, stroke(y));
  api.undo(h);
  api.undo(h);
  api.addStroke(h, stroke(0.9));
  assert.equal(api.canRedo(h), false);
  assert.equal(api.redo(h), false);
  assert.deepEqual(ys(h), [0.1, 0.9]);
  // a stroke that was refused (no usable points) does not end the redo
  api.undo(h);
  api.addStroke(h, { colour: '#111111', width: 0.004, points: [] });
  assert.equal(api.canRedo(h), true);
});

await test('Undo straight after Clear brings the whole sheet back, and drawing something new after Clear ends that', () => {
  const h = api.createHistory();
  const s = (y) => ({ colour: '#ffffff', width: 0.01, points: [{ x: 0.1, y }] });
  api.addStroke(h, s(0.1));
  api.addStroke(h, s(0.2));
  api.clear(h);
  assert.equal(api.canUndo(h), true);
  assert.equal(api.undo(h), true);
  assert.equal(h.strokes.length, 2);
  api.clear(h);
  api.addStroke(h, s(0.3));
  assert.equal(api.undo(h), true);
  assert.equal(h.strokes.length, 0);
  assert.equal(api.canUndo(h), false);
  assert.equal(api.undo(h), false);
});

await test('clearing the sheet empties it and its redo too; the sheet can be drawn on again afterwards', () => {
  const h = api.createHistory();
  for (const y of [0.1, 0.2]) api.addStroke(h, stroke(y));
  api.undo(h);
  api.clear(h);
  assert.equal(h.strokes.length, 0);
  assert.equal(api.canRedo(h), false);
  assert.equal(api.usedHeight(h), 0);
  api.addStroke(h, stroke(0.4));
  assert.deepEqual(ys(h), [0.4]);
});

await test('only the strokes that reach the part of the sheet in view are drawn, wide lines counted with their width, and a taken-back stroke is not among them', () => {
  const h = api.createHistory();
  api.addStroke(h, stroke(0.1));
  api.addStroke(h, stroke(2.0));
  api.addStroke(h, stroke(5.0, { width: 0.4 }));
  assert.equal(api.strokesInView(h, 1.9, 2.2).length, 1);
  assert.equal(api.strokesInView(h, 4.9, 5.1).length, 1, 'a very wide stroke reaches 0.2 either side');
  assert.equal(api.strokesInView(h, 5.2, 5.4).length, 1);
  assert.equal(api.strokesInView(h, 5.3, 5.5).length, 0);
  api.undo(h);
  assert.equal(api.strokesInView(h, 4.9, 5.1).length, 0);
  assert.ok(Math.abs(api.usedHeight(h) - 2.05) < 1e-9);
});

done();
