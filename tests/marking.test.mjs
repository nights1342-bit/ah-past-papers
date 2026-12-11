// Checks the marking-instruction pictures without a browser: the table that says where each question's rows sit inside the strips in m/,
// the strip files themselves, and the small functions the page uses to find and address them.
// Run with:  node tests/marking.test.mjs
// It reads MARKING_PICTURES and DATA straight out of index.html and the strips out of m/. It cannot see the pictures; for that run
//   python3 tests/marking_ink.py   (see the top of that file).
// Not every paper has marking pictures (see tools/marking/README.md): a paper that has them must have them for every question, except
// the two papers whose marking-instruction file holds only some of the questions (PARTIAL below).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const lines = html.split('\n');
const take = (prefix) => {
  const line = lines.find((l) => l.startsWith(prefix));
  assert.ok(line, `${prefix} not found`);
  return JSON.parse(line.slice(prefix.length).replace(/;\s*$/, ''));
};
const DATA = take('const DATA = ');
const MARKING = take('const MARKING_PICTURES = ');
// Papers whose marking instructions on file hold only Section A (Mechanics 2011) or only Section C (Mechanics 2004): the questions they do have.
const PARTIAL = {
  'mechanics-2011': Array.from({ length: 10 }, (_, i) => `A${i + 1}`),
  'mechanics-2004': Array.from({ length: 9 }, (_, i) => `C${i + 1}`),
};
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

test('a paper with marking pictures is a real paper and has one for every one of its questions (every one the file holds), in order', () => {
  const papers = new Map(DATA.papers.map((p) => [p.id, p]));
  assert.ok(Object.keys(MARKING).length > 0, 'no paper has marking pictures');
  for (const [id, entry] of Object.entries(MARKING)) {
    assert.ok(papers.has(id), `${id} has marking pictures but is not a paper`);
    const all = papers.get(id).questions.map((q) => q.n);
    const expected = PARTIAL[id] || all;
    assert.ok(expected.every((n) => all.includes(n)), `${id}: PARTIAL lists a question the paper does not have`);
    assert.deepEqual(Object.keys(entry.q), all.filter((n) => expected.includes(n)), `${id}: question list differs`);
  }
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
  lines.find((l) => l.startsWith('const MARKING_PICTURES = ')),
  grab('const stripFile = ', '\n\n'),
  grab('const MARKING_MAX_HEIGHT', 'function fetchStrip'),
  'globalThis.api = { markingSpot, markingAddress, MARKING_MAX_HEIGHT };',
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
