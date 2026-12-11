// Checks the Formula List wiring without a browser: every listed PDF exists and is a PDF, nothing in formulae/ is left unlisted,
// and the code that turns the list into what the Formula List tab and the sketch pad window show behaves.
// Run with:  node tests/formulae.test.mjs
// It reads the FORMULA_PDFS block straight out of index.html, so it checks the list the page really uses.
// If pdfinfo (poppler) is installed it also checks that each file parses as a PDF; otherwise that part is skipped.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const lines = html.split('\n');

function block(startsWith, endsBefore) {
  const start = lines.findIndex((l) => l.startsWith(startsWith));
  assert.ok(start >= 0, `${startsWith} not found`);
  const end = lines.findIndex((l, i) => i > start && l.startsWith(endsBefore));
  assert.ok(end > start, `${endsBefore} not found after ${startsWith}`);
  return lines.slice(start, end).join('\n');
}
// SHEET_LINKS (the older official links, still the fallback) and the Formula List block up to the Extra Questions comment.
const sheetLinks = block('const SHEET_LINKS = {', '};') + '\n};';
const formulaBlock = block('const FORMULA_PDFS = {', '// Extra Questions');

const SUBJECTS = { maths: { label: 'Maths' }, physics: { label: 'Physics' }, mechanics: { label: 'Mechanics' } };
const ctx = vm.createContext({ console, URL, SUBJECTS, document: { baseURI: 'https://example.test/site/' } });
vm.runInContext(`${sheetLinks}\n${formulaBlock}\nglobalThis.api = { SHEET_LINKS, FORMULA_PDFS, formulaPdfs, pageAddress, formulaSheetsFor };`, ctx);
const api = ctx.api;

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };
const subjects = Object.keys(SUBJECTS);

test('a subject with more than one PDF gives each one a short label for the sheet buttons', () => {
  for (const s of subjects) {
    const list = api.FORMULA_PDFS[s];
    if (list.length < 2) continue;
    const labels = list.map((x) => x.short);
    assert.ok(labels.every((l) => typeof l === 'string' && l.length > 0 && l.length <= 20), `${s}: a PDF has no short label`);
    assert.equal(new Set(labels).size, labels.length, `${s}: short labels repeat`);
  }
});

test('every subject has at least one formula PDF, with a title and a path in formulae/', () => {
  for (const s of subjects) {
    const list = api.FORMULA_PDFS[s];
    assert.ok(Array.isArray(list) && list.length > 0, `${s} has no PDF`);
    assert.equal(api.formulaPdfs(s).length, list.length, `${s}: an entry is missing its title or path`);
    for (const x of list) {
      assert.match(x.title, /\S/, `${s}: empty title`);
      assert.match(x.path, /^formulae\/[a-z0-9-]+\.pdf$/, `${s}: ${x.path}`);
    }
    assert.equal(new Set(list.map((x) => x.title)).size, list.length, `${s}: duplicate titles`);
  }
});
test('no PDF is listed twice across the subjects', () => {
  const all = subjects.flatMap((s) => api.FORMULA_PDFS[s].map((x) => x.path));
  assert.equal(new Set(all).size, all.length);
});
test('every listed file exists, is a PDF and is a sensible size', () => {
  for (const s of subjects) for (const x of api.FORMULA_PDFS[s]) {
    const file = path.join(root, x.path);
    assert.ok(fs.existsSync(file), `${x.path} is listed but missing`);
    const bytes = fs.readFileSync(file);
    assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-', `${x.path} is not a PDF`);
    assert.ok(bytes.length > 1000 && bytes.length < 5 * 1024 * 1024, `${x.path} is ${bytes.length} bytes`);
  }
});
test('nothing in formulae/ is left out of the list', () => {
  const listed = new Set(subjects.flatMap((s) => api.FORMULA_PDFS[s].map((x) => x.path)));
  for (const f of fs.readdirSync(path.join(root, 'formulae'))) assert.ok(listed.has(`formulae/${f}`), `formulae/${f} is not listed`);
});
test('the PDFs parse when pdfinfo is available', (t) => {
  let have = true;
  try { execFileSync('pdfinfo', ['-v'], { stdio: 'ignore' }); } catch (e) { have = e.code !== 'ENOENT'; }
  if (!have) { console.log('     (pdfinfo not installed: skipped)'); return; }
  for (const s of subjects) for (const x of api.FORMULA_PDFS[s]) {
    const out = execFileSync('pdfinfo', [path.join(root, x.path)], { encoding: 'utf8' });
    const pages = Number((/^Pages:\s+(\d+)/m.exec(out) || [])[1]);
    assert.ok(pages >= 1 && pages <= 20, `${x.path}: ${pages} pages`);
  }
});
test('the tab and the window use the new PDFs, with addresses next to the page', () => {
  for (const s of subjects) {
    const info = api.formulaSheetsFor(s);
    assert.equal(info.isNew, true, s);
    assert.equal(info.title, api.SHEET_LINKS[s].title, s);
    assert.deepEqual(Array.from(info.links.map((l) => l.url)), Array.from(api.FORMULA_PDFS[s].map((x) => `https://example.test/site/${x.path}`)), s);
    assert.deepEqual(Array.from(info.links.map((l) => l.label)), Array.from(api.FORMULA_PDFS[s].map((x) => x.title)), s);
  }
});
test('Physics lists the relationships sheet and the data sheet', () => {
  assert.equal(api.FORMULA_PDFS.physics.length, 2);
});
test('an entry without a title or a path is ignored, and an empty list falls back to the official links', () => {
  api.FORMULA_PDFS.maths = [{ title: '', path: 'formulae/x.pdf' }, { title: 'x' }, null];
  assert.equal(api.formulaPdfs('maths').length, 0);
  const info = api.formulaSheetsFor('maths');
  assert.equal(info.isNew, false);
  assert.ok(info.links.length > 0 && info.links.every((l) => /^https:\/\//.test(l.url)));
});

console.log(`\n${passed} checks passed`);
