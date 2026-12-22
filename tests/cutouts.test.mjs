// Checks the table that says where each question sits inside the picture strips in q/, without a browser.
// Run with:  node tests/cutouts.test.mjs
// It reads QUESTION_PICTURES and DATA straight out of index.html and the strip files out of q/, so it checks what the page really uses.
// It cannot see the pictures themselves; for that run  python3 tests/cutouts_ink.py  (see the top of that file).
import fs from 'node:fs';
import path from 'node:path';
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
const PICTURES = take('const QUESTION_PICTURES = ');
const PICTURE_WIDTH = 1000;
const MAX_HEIGHT = 6000; // pictureSpot() in index.html refuses anything taller
const MIN_HEIGHT = 12;

// Width and height of a WebP file from its header (lossy, lossless or extended).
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

const sizes = new Map(); // strip file -> {w, h}
for (const f of fs.readdirSync(path.join(root, 'q'))) {
  if (f.endsWith('.webp')) sizes.set(f, webpSize(fs.readFileSync(path.join(root, 'q', f))));
}

test('every paper in the data has a picture entry, with exactly its questions in the same order', () => {
  const ids = new Set(DATA.papers.map((p) => p.id));
  for (const id of Object.keys(PICTURES)) assert.ok(ids.has(id), `${id} has pictures but is not a paper`);
  for (const p of DATA.papers) {
    const entry = PICTURES[p.id];
    assert.ok(entry, `${p.id} has no picture entry`);
    assert.deepEqual(Object.keys(entry.q), p.questions.map((q) => q.n), `${p.id}: question list differs`);
  }
});

test('every strip an entry points at exists, is 1000 px wide, and no strip is left unused', () => {
  const used = new Set();
  for (const [id, entry] of Object.entries(PICTURES)) {
    assert.ok(Number.isInteger(entry.parts) && entry.parts >= 1, `${id}: bad parts`);
    for (let part = 0; part < entry.parts; part++) {
      const name = stripName(id, entry.parts, part);
      used.add(name);
      assert.ok(sizes.has(name), `${name} is missing`);
      assert.equal(sizes.get(name).w, PICTURE_WIDTH, `${name} is ${sizes.get(name).w} px wide`);
    }
  }
  for (const name of sizes.keys()) assert.ok(used.has(name), `q/${name} is not used by any entry`);
});

test('every cut-out lies inside its strip, with a sensible height', () => {
  for (const [id, entry] of Object.entries(PICTURES)) {
    for (const [n, [part, y, h]] of Object.entries(entry.q)) {
      assert.ok(Number.isInteger(part) && part >= 0 && part < entry.parts, `${id} Q${n}: part ${part}`);
      assert.ok(Number.isInteger(y) && Number.isInteger(h), `${id} Q${n}: y and height must be whole numbers`);
      const strip = sizes.get(stripName(id, entry.parts, part));
      assert.ok(y >= 0 && h >= MIN_HEIGHT && h <= MAX_HEIGHT, `${id} Q${n}: y ${y}, height ${h}`);
      assert.ok(y + h <= strip.h, `${id} Q${n}: ends at ${y + h} but the strip is ${strip.h} px tall`);
    }
  }
});

test('cut-outs follow the paper order and never overlap, so no question shows part of another', () => {
  for (const [id, entry] of Object.entries(PICTURES)) {
    let prev = null;
    for (const [n, [part, y, h]] of Object.entries(entry.q)) {
      if (prev && prev.part === part) assert.ok(y >= prev.end, `${id}: Q${n} starts at ${y} but Q${prev.n} runs to ${prev.end}`);
      if (prev) assert.ok(part >= prev.part, `${id}: Q${n} is in an earlier strip than Q${prev.n}`);
      prev = { n, part, end: y + h };
    }
  }
});

console.log(`\n${passed} checks passed`);
