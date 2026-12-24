// Checks the Grade A Challenge without a browser: the text in tools/hard/, the table HARD_QUESTIONS in index.html and the pictures in hard/
// all agree, and every topic of the site has its questions.
// Run with:  node tests/hard.test.mjs     (python3 tools/hard/check.py works the answers out again)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OUT, problems, readHardData, readTopics } from '../tools/build-hard.mjs';
import { readTopics as readStyleTopics } from '../tools/build-style.mjs';
import { FIGURES } from '../tools/hard/figures.mjs';
import { INDEX, readSiteData } from '../tools/site-data.mjs';

const topics = readTopics();
const data = readHardData();
const site = readSiteData(fs.readFileSync(INDEX, 'utf8'));
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };

function webpSize(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('latin1', 8, 12), 'WEBP');
  assert.equal(b.toString('latin1', 12, 16), 'VP8X');
  assert.ok(b.includes('VP8L'), `${file} is kept without loss`);
  return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
}

test('every topic of every subject has two questions, and there is no other topic', () => {
  const wanted = Object.values(site.topics).flat().map((t) => t.id).sort();
  assert.deepEqual(topics.map((t) => t.id).sort(), wanted);
  for (const t of topics) {
    assert.equal(t.questions.length, 2, t.id);
    assert.ok(site.topics[t.subject].some((x) => x.id === t.id), `${t.id} is in the file of its own subject`);
  }
});

test('no two questions have the same text or the same title, and none is in the other set', () => {
  const others = readStyleTopics().flatMap((t) => t.questions);
  const texts = new Set(others.map((q) => q.stem.join('\n')));
  const titles = new Set(others.map((q) => q.summary));
  for (const t of topics) for (const q of t.questions) {
    const text = q.stem.map((b) => b.text || '').join('\n');
    assert.ok(!texts.has(text), `${t.id}: ${text}`);
    assert.ok(!titles.has(q.summary), `${t.id}: ${q.summary}`);
    texts.add(text);
    titles.add(q.summary);
  }
});

test('every question is a long one, and every drawing is used', () => {
  for (const t of topics) for (const q of t.questions) assert.ok(q.marks >= 7 && q.marks <= 14, `${t.id}, ${q.summary}: ${q.marks} marks`);
  const used = new Set(topics.flatMap((t) => t.questions).flatMap((q) => [...q.stem.map((b) => b.fig).filter(Boolean), ...q.figs]));
  assert.deepEqual(Object.keys(FIGURES).filter((f) => !used.has(f)), []);
});

test('the pictures were drawn from the text as it is now', () => assert.deepEqual(problems(), []));

test('the titles and marks on the page are those of the text, and each cut-out lies inside its picture, one after another', () => {
  for (const t of topics) {
    const rows = data[t.id].q;
    assert.deepEqual(rows.map(([s, m]) => [s, m]), t.questions.map((q) => [q.summary, q.marks]), t.id);
    for (const [at, file, limit] of [[2, `${t.id}.webp`, 6000], [4, `${t.id}-answers.webp`, 9000]]) {
      const [w, h] = webpSize(path.join(OUT, file));
      assert.equal(w, 1000, file);
      let y = 0;
      for (const r of rows) { assert.equal(r[at], y, file); assert.ok(r[at + 1] >= 40 && r[at + 1] <= limit, file); y += r[at + 1]; }
      assert.equal(y, h, file);
    }
  }
});

test('hard/ holds nothing else', () => {
  assert.deepEqual(fs.readdirSync(OUT).sort(), topics.flatMap((t) => [`${t.id}.webp`, `${t.id}-answers.webp`]).sort());
});

console.log(`\n${passed} checks passed`);
