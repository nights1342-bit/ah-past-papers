// Checks the sketch pad's keyboard shortcut logic (how a key press is written down, what may be a shortcut, saving and loading choices)
// without a browser.   Run with:  node tests/sketchkeys.test.mjs
// It reads the sketchKeys.js section straight out of index.html, so it tests the code the page really runs.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const lines = fs.readFileSync(path.join(root, 'index.html'), 'utf8').split('\n');

function section(name) {
  const start = lines.findIndex((l) => l.startsWith(`// ---- site/src/${name}.js`));
  assert.ok(start >= 0, `section ${name} not found`);
  let end = lines.findIndex((l, i) => i > start && l.startsWith('// ---- site/src/'));
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join('\n');
}

const ctx = vm.createContext({ console });
vm.runInContext(`${section('sketchKeys')}
globalThis.api = { SKETCH_KEYS_STORAGE, SKETCH_KEY_ACTIONS, SKETCH_ACTION_IDS, sketchComboFromEvent, sketchParseCombo, sketchComboText, sketchComboProblem, sketchAriaShortcut, sketchDefaultKeys, sketchKeysFromStored, sketchKeysForStore, sketchActionForCombo, sketchAssignKey };`, ctx);
const api = ctx.api;
const plain = (v) => JSON.parse(JSON.stringify(v)); // objects made inside the vm have another Object prototype
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };
const press = (key, extra = {}) => api.sketchComboFromEvent({ key, code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra });

// ---------- the starting set ----------
test('every action has a unique id, and the starting shortcuts are all usable and all different', () => {
  const ids = api.SKETCH_KEY_ACTIONS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  const keys = Object.values(api.sketchDefaultKeys()).filter(Boolean);
  assert.equal(new Set(keys).size, keys.length, 'two actions start with the same shortcut');
  for (const k of keys) assert.equal(api.sketchComboProblem(k), '', `${k} is not allowed as a shortcut`);
  for (const a of api.SKETCH_KEY_ACTIONS) assert.ok(a.label && a.group, `${a.id} needs a label and a group`);
});

test('the starting shortcuts are what the pad advertises: P I E L R H for the tools, 1-5 for the first five colours, [ ] for size, Ctrl+Z and Ctrl+Y, S, F', () => {
  const d = plain(api.sketchDefaultKeys());
  assert.deepEqual(d, {
    pen: 'P', highlighter: 'I', eraser: 'E', shape: 'L', ruler: 'R', hand: 'H', colour0: '1', colour1: '2', colour2: '3', colour3: '4', colour4: '5',
    thinner: '[', thicker: ']', undo: 'Ctrl+Z', redo: 'Ctrl+Y', clear: '', save: '', solution: 'S', fullscreen: 'F', fingers: '',
  });
});

test('the colour shortcuts say which square of the colour grid they pick, and the tools and sheet actions are grouped as the toolbar is', () => {
  const by = Object.fromEntries(api.SKETCH_KEY_ACTIONS.map((a) => [a.id, a]));
  assert.deepEqual(['colour0', 'colour1', 'colour2', 'colour3', 'colour4'].map((id) => by[id].label), ['Colour 1 (White)', 'Colour 2 (Blue)', 'Colour 3 (Red)', 'Colour 4 (Green)', 'Colour 5 (Yellow)']);
  assert.equal(by.colour0.group, 'Colour');
  assert.deepEqual(['pen', 'eraser', 'shape', 'ruler', 'hand'].map((id) => by[id].group), Array(5).fill('Tools'));
  assert.equal(by.shape.label, 'Shapes');
  assert.equal(by.ruler.label, 'Ruler (show or hide it)');
  assert.equal(by.redo.group, 'Sheet');
  // the settings window starts a new heading whenever the group changes, so each group must be in one piece
  const seen = [];
  for (const a of api.SKETCH_KEY_ACTIONS) if (seen[seen.length - 1] !== a.group) seen.push(a.group);
  assert.equal(new Set(seen).size, seen.length, `a group is split in two: ${seen.join(', ')}`);
});

// ---------- writing a key press down ----------
test('a letter is a capital whatever Caps Lock and Shift do, and a digit is itself', () => {
  assert.equal(press('p', { code: 'KeyP' }), 'P');
  assert.equal(press('P', { code: 'KeyP', shiftKey: true }), 'Shift+P');
  assert.equal(press('1', { code: 'Digit1' }), '1');
  assert.equal(press('z', { code: 'KeyZ', ctrlKey: true }), 'Ctrl+Z');
  assert.equal(press('z', { code: 'KeyZ', metaKey: true }), 'Ctrl+Z', 'Cmd on a Mac counts as Ctrl');
  assert.equal(press('z', { code: 'KeyZ', ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+Z');
});

test('Shift with a digit or punctuation uses the key, not the character it types', () => {
  assert.equal(press('!', { code: 'Digit1', shiftKey: true }), 'Shift+1');
  assert.equal(press('{', { code: 'BracketLeft', shiftKey: true }), 'Shift+[');
  assert.equal(press('[', { code: 'BracketLeft' }), '[');
  assert.equal(press(']', { code: 'BracketRight' }), ']');
});

test('Alt uses the key, not the symbol a Mac types for it', () => {
  assert.equal(press('π', { code: 'KeyP', altKey: true }), 'Alt+P');
  assert.equal(press('¡', { code: 'Digit1', altKey: true }), 'Alt+1');
});

test('modifier keys alone, dead keys, AltGr typing and unknown keys are not shortcuts', () => {
  for (const k of ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'Dead', 'Unidentified', 'Process', '']) assert.equal(press(k), '', k);
  assert.equal(api.sketchComboFromEvent({ key: '@', code: 'Quote', ctrlKey: true, altKey: true, getModifierState: (m) => m === 'AltGraph' }), '');
  assert.equal(api.sketchComboFromEvent(null), '');
  assert.equal(press('+', { code: 'NumpadAdd' }), '', 'a + cannot be written as a key');
  assert.equal(press('+', { code: 'Equal', shiftKey: true }), 'Shift+=', 'a + typed with Shift is the = key');
  assert.equal(press('MediaPlayPause'), '');
});

test('named keys, function keys and the number pad are written the same way the settings window shows them', () => {
  assert.equal(press('Delete'), 'Delete');
  assert.equal(press('F2'), 'F2');
  assert.equal(press('F8', { shiftKey: true }), 'Shift+F8');
  assert.equal(press('3', { code: 'Numpad3' }), 'Num 3');
  assert.equal(press(' ', { code: 'Space' }), 'Space');
  assert.equal(press('ArrowUp'), 'ArrowUp');
});

// ---------- what may be a shortcut ----------
test('keys that move around the page, and keys the browser owns, are refused with a reason', () => {
  for (const c of ['Escape', 'Enter', 'Tab', 'Space', 'ArrowLeft', 'PageDown', 'Home', 'Ctrl+Enter', 'Shift+Tab', 'F1', 'F5', 'F11', 'F12', 'Alt+F4',
    'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+W', 'Ctrl+T', 'Ctrl+N', 'Ctrl+R', 'Ctrl+Q', 'Ctrl+L', 'Ctrl+Shift+N', 'Ctrl+Shift+T', 'Ctrl+Shift+I', 'Ctrl+Shift+Delete']) {
    assert.ok(api.sketchComboProblem(c), `${c} should be refused`);
  }
});

test('ordinary keys, Ctrl+Z and Alt or Shift combinations are allowed', () => {
  for (const c of ['P', 'Shift+P', 'Alt+P', 'Ctrl+Z', 'Ctrl+Shift+Z', 'Ctrl+Y', 'Ctrl+Alt+[', '[', ']', '1', 'Num 4', 'F2', 'Delete', 'Backspace', ';', '/', 'Ctrl+S', 'Ctrl+D']) {
    assert.equal(api.sketchComboProblem(c), '', `${c} should be allowed`);
  }
});

test('text that is not a shortcut is refused', () => {
  for (const c of ['', ' ', '+', 'Ctrl+', 'Ctrl+Ctrl+P', 'Ctrl+Alt+Shift+Meta+P', 'Hyper+P', 'PP', 'Num 12', 'F13', 'é!']) {
    assert.ok(api.sketchComboProblem(c), `"${c}" should be refused`);
  }
});

test('parsing is forgiving about case and order of spelling, and writing it back is canonical', () => {
  assert.equal(api.sketchComboText(api.sketchParseCombo('ctrl+z')), 'Ctrl+Z');
  assert.equal(api.sketchComboText(api.sketchParseCombo('Control + shift + p')), 'Ctrl+Shift+P');
  assert.equal(api.sketchComboText(api.sketchParseCombo('f2')), 'F2');
  assert.equal(api.sketchComboText(api.sketchParseCombo('pageup')), 'PageUp');
  assert.equal(api.sketchComboText(api.sketchParseCombo('num 5')), 'Num 5');
  assert.equal(api.sketchParseCombo('Ctrl+Z+Q'), null);
});

test('aria-keyshortcuts names the Ctrl key the way browsers expect', () => {
  assert.equal(api.sketchAriaShortcut('Ctrl+Z'), 'Control+Z');
  assert.equal(api.sketchAriaShortcut('Ctrl+Shift+P'), 'Control+Shift+P');
  assert.equal(api.sketchAriaShortcut('P'), 'P');
  assert.equal(api.sketchAriaShortcut(''), '');
});

// ---------- keeping a person's choices ----------
test('saved choices that are missing, broken or hand-edited cannot break the pad', () => {
  const base = plain(api.sketchDefaultKeys());
  for (const raw of [undefined, null, 5, 'x', [], {}, { nonsense: 'Q' }, { pen: 5 }, { pen: {} }, { pen: 'Escape' }, { pen: 'Ctrl+C' }, { pen: '++' }]) {
    assert.deepEqual(plain(api.sketchKeysFromStored(raw)), base, JSON.stringify(raw));
  }
});

test('good saved choices are applied, written the standard way, and "" keeps meaning no shortcut', () => {
  const k = plain(api.sketchKeysFromStored({ pen: 'q', eraser: '', undo: 'ctrl+shift+z', thicker: 'Num 5', unknownAction: 'W' }));
  assert.equal(k.pen, 'Q');
  assert.equal(k.eraser, '');
  assert.equal(k.undo, 'Ctrl+Shift+Z');
  assert.equal(k.thicker, 'Num 5');
  assert.equal(k.hand, 'H', 'untouched actions keep their starting shortcut');
  assert.ok(!('unknownAction' in k));
});

test('two actions saved with the same shortcut: the one listed first keeps it, the other gets none', () => {
  const k = plain(api.sketchKeysFromStored({ pen: 'Q', eraser: 'Q' }));
  assert.equal(k.pen, 'Q');
  assert.equal(k.eraser, '');
});

test('a shortcut a person chose beats the starting shortcut of an action they never touched, so a new action can never take a key from them', () => {
  const dup = plain(api.sketchKeysFromStored({ hand: 'P' })); // pen starts with P and is listed before hand, but only hand was chosen
  assert.equal(dup.hand, 'P');
  assert.equal(dup.pen, '');
  // saved by an older version of the page that had no Shapes or Ruler: those two start on L and R, but this person had given R to Full screen
  const old = plain(api.sketchKeysFromStored({ fullscreen: 'R', fingers: 'L', undo: 'Ctrl+Y' }));
  assert.equal(old.fullscreen, 'R');
  assert.equal(old.fingers, 'L');
  assert.equal(old.undo, 'Ctrl+Y');
  assert.equal(old.ruler, '', 'the new action goes without a shortcut rather than take theirs');
  assert.equal(old.shape, '');
  assert.equal(old.redo, '', 'Redo starts on Ctrl+Y, which this person gave to Undo');
  const plainOld = plain(api.sketchKeysFromStored({ pen: 'Q' }));
  assert.equal(plainOld.shape, 'L', 'a person who changed nothing about these gets the starting shortcuts of the new actions');
  assert.equal(plainOld.ruler, 'R');
  assert.equal(plainOld.redo, 'Ctrl+Y');
  // two choices that clash: still the one listed first
  const both = plain(api.sketchKeysFromStored({ fullscreen: 'R', ruler: 'R' }));
  assert.equal(both.ruler, 'R');
  assert.equal(both.fullscreen, '');
});

test('only changes are stored, and storing then loading gives the same set back', () => {
  const base = api.sketchDefaultKeys();
  assert.deepEqual(plain(api.sketchKeysForStore(base)), {});
  const changed = { ...base, pen: 'Q', eraser: '', fullscreen: 'Shift+F' };
  const store = plain(api.sketchKeysForStore(changed));
  assert.deepEqual(store, { pen: 'Q', eraser: '', fullscreen: 'Shift+F' });
  assert.deepEqual(plain(api.sketchKeysFromStored(JSON.parse(JSON.stringify(store)))), plain(changed));
});

test('looking up a shortcut finds its action, and nothing for an unused or empty one', () => {
  const k = api.sketchDefaultKeys();
  assert.equal(api.sketchActionForCombo(k, 'P'), 'pen');
  assert.equal(api.sketchActionForCombo(k, 'Ctrl+Z'), 'undo');
  assert.equal(api.sketchActionForCombo(k, 'Q'), '');
  assert.equal(api.sketchActionForCombo(k, ''), '');
});

// ---------- changing a shortcut ----------
test('giving an action a free shortcut changes only that action and leaves the old map alone', () => {
  const k = api.sketchDefaultKeys();
  const r = api.sketchAssignKey(k, 'pen', 'q');
  assert.equal(r.error, undefined);
  assert.equal(r.map.pen, 'Q');
  assert.equal(r.displaced, '');
  assert.equal(k.pen, 'P');
  assert.equal(r.map.eraser, 'E');
});

test('taking a shortcut another action had moves it and tells which action lost it', () => {
  const k = api.sketchDefaultKeys();
  const r = api.sketchAssignKey(k, 'eraser', 'P');
  assert.equal(r.map.eraser, 'P');
  assert.equal(r.map.pen, '');
  assert.equal(r.displaced, 'pen');
  assert.equal(api.sketchAssignKey(r.map, 'eraser', 'P').displaced, '', 'pressing the key an action already has is not a conflict');
});

test('removing a shortcut, and refused or unknown requests, never change the map', () => {
  const k = api.sketchDefaultKeys();
  assert.equal(api.sketchAssignKey(k, 'pen', '').map.pen, '');
  assert.ok(api.sketchAssignKey(k, 'pen', 'Escape').error);
  assert.ok(api.sketchAssignKey(k, 'pen', 'Ctrl+W').error);
  assert.ok(api.sketchAssignKey(k, 'pen', 'banana').error);
  assert.ok(api.sketchAssignKey(k, 'nothing', 'Q').error);
  assert.equal(k.pen, 'P');
});

console.log(`\n${passed} checks passed`);
