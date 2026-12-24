// Checks the marking-instruction pictures without a browser: the table that says where each question's rows sit inside the strips in m/,
// the strip files themselves, and the small functions the page uses to find and address them.
// Run with:  node tests/marking.test.mjs
// It reads MARKING_PICTURES and DATA straight out of index.html and the strips out of m/. It cannot see the pictures; for that run
//   python3 tests/marking_ink.py   (see the top of that file).
// Every paper has marking pictures for every one of its questions (see tools/marking/README.md). Where the SQA published no marking
// instructions the picture is a worked solution from another source, and WORKED_MARKING in index.html says which: those are checked here too.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { readSiteData } from '../tools/site-data.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const lines = html.split('\n');
const take = (prefix) => {
  const line = lines.find((l) => l.startsWith(prefix));
  assert.ok(line, `${prefix} not found`);
  return JSON.parse(line.slice(prefix.length).replace(/;\s*$/, ''));
};
const DATA = readSiteData(html);
const MARKING = take('const MARKING_PICTURES = ');
const WORKED = take('const WORKED_MARKING = ');
const PICTURE_WIDTH = 1000;
const MAX_HEIGHT = 9000; // markingSpot() in index.html refuses anything taller
const MIN_HEIGHT = 80;
const MAX_STRIP_HEIGHT = 12000; // keeps clear of the 16383 px limit of the WebP format

function webpSize(buf) {
  assert.equal(buf.toString('latin1', 0, 4), 'RIFF', 'not a RIFF file');
  assert.equal(buf.toString('latin1', 8, 12), 'WEBP', 'not a WebP file');
  const kind = buf.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') return { w: buf.readUIntLE(24, 3) + 1, h: buf.readUIntLE(27, 3) + 1 };
  throw new Error(`unknown WebP chunk ${kind}`);
}
const stripName = (id, parts, part) => (parts === 1 ? `${id}.webp` : `${id}-${part + 1}.webp`);

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };

const sizes = new Map();
for (const f of fs.readdirSync(path.join(root, 'm'))) {
  if (f.endsWith('.webp')) sizes.set(f, webpSize(fs.readFileSync(path.join(root, 'm', f))));
  else assert.fail(`m/${f} is not a .webp strip`);
}

test('a paper with marking pictures is a real paper and has one for every one of its questions, in order', () => {
  const papers = new Map(DATA.papers.map((p) => [p.id, p]));
  assert.ok(Object.keys(MARKING).length > 0, 'no paper has marking pictures');
  for (const [id, entry] of Object.entries(MARKING)) {
    assert.ok(papers.has(id), `${id} has marking pictures but is not a paper`);
    assert.deepEqual(Object.keys(entry.q), papers.get(id).questions.map((q) => q.n), `${id}: question list differs`);
  }
});

test('every paper on the site has marking pictures, so every question card has the Show marking instructions button', () => {
  const missing = DATA.papers.filter((p) => !MARKING[p.id]).map((p) => p.id);
  assert.deepEqual(missing, [], 'papers without marking pictures (run tools/marking/build_marking.py --inject)');
  assert.equal(DATA.papers.reduce((n, p) => n + p.questions.length, 0), Object.values(MARKING).reduce((n, e) => n + Object.keys(e.q).length, 0));
});

test('WORKED_MARKING names only real pictures: a paper (true) or some of its questions (a list), and says what was asked for', () => {
  const papers = new Map(DATA.papers.map((p) => [p.id, p]));
  for (const [id, w] of Object.entries(WORKED)) {
    assert.ok(MARKING[id], `${id} is in WORKED_MARKING but has no marking pictures`);
    if (w === true) continue;
    assert.ok(Array.isArray(w) && w.length > 0 && new Set(w).size === w.length, `${id}: expected true or a list of different question numbers`);
    const all = papers.get(id).questions.map((q) => q.n);
    for (const n of w) assert.ok(all.includes(n), `${id}: ${n} is not a question of the paper`);
    assert.ok(w.length < all.length, `${id}: every question is worked, so it should be true`);
  }
  // Mechanics 2002, 2007 and 2008 have no SQA marking instructions at all; 2011's file lacks Section B (only the questions the site lists)
  assert.deepEqual(Object.keys(WORKED).sort(), ['mechanics-2002', 'mechanics-2007', 'mechanics-2008', 'mechanics-2011']);
  for (const id of ['mechanics-2002', 'mechanics-2007', 'mechanics-2008']) assert.equal(WORKED[id], true, id);
  assert.deepEqual(WORKED['mechanics-2011'], ['B1', 'B3', 'B5', 'B6']);
});

test('every strip an entry points at exists, is 1000 px wide and within the height limit, and no strip is left unused', () => {
  const used = new Set();
  for (const [id, entry] of Object.entries(MARKING)) {
    assert.ok(Number.isInteger(entry.parts) && entry.parts >= 1 && entry.parts <= 20, `${id}: bad parts`);
    for (let part = 0; part < entry.parts; part++) {
      const name = stripName(id, entry.parts, part);
      used.add(name);
      assert.ok(sizes.has(name), `${name} is missing`);
      assert.equal(sizes.get(name).w, PICTURE_WIDTH, `${name} is ${sizes.get(name).w} px wide`);
      assert.ok(sizes.get(name).h <= MAX_STRIP_HEIGHT, `${name} is ${sizes.get(name).h} px tall`);
    }
  }
  for (const name of sizes.keys()) assert.ok(used.has(name), `m/${name} is not used by any entry`);
});

test('every cut-out lies inside its strip, with a sensible height', () => {
  for (const [id, entry] of Object.entries(MARKING)) {
    for (const [n, [part, y, h]] of Object.entries(entry.q)) {
      assert.ok(Number.isInteger(part) && part >= 0 && part < entry.parts, `${id} Q${n}: part ${part}`);
      assert.ok(Number.isInteger(y) && Number.isInteger(h), `${id} Q${n}: y and height must be whole numbers`);
      const strip = sizes.get(stripName(id, entry.parts, part));
      assert.ok(y >= 0 && h >= MIN_HEIGHT && h <= MAX_HEIGHT, `${id} Q${n}: y ${y}, height ${h}`);
      assert.ok(y + h <= strip.h, `${id} Q${n}: ends at ${y + h} but the strip is ${strip.h} px tall`);
    }
  }
});

test('cut-outs follow the paper order, never overlap, and leave no unused rows in a strip', () => {
  for (const [id, entry] of Object.entries(MARKING)) {
    let prev = null;
    const lastEnd = new Map();
    for (const [n, [part, y, h]] of Object.entries(entry.q)) {
      if (prev && prev.part === part) assert.ok(y >= prev.end, `${id}: Q${n} starts at ${y} but Q${prev.n} runs to ${prev.end}`);
      if (prev) assert.ok(part >= prev.part, `${id}: Q${n} is in an earlier strip than Q${prev.n}`);
      prev = { n, part, end: y + h };
      lastEnd.set(part, y + h);
    }
    for (const [part, end] of lastEnd) assert.equal(end, sizes.get(stripName(id, entry.parts, part)).h, `${id}: strip ${part + 1} has rows after its last question`);
  }
});

// The two functions the page uses, run as written in index.html.
const grab = (from, to) => {
  const a = html.indexOf(from);
  const b = html.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `${from} not found`);
  return html.slice(a, b);
};
const ctx = vm.createContext({});
vm.runInContext([
  ...['const STYLE_ID = ', 'const HARD_ID = ', 'const isOwnPaper = '].map((start) => lines.find((l) => l.startsWith(start))),
  lines.find((l) => l.startsWith('const MARKING_PICTURES = ')),
  lines.find((l) => l.startsWith('const WORKED_MARKING = ')),
  lines.find((l) => l.startsWith('const MARKING_NOTES = ')),
  grab('const stripFile = ', '\n\n'),
  grab('const MARKING_MAX_HEIGHT', 'function fetchStrip'),
  'globalThis.api = { markingSpot, markingAddress, isWorkedSolution, markingCorrection, MARKING_MAX_HEIGHT };',
].join('\n'), ctx);
const api = ctx.api;

test('markingSpot gives the table entry for a covered question, and nothing for anything else', () => {
  const [id, entry] = Object.entries(MARKING)[0];
  const n = Object.keys(entry.q)[0];
  assert.deepEqual(Array.from(api.markingSpot(id, n)), entry.q[n]);
  assert.equal(api.markingSpot(id, '999'), null, 'a question that is not in the table');
  assert.equal(api.markingSpot('maths-1900', '1'), null, 'a paper that is not in the table');
  assert.equal(api.markingSpot('__proto__', 'constructor'), null, 'names that exist on every object');
  assert.equal(api.markingSpot('toString', '1'), null);
  assert.equal(api.MARKING_MAX_HEIGHT, MAX_HEIGHT);
});

test('isWorkedSolution is true for a worked paper, for the listed questions of a mixed one, and for nothing else', () => {
  assert.equal(api.isWorkedSolution('mechanics-2007', 'A5'), true);
  assert.equal(api.isWorkedSolution('mechanics-2011', 'B3'), true);
  assert.equal(api.isWorkedSolution('mechanics-2011', 'A3'), false, 'a Section A question of 2011 has the official marking instructions');
  assert.equal(api.isWorkedSolution('mechanics-2004', 'D2'), false, 'Section D of 2004 is from the SQA');
  assert.equal(api.isWorkedSolution('maths-2026-p1', '1'), false);
  assert.equal(api.isWorkedSolution('__proto__', 'constructor'), false);
  assert.equal(api.isWorkedSolution('toString', '1'), false);
});

test('MARKING_NOTES names only questions that have a marking picture, and both places that show the picture show the note', () => {
  const notes = take('const MARKING_NOTES = ');
  for (const [id, questions] of Object.entries(notes)) {
    for (const [n, text] of Object.entries(questions)) {
      assert.ok(MARKING[id]?.q[n], `${id} ${n} has a note but no marking picture`);
      assert.ok(typeof text === 'string' && text.length > 20 && text.length < 260, `${id} ${n}: the note is empty or too long`);
      assert.equal(api.markingCorrection(id, n), text);
    }
  }
  assert.equal(api.markingCorrection('maths-2026-p1', '1'), '');
  assert.equal(api.markingCorrection('__proto__', 'constructor'), '');
  assert.equal(html.split('markingCorrection(p.id, q.n)').length - 1, 2);
});

test('markingAddress is the strip file in m/ for the part, the same name the files on disk have', () => {
  for (const [id, entry] of Object.entries(MARKING)) {
    for (let part = 0; part < entry.parts; part++) assert.equal(api.markingAddress(id, part), `m/${stripName(id, entry.parts, part)}`);
  }
});

test('the cards that show a question picture also offer the marking instructions, and nothing fetches until the button is pressed', () => {
  assert.ok(/lazyQuestionPicture\(p, q\),\n\s+markingBlock\(p, q\)/.test(html), 'topic cards');
  assert.ok(/questionPictureBlock\(p, q\),\n\s+markingBlock\(p, q\)/.test(html), 'question of the day');
  const block = grab('function markingBlock(p, q) {', '// The picture Claude is sent');
  assert.ok(/if \(!spot\) return null;/.test(block), 'a question without marking pictures gets no button');
  assert.ok(block.indexOf('fetchStrip(') > block.indexOf("addEventListener('click'") || block.indexOf('async function draw') < block.indexOf("addEventListener('click'"),
    'the fetch lives in draw(), which only the button (or retry) reaches');
});

console.log(`\n${passed} checks passed`);
