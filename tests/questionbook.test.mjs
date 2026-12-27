// Checks the PDF writer of the question book (site/src/questionBook.js) and the topics of the pages of Extra Questions. Run with: node tests/questionbook.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const section = (name) => { const a = html.indexOf(`// ---- site/src/${name}.js`); assert.ok(a > 0, name); return html.slice(a, html.indexOf('// ---- site/src/', a + 10)); };
const ctx = vm.createContext({ Blob, TextEncoder, Uint8Array });
vm.runInContext(`${section('worksheet')}\n${section('questionBook')}\nglobalThis.api = { createBookPdf, packGrey };`, ctx);
const { createBookPdf, packGrey } = ctx.api;
const measure = (text, size) => text.length * size * 0.5;
let failed = 0;
async function test(name, fn) { try { await fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); } }

const picture = (w, h) => ({ w, h, blank: null, filter: 'FlateDecode', data: new Uint8Array(zlib.deflateSync(new Uint8Array(((w + 1) >> 1) * h).fill(255))) });
const book = () => createBookPdf({ title: 'Question book', credit: 'For personal study.', measure, created: new Date(Date.UTC(2026, 11, 24)) });
const read = async (blob) => Buffer.from(await blob.arrayBuffer()).toString('latin1');

await test('packGrey keeps two pixels in a byte, white as 15 and black as 0, and starts each row on a new byte', () => {
  const px = (v) => [v, v, v, 255];
  assert.deepEqual([...packGrey(Uint8Array.from([0, 255, 255, 255, 0, 0].flatMap(px)), 3, 2)], [0x0f, 0xf0, 0xf0, 0x00]);
});

await test('every object is where the table at the end says it is', async () => {
  const pdf = book();
  pdf.section(0, 'Maths'); pdf.section(1, 'Past papers'); pdf.section(2, '2026 Paper 1');
  for (let i = 1; i <= 12; i++) { pdf.picture(picture(1000, 300), `Question ${i}`, '3 marks'); pdf.picture(picture(1000, 700), 'Answer'); }
  pdf.section(1, 'Extra Questions'); pdf.section(2, 'A (b) \\ sheet');
  pdf.scan(picture(1240, 1754), 'Page 1');
  const pages = pdf.pages;
  const text = await read(pdf.finish(['12 questions.']));
  const at = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)[1]);
  assert.equal(text.slice(at, at + 4), 'xref');
  const rows = [...text.slice(at).matchAll(/^(\d{10}) (\d{5}) ([nf]) $/gm)];
  assert.equal(rows.length, Number(/\/Size (\d+)/.exec(text.slice(at))[1]));
  rows.forEach((r, n) => { if (r[3] === 'n') assert.ok(text.startsWith(`${n} 0 obj\n`, Number(r[1])), `object ${n}`); });
  const defined = new Set(rows.map((r, n) => (r[3] === 'n' ? n : -1)));
  for (const [, n] of text.replace(/stream\n[\s\S]*?\nendstream/g, '').matchAll(/(\d+) 0 R/g)) assert.ok(defined.has(Number(n)), `${n} is used but not written`);
  assert.equal((text.match(/\/Type \/Page /g) || []).length, pages);
  assert.equal(Number(/\/Type \/Pages .*\/Count (\d+)/.exec(text)[1]), pages);
  assert.equal((text.match(/\/Subtype \/Image/g) || []).length, 25);
});

await test('bookmarks: each one points at a page, and the subjects are open', async () => {
  const pdf = book();
  pdf.section(0, 'Maths'); pdf.section(1, 'Past papers'); pdf.section(2, 'One'); pdf.picture(picture(1000, 100), 'Question 1'); pdf.section(2, 'Two'); pdf.picture(picture(1000, 100), 'Question 1');
  const text = await read(pdf.finish());
  const dests = [...text.matchAll(/\/Dest \[(\d+) 0 R \/Fit\]/g)].map((m) => m[1]);
  assert.equal(dests.length, 4);
  assert.equal(new Set(dests).size, 2, 'the subject, the source and the first paper share a page');
  for (const n of dests) assert.match(text, new RegExp(`\\n${n} 0 obj\\n<< /Type /Page `));
  assert.match(text, /\/Type \/Outlines .*\/Count 2 /);
});

await test('a picture taller than a page is carried over, and nothing of it is left out', async () => {
  const pdf = book();
  pdf.section(0, 'Maths');
  pdf.picture(picture(1000, 4000), 'Answer');
  const text = await read(pdf.finish());
  const heights = [...text.matchAll(/ ([\d.]+) re W n/g)].map((m) => Number(m[1]));
  assert.ok(heights.length >= 3);
  const width = Number(/ ([\d.]+) [\d.]+ re W n/.exec(text)[1]);
  assert.ok(Math.abs(heights.reduce((a, b) => a + b, 0) - 4 * width) < 0.1, 'the pieces add up to the picture');
  assert.match(text, /Answer \\\(continued\\\)|Answer \(continued\)/);
});

const literal = (name) => { const a = html.indexOf(`const ${name} = `); assert.ok(a > 0, name); return vm.runInNewContext(`(${html.slice(a + `const ${name} = `.length, html.indexOf(name === 'EXTRA_REPEATS' ? '\n]);' : '\n};', a) + (name === 'EXTRA_REPEATS' ? 3 : 2))})`); };
await test('every PDF of Extra Questions has its topics page by page, and they are topics of its subject', () => {
  const files = literal('EXTRA_QUESTIONS');
  const topics = literal('EXTRA_TOPICS');
  const repeats = literal('EXTRA_REPEATS');
  const data = html.split('\n').find((l) => l.includes('"topics":{"maths":['));
  const known = new Set([...data.matchAll(/"id":"([a-z-]+)","name":/g)].map((m) => m[1]));
  const seen = new Set();
  for (const [subject, letter] of [['maths', 'm'], ['physics', 'p'], ['mechanics', 'k']]) {
    for (const file of files[subject].flatMap((c) => c.files)) {
      const name = file.path.split('/').pop().replace('.pdf', '');
      assert.ok(!seen.has(name), `${name} is the name of two PDFs`);
      seen.add(name);
      if (repeats.has(name)) { assert.ok(topics[name.replace(/-ws$/, '-qa')] && !topics[name], `${name} repeats no PDF`); continue; }
      assert.ok(topics[name], `${name} has no topics: add it to EXTRA_TOPICS`);
      let last = 0;
      for (const part of topics[name].split('; ')) {
        const [range, ...ids] = part.split(' ');
        assert.match(range, /^\d+(-\d+)?$/, name);
        const [from, to = from] = range.split('-').map(Number);
        assert.ok(from > last && to >= from && to <= file.pages, `${name}: pages ${range} of ${file.pages}`);
        last = to;
        assert.ok(ids.length && new Set(ids).size === ids.length, `${name}: ${part}`);
        for (const id of ids) assert.ok(id.startsWith(`${letter}-`) && known.has(id), `${name}: ${id}`);
      }
    }
  }
  assert.deepEqual([...Object.keys(topics), ...repeats].filter((name) => !seen.has(name)), [], 'topics of a PDF that is gone');
});

// The parts of the question book that read those tables, run as they are in the page.
const between = (from, to) => { const a = html.indexOf(from); const b = html.indexOf(to, a); assert.ok(a > 0 && b > a, from); return html.slice(a, b); };
const tables = { EXTRA_ANSWERS: literal('EXTRA_ANSWERS'), EXTRA_WORKED: literal('EXTRA_WORKED'), EXTRA_CUTS: literal('EXTRA_CUTS'), EXTRA_TOPICS: literal('EXTRA_TOPICS') };
const allFiles = Object.values(literal('EXTRA_QUESTIONS')).flat().flatMap((c) => c.files);
const byName = new Map(allFiles.map((f) => [f.path.split('/').pop().replace('.pdf', ''), f]));
const lib = vm.createContext({ ...tables, EXTRA_ID: 'extra-', EXTRA_PAPERS: [...byName].map(([name, file]) => ({ id: `extra-${name}`, file })) });
vm.runInContext(`${between('const extraFileName', '// The PDF with the answers')}\n${between('function extraAnswerPages', 'const EXTRA_PAPERS =')}\n${between('function extraPageQuestions', '// The papers of one subject')}
globalThis.api = { extraAnswerPages, extraAnswerAt, extraCuts, extraPageQuestions, extraPageTopics };`, lib);
const { extraAnswerPages, extraAnswerAt, extraCuts, extraPageQuestions, extraPageTopics } = lib.api;
const boxes = (name) => extraPageQuestions(byName.get(name)).filter((q) => !q.answersOnly).map((q) => Number(q.n));

await test('a page of solutions has no box: the back of a PDF with its answers inside, and PDFs of worked solutions', () => {
  assert.deepEqual([...boxes('basic-differentiation-qa')], [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual([...boxes([...byName.keys()].find((x) => x.startsWith('question-bank-worked-solutions-q1-27')))], []);
  for (const [name, file] of byName) if (['ws', 'ms'].includes(file.kind)) assert.equal(boxes(name).length, 0, name); else assert.ok(boxes(name).length, `${name} has no questions left`);
});

await test('the pages of answers are after the questions they answer, and every page of questions of those PDFs leads to one or has its own', () => {
  for (const name of [...Object.keys(tables.EXTRA_ANSWERS), ...Object.keys(tables.EXTRA_WORKED)]) assert.ok(byName.has(name), `${name} is gone`);
  for (const [name, line] of Object.entries(tables.EXTRA_ANSWERS)) {
    assert.match(line, /^(\d+(-\d+)?( \d+(-\d+)?)*)?; \d+>\d+( \d+>\d+)*$/, name);
    const { pages, kind } = byName.get(name);
    const { only, starts } = extraAnswerPages(name);
    assert.equal(kind, 'qa', name);
    for (const n of only) assert.ok(n <= pages, `${name}: page ${n} of ${pages}`);
    for (const [from, to] of starts) assert.ok(!only.has(from) && to > from && to <= pages, `${name}: ${from}>${to}`);
  }
  const p = (name, answers = null) => ({ file: byName.get(name), answers });
  assert.equal(extraAnswerAt(p('basic-differentiation-qa'), 5).page, 19);
  const bank = Object.keys(tables.EXTRA_WORKED)[0];
  for (const n of boxes(bank).filter((x) => x > 1)) { const a = extraAnswerAt(p(bank), n); assert.ok(a && a.file.kind === 'ws' && a.page <= a.file.pages, `question bank page ${n}`); }
  assert.equal(extraAnswerAt(p([...byName.keys()].find((x) => x.startsWith('sigma-notation'))), 1), null, 'its answers are on the page');
});

await test('a page that mixes topics is cut to the topics chosen: the cuts are in order, and have the topics the page has', () => {
  for (const [name, pages] of Object.entries(tables.EXTRA_CUTS)) {
    const topics = extraPageTopics(byName.get(name));
    for (const [n, line] of Object.entries(pages)) {
      const where = `${name} page ${n}`;
      assert.ok(!extraPageQuestions(byName.get(name))[n - 1].answersOnly, `${where} is only answers`);
      let last = 0;
      const seen = new Set();
      for (const part of line.split('; ')) {
        const [at, ...ids] = part.split(' ');
        const [top, bottom] = at.split('-').map(Number);
        assert.ok(top >= last && bottom > top && bottom <= 1000 && ids.length, `${where}: ${part}`);
        last = bottom;
        ids.forEach((id) => seen.add(id));
      }
      assert.deepEqual([...seen].sort(), [...topics[n - 1]].sort(), where);
      for (const id of seen) { const cuts = extraCuts(name, Number(n), [id]); assert.ok(cuts === null || cuts.length, `${where}: ${id}`); }
      assert.equal(extraCuts(name, Number(n), [...seen]), null, `${where}: with all its topics it is whole`);
    }
  }
  const mock = [...byName.keys()].find((x) => x.startsWith('prelim-mock-2026-27-paper-1'));
  assert.equal(extraCuts(mock, 5, ['m-diff-rules']).length, 1, 'the quotient rule without the Gaussian elimination under it');
  assert.equal(extraCuts(mock, 5, ['m-diff-rules', 'm-gaussian']), null);
  assert.equal(extraCuts('basic-differentiation-qa', 4, ['m-diff-rules']), null, 'every question there is on both');
});

process.exitCode = failed ? 1 : 0;
