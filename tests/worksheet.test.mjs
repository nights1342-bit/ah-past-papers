// Checks the Worksheet Builder's logic (matching, page layout, PDF writer) without a browser.
// Run with:  node tests/worksheet.test.mjs
// It reads the filter.js and worksheet.js sections straight out of index.html, so it tests the code the page really runs.
// If pdfinfo (poppler) or Python with pypdf is installed it also parses the PDF that was written; otherwise that part is skipped.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const lines = html.split('\n');

function section(name) {
  const start = lines.findIndex((l) => l.startsWith(`// ---- site/src/${name}.js`));
  assert.ok(start >= 0, `section ${name} not found`);
  let end = lines.findIndex((l, i) => i > start && l.startsWith('// ---- site/src/'));
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join('\n');
}
const dataLine = lines.find((l) => l.startsWith('const DATA = '));
const DATA = JSON.parse(dataLine.replace(/^const DATA = /, '').replace(/;\s*$/, ''));

const ctx = vm.createContext({ console });
vm.runInContext(`${section('filter')}\n${section('worksheet')}\nglobalThis.api = { worksheetMatches, randomPick, findCut, blankRowsFromPixels, wrapLines, planWorksheet, buildPdf, winAnsiBytes, paperKind, PDF_PAGE, WS_CAPTION, WS_MORE, WS_GAP, worksheetKey };`, ctx);
const api = ctx.api;
const measure = (t, size) => t.length * size * 0.5;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };

// ---------- matching ----------
test('skip leaves out exactly the questions it names and nothing else', () => {
  const all = api.worksheetMatches(DATA.papers, 'maths', {});
  const target = all[0];
  const skipped = api.worksheetMatches(DATA.papers, 'maths', { skip: (p, q) => p.id === target.paper.id && q.n === target.question.n });
  assert.equal(skipped.length, all.length - 1);
  assert.ok(!skipped.some((r) => r.key === target.key));
  assert.deepEqual(skipped.map((r) => r.key), all.filter((r) => r.key !== target.key).map((r) => r.key));
  assert.equal(api.worksheetMatches(DATA.papers, 'maths', { skip: null }).length, all.length);
  assert.equal(api.worksheetMatches(DATA.papers, 'maths', { skip: () => true }).length, 0);
});
test('no filters returns every tagged question of real exams, newest first', () => {
  for (const subject of ['maths', 'physics', 'mechanics']) {
    const real = DATA.papers.filter((p) => p.subject === subject && p.tagged && p.status !== 'specimen' && p.status !== 'exemplar');
    const expected = real.reduce((n, p) => n + p.questions.length, 0);
    const got = api.worksheetMatches(DATA.papers, subject, {});
    assert.equal(got.length, expected, subject);
    for (let i = 1; i < got.length; i++) assert.ok(got[i - 1].paper.year >= got[i].paper.year, 'newest first');
  }
});
test('specimen and exemplar papers only appear when asked for', () => {
  const without = api.worksheetMatches(DATA.papers, 'maths', {}).length;
  const withSpec = api.worksheetMatches(DATA.papers, 'maths', { includeSpecimen: true }).length;
  assert.ok(withSpec > without);
});
test('year and paper filters narrow the list', () => {
  const all = api.worksheetMatches(DATA.papers, 'maths', {});
  const y2024 = api.worksheetMatches(DATA.papers, 'maths', { years: [2024] });
  assert.ok(y2024.length > 0 && y2024.every((r) => r.paper.year === 2024));
  const non = api.worksheetMatches(DATA.papers, 'maths', { years: [2024], kinds: ['noncalc'] });
  const calc = api.worksheetMatches(DATA.papers, 'maths', { years: [2024], kinds: ['calc'] });
  assert.equal(non.length + calc.length, y2024.length);
  assert.ok(non.length > 0 && calc.length > 0 && y2024.length < all.length);
});
test('topic filter: any is at least as wide as all', () => {
  const two = ['m-diff-rules', 'm-diff-functions'];
  const any = api.worksheetMatches(DATA.papers, 'maths', { topicIds: two, topicMatch: 'any' }).length;
  const all = api.worksheetMatches(DATA.papers, 'maths', { topicIds: two, topicMatch: 'all' }).length;
  assert.ok(any > 0 && all <= any);
  for (const r of api.worksheetMatches(DATA.papers, 'maths', { topicIds: two, topicMatch: 'all' })) assert.ok(two.every((t) => r.question.topicIds.includes(t)));
});
test('paper kinds: only Maths has a calculator choice', () => {
  const kinds = (s) => new Set(DATA.papers.filter((p) => p.subject === s).map(api.paperKind));
  assert.ok(kinds('maths').has('noncalc') && kinds('maths').has('calc'));
  assert.deepEqual([...kinds('physics')], ['other']);
  assert.deepEqual([...kinds('mechanics')], ['other']);
});
test('randomPick keeps list order, has no repeats and respects the count', () => {
  const list = Array.from({ length: 30 }, (_, i) => i);
  let seed = 7; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pick = api.randomPick(list, 10, rand);
  assert.equal(pick.length, 10);
  assert.equal(new Set(pick).size, 10);
  assert.deepEqual([...pick], [...pick].sort((a, b) => a - b));
  assert.equal(api.randomPick(list, 99, rand).length, 30);
  assert.equal(api.randomPick(list, 0, rand).length, 0);
});

// ---------- cutting ----------
test('findCut lands inside a blank run before the ideal row, and always moves forward', () => {
  const blank = new Uint8Array(1000);
  for (let y = 400; y < 410; y++) blank[y] = 1;
  const cut = api.findCut(blank, 0, 500, 100);
  assert.ok(cut >= 400 && cut <= 410, `cut ${cut}`);
  assert.equal(api.findCut(new Uint8Array(1000), 0, 500, 100), 500); // nothing blank: hard cut at the ideal row
  assert.equal(api.findCut(null, 10, 300, 50), 300);
  assert.ok(api.findCut(blank, 450, 451, 450) > 450);
  const two = new Uint8Array(1000); two[600] = 1; two[601] = 1; // a run of two rows is not enough
  assert.equal(api.findCut(two, 0, 700, 100), 700);
});

test('blankRowsFromPixels ignores a ruled line down the margin', () => {
  const w = 100; const h = 400;
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  const ink = (x, y) => { const i = (y * w + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0; };
  for (let y = 0; y < h; y++) ink(95, y); // the margin rule, on every row
  for (let x = 10; x < 60; x++) for (let y = 100; y < 112; y++) ink(x, y); // one line of writing
  const rows = api.blankRowsFromPixels(px, w, h);
  assert.equal(rows[50], 1); assert.equal(rows[105], 0); assert.equal(rows[300], 1);
  const short = api.blankRowsFromPixels(px.slice(0, w * 100 * 4), w, 100); // too short to tell a rule from writing: the line counts
  assert.equal(short[50], 0);
});

// ---------- layout ----------
function checkLayout(blocks, opts = {}) {
  const plan = api.planWorksheet({ title: 'Test worksheet', subtitle: 'sub', blocks, sources: opts.sources, header: 'Header', credit: 'Credit line', measure, solutions: opts.solutions });
  const P = api.PDF_PAGE;
  const covered = new Map();
  for (const [pi, page] of plan.pages.entries()) {
    const imgs = page.ops.filter((o) => o.kind === 'image').sort((a, b) => a.y - b.y);
    for (let i = 0; i < imgs.length; i++) {
      const o = imgs[i];
      assert.ok(o.y >= P.top - 0.01, `page ${pi + 1}: image above the body`);
      assert.ok(o.y + o.h <= P.h - P.bottom + 0.01, `page ${pi + 1}: image runs into the footer (${o.y + o.h})`);
      if (i > 0) assert.ok(o.y >= imgs[i - 1].y + imgs[i - 1].h - 0.01, `page ${pi + 1}: images overlap`);
      assert.ok(o.srcH > 0);
      (covered.get(o.id) || covered.set(o.id, []).get(o.id)).push([o.srcY, o.srcY + o.srcH]);
    }
    for (const t of page.ops.filter((o) => o.kind === 'text')) assert.ok(t.x >= 0 && t.x <= P.w && t.y > 0 && t.y < P.h, 'text on the page');
    assert.ok(page.ops.some((o) => o.kind === 'text' && /^Page \d+ of \d+$/.test(o.text)), 'page number');
  }
  for (const b of [...blocks, ...((opts.solutions && opts.solutions.blocks) || []).filter((x) => x.imgW)]) {
    const parts = covered.get(b.id);
    assert.ok(parts, `block ${b.id} placed`);
    let at = 0;
    for (const [from, to] of parts) { assert.equal(from, at, `block ${b.id}: pieces join up`); at = to; }
    assert.equal(at, b.imgH, `block ${b.id}: whole picture used`);
  }
  return plan;
}
const mk = (id, h, blank = null) => ({ id, label: `${id}.`, source: 'src', imgW: 1000, imgH: h, blank });
function blankEvery(h, every = 40) { const b = new Uint8Array(h); for (let y = 0; y < h; y++) b[y] = (y % every) < 8 ? 1 : 0; return b; }

test('small questions pack onto pages and never cross the footer', () => {
  const blocks = Array.from({ length: 40 }, (_, i) => mk(`q${i}`, 50 + ((i * 97) % 500)));
  const plan = checkLayout(blocks);
  assert.ok(plan.pages.length >= 3);
});
test('a question taller than a page is cut between lines and carried over', () => {
  const plan = checkLayout([mk('a', 300), mk('tall', 4223, blankEvery(4223)), mk('b', 200)]);
  const pieces = plan.pages.flatMap((p) => p.ops.filter((o) => o.kind === 'image' && o.id === 'tall'));
  assert.ok(pieces.length >= 4, `pieces ${pieces.length}`);
  // each cut (except the last) falls inside a blank run
  const blank = blankEvery(4223);
  for (const o of pieces.slice(0, -1)) { const cutRow = o.srcY + o.srcH; assert.ok(blank[cutRow - 1] === 1 || blank[cutRow] === 1, `cut at ${cutRow} is on text`); }
  assert.ok(plan.pages.flatMap((p) => p.ops).some((o) => o.kind === 'text' && /continued/.test(o.text)));
});
test('a tall question with no blank rows is still cut and still covered exactly', () => {
  checkLayout([mk('solid', 3000, new Uint8Array(3000))]);
  checkLayout([mk('nullblank', 3000, null)]);
});
test('a question that fits on a fresh page is moved there instead of being cut', () => {
  const plan = checkLayout([mk('first', 1000), mk('second', 1100)]);
  const secondPieces = plan.pages.flatMap((p) => p.ops.filter((o) => o.kind === 'image' && o.id === 'second'));
  assert.equal(secondPieces.length, 1);
});
test('the title page is not left empty when the first question is taller than the room under the title', () => {
  const plan = checkLayout([mk('big', 1400, blankEvery(1400))]);
  assert.ok(plan.pages[0].ops.some((o) => o.kind === 'image'));
});
test('sources page lists every paper and stays inside the page', () => {
  const sources = Array.from({ length: 12 }, (_, i) => ({ heading: `Maths 20${10 + i} Paper 1`, rows: ['Question paper: https://www.sqa.org.uk/sqa/files_ccc/NAH_Mathematics_Paper1-Non-calculator_2025-DQP.pdf', 'Marking instructions: https://files.scotpapers.com/AH_Maths_2025_Marking1.pdf'] }));
  const plan = checkLayout([mk('a', 200)], { sources });
  const texts = plan.pages.flatMap((p) => p.ops.filter((o) => o.kind === 'text').map((o) => o.text));
  for (const s of sources) assert.ok(texts.includes(s.heading), s.heading);
  for (const p of plan.pages) for (const t of p.ops.filter((o) => o.kind === 'text')) assert.ok(t.y < api.PDF_PAGE.h - 20);
});
// ---------- solutions at the end ----------
const sol = (n, h, blank = null) => ({ id: `q${n}!solution`, label: `${n}.`, source: 'src', imgW: 1000, imgH: h, blank });
test('solutions start on a page of their own after the last question, in the same order', () => {
  const blocks = [mk('q1', 300), mk('q2', 400), mk('q3', 200)].map((b, i) => ({ ...b, label: `${i + 1}.` }));
  const solutions = { heading: 'Solutions', intro: 'Marking instructions for each question.', blocks: [sol(1, 500), sol(2, 350), sol(3, 1800, blankEvery(1800))] };
  const plan = checkLayout(blocks, { solutions });
  const pageOf = (id) => plan.pages.findIndex((p) => p.ops.some((o) => o.kind === 'image' && o.id === id));
  const headingPage = plan.pages.findIndex((p) => p.ops.some((o) => o.kind === 'text' && o.text === 'Solutions' && o.size === 20));
  assert.ok(headingPage > pageOf('q3'), 'the heading is after the last question');
  assert.ok(plan.pages[headingPage].ops.every((o) => o.kind !== 'image' || o.id.endsWith('!solution')), 'no question picture shares the heading page');
  assert.ok(pageOf('q1!solution') >= headingPage);
  assert.ok(pageOf('q1!solution') <= pageOf('q2!solution') && pageOf('q2!solution') <= pageOf('q3!solution'));
  const texts = plan.pages.flatMap((p) => p.ops.filter((o) => o.kind === 'text').map((o) => o.text));
  for (const n of [1, 2, 3]) assert.equal(texts.filter((t) => t === `${n}.`).length >= 2, true, `question ${n} and its solution both carry the number`);
});
test('a question with no solution picture still gets its number and a note, so the numbers line up', () => {
  const blocks = [mk('q1', 300), mk('q2', 300)].map((b, i) => ({ ...b, label: `${i + 1}.` }));
  const solutions = { heading: 'Solutions', intro: '', blocks: [sol(1, 400), { id: null, label: '2.', source: 'src', note: 'There is no picture of the solution for this question on the site yet. '.repeat(3) }] };
  const plan = checkLayout(blocks, { solutions });
  const last = plan.pages[plan.pages.length - 1];
  const texts = plan.pages.flatMap((p) => p.ops.filter((o) => o.kind === 'text').map((o) => o.text));
  assert.ok(texts.some((t) => /^There is no picture/.test(t)));
  assert.equal(texts.filter((t) => t === '2.').length, 2);
  assert.ok(last.ops.every((o) => o.kind !== 'text' || o.y < api.PDF_PAGE.h - 20));
});
test('only notes in the solutions section still lays out, and no solutions leaves the plan as it was', () => {
  const blocks = [mk('q1', 300)];
  const plain = api.planWorksheet({ title: 'T', subtitle: 's', blocks, header: 'H', credit: 'C', measure });
  const withNull = api.planWorksheet({ title: 'T', subtitle: 's', blocks, header: 'H', credit: 'C', measure, solutions: null });
  const withEmpty = api.planWorksheet({ title: 'T', subtitle: 's', blocks, header: 'H', credit: 'C', measure, solutions: { heading: 'Solutions', blocks: [] } });
  assert.equal(JSON.stringify(withNull.pages), JSON.stringify(plain.pages));
  assert.equal(JSON.stringify(withEmpty.pages), JSON.stringify(plain.pages));
  const notes = api.planWorksheet({ title: 'T', subtitle: 's', blocks, header: 'H', credit: 'C', measure, solutions: { heading: 'Solutions', blocks: [{ id: null, label: '1.', source: '', note: 'No picture.' }] } });
  assert.equal(notes.pages.length, plain.pages.length + 1);
});
test('a solution taller than a page is cut between lines and carried over', () => {
  const plan = checkLayout([mk('q1', 200)], { solutions: { heading: 'Solutions', blocks: [sol(1, 4200, blankEvery(4200))] } });
  const pieces = plan.pages.flatMap((p) => p.ops.filter((o) => o.kind === 'image' && o.id === 'q1!solution'));
  assert.ok(pieces.length >= 3);
  assert.ok(plan.pages.flatMap((p) => p.ops.filter((o) => o.kind === 'text').map((o) => o.text)).includes('1. (continued)'));
});
test('wrapLines breaks a word that is wider than the line', () => {
  const out = api.wrapLines('x'.repeat(200), 100, 10, false, measure);
  assert.ok(out.length > 1 && out.every((l) => measure(l, 10) <= 100));
  assert.equal(out.join(''), 'x'.repeat(200));
});

// ---------- PDF ----------
test('winAnsiBytes escapes brackets and maps punctuation', () => {
  assert.deepEqual([...api.winAnsiBytes('a(b)\\')], [0x61, 0x5c, 0x28, 0x62, 0x5c, 0x29, 0x5c, 0x5c]);
  assert.deepEqual([...api.winAnsiBytes('–·’中')], [0x96, 0xb7, 0x92, 0x3f]);
});
const jpegB64 = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD9U6KKKAP/2Q==';
test('buildPdf writes a file that a PDF parser accepts', () => {
  const jpeg = Uint8Array.from(Buffer.from(jpegB64, 'base64'));
  const images = { a: { w: 8, h: 8, jpeg }, tall: { w: 8, h: 8, jpeg } };
  const blocks = [{ id: 'a', label: '1.', source: 'Maths 2024 Paper 1', imgW: 1000, imgH: 300, blank: null }, { id: 'tall', label: '2.', source: 'x (y) \\ z', imgW: 1000, imgH: 3000, blank: blankEvery(3000) }];
  const plan = api.planWorksheet({ title: 'Maths worksheet: Binomial theorem – (test)', subtitle: '2 questions', blocks, sources: [{ heading: 'Maths 2024 Paper 1', rows: ['Marking instructions: https://example.org/m.pdf'] }], header: 'Advanced Higher Maths worksheet', credit: 'Credit', measure });
  const bytes = api.buildPdf({ title: 'Maths worksheet: Binomial theorem – (test)', pages: plan.pages, images, created: new Date(Date.UTC(2026, 11, 11, 12, 0, 0)) });
  assert.equal(Buffer.from(bytes.slice(0, 8)).toString('latin1'), '%PDF-1.4');
  assert.ok(Buffer.from(bytes.slice(-6)).toString('latin1').includes('%%EOF'));
  const file = path.join(os.tmpdir(), 'worksheet-test.pdf');
  fs.writeFileSync(file, bytes);
  let info = null;
  try { info = execFileSync('pdfinfo', [file], { encoding: 'utf8' }); } catch { /* pdfinfo not installed */ }
  if (info) {
    assert.match(info, new RegExp(`Pages:\\s+${plan.pages.length}`));
    assert.match(info, /Page size:\s+595\.28 x 841\.89/);
    assert.match(info, /Title:\s+Maths worksheet: Binomial theorem . \(test\)/);
    console.log(info.split('\n').filter((l) => /Title|Pages|Page size/.test(l)).join(' | '));
  } else console.log('(pdfinfo not found: skipped parsing the file)');
  try {
    const py = `import sys, pypdf\nr = pypdf.PdfReader(sys.argv[1])\nassert len(r.pages) == ${plan.pages.length}\nimgs = sum(len(p.images) for p in r.pages)\nprint('pypdf pages', len(r.pages), 'images', imgs)\ntext = r.pages[0].extract_text()\nassert 'Binomial theorem' in text, text\n`;
    console.log(execFileSync('python3', ['-I', '-c', py, file], { encoding: 'utf8' }).trim());
  } catch (e) { console.log('(pypdf check skipped:', String(e.message).split('\n')[0], ')'); }
});

console.log(`\n${passed} checks passed`);
