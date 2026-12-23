// Checks the Past Paper Style Questions without a browser: the text in tools/style/, the table STYLE_QUESTIONS in index.html and the
// pictures in style/ all agree, and every topic of the site has its questions.
// Run with:  node tests/style.test.mjs     (python3 tools/style/check.py works the answers out again)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OUT, problems, readStyleData, readTopics } from '../tools/build-style.mjs';
import { INDEX, readSiteData } from '../tools/site-data.mjs';

const topics = readTopics();
const data = readStyleData();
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

test('every topic of every subject has 10 to 15 questions, and there is no other topic', () => {
  const wanted = Object.values(site.topics).flat().map((t) => t.id).sort();
  assert.deepEqual(topics.map((t) => t.id).sort(), wanted);
  for (const t of topics) {
    assert.ok(t.questions.length >= 10 && t.questions.length <= 15, `${t.id} has ${t.questions.length}`);
    assert.ok(site.topics[t.subject].some((x) => x.id === t.id), `${t.id} is in the file of its own subject`);
  }
});

test('no two questions have the same text, and in one topic no two have the same title', () => {
  const seen = new Set();
  for (const t of topics) {
    assert.equal(new Set(t.questions.map((q) => q.summary)).size, t.questions.length, t.id);
    for (const q of t.questions) { const text = q.stem.join('\n'); assert.ok(!seen.has(text), `${t.id}: ${text}`); seen.add(text); }
  }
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

test('style/ holds nothing else', () => {
  assert.deepEqual(fs.readdirSync(OUT).sort(), topics.flatMap((t) => [`${t.id}.webp`, `${t.id}-answers.webp`]).sort());
});

console.log(`\n${passed} checks passed`);
