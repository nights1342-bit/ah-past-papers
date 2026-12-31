// Checks DATA in index.html as a whole: its layout, that ids are unique, that every topic, cover and link in it makes sense, and which second
// copies the reader offers. Run with:  node tests/data.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { root, html, counter } from './_sections.mjs';
import { readSiteData, formatSiteData, withSiteData } from '../tools/site-data.mjs';

const { test, done } = counter();
const data = readSiteData(html);
const copyCode = /^const COPY_LABELS = [\s\S]*?^function otherCopy[\s\S]*?^}/m.exec(html);
assert.ok(copyCode, 'otherCopy not found');
const otherCopy = vm.runInNewContext(`${copyCode[0]}\notherCopy;`);

await test('DATA is written with one line for each paper (run node tools/site-data.mjs if this fails)', () => {
  assert.equal(withSiteData(html, data), html);
  const lines = formatSiteData(data).split('\n');
  for (const p of data.papers) assert.ok(lines.some((l) => l.startsWith(`{"id":"${p.id}"`)), `${p.id} has a line of its own`);
});

await test('the reader of DATA takes the old one-line form too, and text that looks like the end of the block does not cut it short', () => {
  const odd = { topics: {}, papers: [{ id: 'a', notes: 'f(x) = {1};\n};\n$& $1' }], reports: {} };
  assert.deepEqual(readSiteData(`x\nconst DATA = ${JSON.stringify(odd)};\ny`), odd);
  const page = withSiteData('x\nconst DATA = {"papers":[]};\ny\n};\n', odd);
  assert.deepEqual(readSiteData(page), odd);
  assert.ok(page.startsWith('x\nconst DATA = ') && page.endsWith('\n};\ny\n};\n'));
});

await test('paper ids and the question names inside a paper are unique, and every topic exists in that subject', () => {
  assert.equal(new Set(data.papers.map((p) => p.id)).size, data.papers.length);
  for (const p of data.papers) {
    const topics = new Set(data.topics[p.subject].map((t) => t.id));
    const names = (p.questions || []).map((q) => q.n);
    assert.equal(new Set(names).size, names.length, `${p.id} repeats a question`);
    for (const q of p.questions || []) for (const id of q.topicIds) assert.ok(topics.has(id), `${p.id} ${q.n}: no topic ${id}`);
  }
});

await test('every cover named in DATA is in covers/, and every file in covers/ is used', () => {
  const used = data.papers.filter((p) => p.coverPath).map((p) => p.coverPath).sort();
  assert.deepEqual(fs.readdirSync(path.join(root, 'covers')).filter((f) => f !== 'extra').map((f) => `covers/${f}`).sort(), used);
});

await test('every link is a secure address', () => {
  for (const p of data.papers) {
    for (const u of [p.paperUrl, p.markingUrl, p.solutionsUrl, ...(p.extraLinks || []).map((x) => x.url)].filter(Boolean)) assert.equal(new URL(u).protocol, 'https:', `${p.id}: ${u}`);
  }
});

await test('a second copy is the same file on another address, never one with the solutions in it', () => {
  const link = (label, url) => ({ label, url });
  const paper = { paperUrl: 'https://a/p', markingUrl: 'https://a/m', extraLinks: [link('Paper with worked solutions', 'https://b/s'), link('Marking copy', 'https://b/m'), link('Papers 1 and 2 copy', 'https://b/p')] };
  assert.equal(otherCopy(paper, 'paper'), 'https://b/p');
  assert.equal(otherCopy(paper, 'marking'), 'https://b/m');
  assert.equal(otherCopy({ ...paper, markingUrl: null }, 'marking'), '', 'nothing to stand in for');
  assert.equal(otherCopy({ paperUrl: 'https://a/p', extraLinks: [link('Paper copy', 'https://a/p')] }, 'paper'), '', 'the same address is not a second copy');
  assert.equal(otherCopy({ paperUrl: 'https://a/p' }, 'paper'), '');
  const without = data.papers.filter((p) => /glowscotland/.test(p.paperUrl) && !otherCopy(p, 'paper')).map((p) => p.id).sort();
  assert.deepEqual(without, [], 'the Glow site is down at times, so every paper kept there has a second copy');
});

done();
