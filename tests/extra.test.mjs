// Checks the Extra Questions data and its small pure helpers without a browser: the list of PDFs that is built into index.html, the PDF files under
// extra/ it points at, the manifest in tools/extra/ it is written from, and the rules for sorting them (categories, groups, kinds). The pages
// (a category's list, the reader that opens a PDF page by page) are covered by tests/browser/extra-ui.mjs. Run with:  node tests/extra.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { root, html, runSections, counter } from './_sections.mjs';
import { checkExtra, renderExtraBlock, embedExtraBlock, readManifests, EXTRA_SUBJECTS } from '../tools/build-extra.mjs';
import { readSiteData } from '../tools/site-data.mjs';

const { test, done } = counter();
const api = runSections(['extraQuestions'], ['EXTRA_QUESTIONS', 'EXTRA_KINDS', 'extraCategories', 'extraCategory', 'extraGroups', 'extraFileCount', 'extraKindLabel', 'extraPagesText']);
const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const maths = plain(api.EXTRA_QUESTIONS.maths);
const physics = plain(api.EXTRA_QUESTIONS.physics);
const mechanics = plain(api.EXTRA_QUESTIONS.mechanics);
const LISTS = { maths, physics, mechanics };
const files = Object.entries(LISTS).flatMap(([subject, cats]) => cats.flatMap((c) => c.files.map((f) => ({ ...f, category: c.id, subject }))));

await test('every subject has a list, and all three have questions now', () => {
  assert.deepEqual(Object.keys(api.EXTRA_QUESTIONS).sort(), ['maths', 'mechanics', 'physics']);
  assert.equal(api.extraFileCount('maths'), 117);
  assert.equal(api.extraFileCount('physics'), 30);
  assert.equal(api.extraFileCount('mechanics'), 41);
  assert.equal(api.extraFileCount('chemistry'), 0, 'a subject that does not exist has none');
  assert.deepEqual(plain(api.extraCategories('chemistry')), []);
});

await test('the Maths PDFs are sorted into sixteen categories under four headings, topics first', () => {
  const groups = plain(api.extraGroups('maths'));
  assert.deepEqual(groups.map((g) => g.unit), ['Calculus', 'Algebra, proof and number theory', 'Matrices, vectors and complex numbers', 'Mixed questions and practice papers']);
  assert.deepEqual(groups.map((g) => g.categories.map((c) => c.id)), [
    ['differentiation', 'integration', 'differential-equations'],
    ['partial-fractions', 'functions-and-graphs', 'binomial-theorem', 'sequences-and-series', 'maclaurin-expansion', 'number-theory-and-proofs'],
    ['gaussian-elimination', 'matrices', 'vectors', 'complex-numbers'],
    ['mixed-unit-practice', 'practice-papers', 'prelim-mock-papers'],
  ]);
  assert.deepEqual(groups.map((g) => g.categories.reduce((n, c) => n + c.files.length, 0)), [31, 42, 22, 22]);
  // The three headings over the topics are the course units the site already uses for its topics.
  const units = new Set(readSiteData(html).topics.maths.map((t) => t.unit));
  for (const g of groups.slice(0, 3)) assert.ok(units.has(g.unit), `${g.unit} is one of the units of the topic list`);
});

await test('a category is found by its id, and nothing else is found by accident', () => {
  assert.equal(api.extraCategory('maths', 'vectors').name, 'Vectors');
  assert.equal(api.extraCategory('maths', 'vectors').unit, 'Matrices, vectors and complex numbers');
  for (const bad of ['nope', '', 'Vectors', '__proto__', 'constructor', 'toString', undefined, null, 7, {}, ['vectors']]) assert.equal(api.extraCategory('maths', bad), null, `id ${String(bad)}`);
  assert.equal(api.extraCategory('physics', 'vectors'), null, 'another subject has no such category');
  for (const bad of ['__proto__', 'constructor', 'hasOwnProperty', undefined, null, 5]) assert.deepEqual(plain(api.extraCategories(bad)), [], `subject ${String(bad)}`);
});

await test('the kinds of PDF have plain names, and an unknown kind has none', () => {
  assert.deepEqual(Object.keys(api.EXTRA_KINDS).sort(), ['ms', 'notes', 'q', 'qa', 'ws']);
  assert.equal(api.extraKindLabel('q'), 'Questions only');
  assert.equal(api.extraKindLabel('qa'), 'Questions with answers');
  assert.equal(api.extraKindLabel('ws'), 'Worked solutions');
  assert.equal(api.extraKindLabel('ms'), 'Marking instructions');
  assert.equal(api.extraKindLabel('notes'), 'Notes and examples');
  for (const bad of ['', 'Q', 'toString', '__proto__', undefined, null, 3]) assert.equal(api.extraKindLabel(bad), '', `kind ${String(bad)}`);
});

await test('the Clelland prelim mock papers are marked as having answers, and every file name ends with its kind', () => {
  const prelim = maths.find((c) => c.id === 'prelim-mock-papers');
  assert.equal(prelim.files.length, 2);
  for (const f of prelim.files) {
    assert.equal(f.kind, 'qa', `${f.title}: it ends with a Final answers page, so it is questions with answers`);
    assert.equal(api.extraKindLabel(f.kind), 'Questions with answers');
  }
  for (const f of files) assert.ok(f.path.endsWith(`-${f.kind}.pdf`), `${f.path}: the file name ends with its kind (${f.kind})`);
});

await test('the physics PDFs (the past paper homework is out) are sorted by course unit and topic: each homework next to its solutions, the booklets and revision at the end', () => {
  const groups = plain(api.extraGroups('physics'));
  assert.deepEqual(groups.map((g) => g.unit), ['Rotational motion and astrophysics', 'Quanta and waves', 'Electromagnetism', 'Booklets and revision']);
  assert.deepEqual(groups.map((g) => g.categories.map((c) => c.id)), [
    ['gravitation', 'general-relativity'],
    ['quantum-theory', 'particles-from-space', 'simple-harmonic-motion', 'waves', 'interference', 'polarisation'],
    ['electric-fields', 'magnetic-fields', 'capacitors-and-inductors'],
    ['booklets', 'revision-and-open-ended-questions'],
  ]);
  assert.deepEqual(groups.map((g) => g.categories.reduce((n, c) => n + c.files.length, 0)), [4, 12, 6, 8]);
  const units = new Set(plain(api.EXTRA_QUESTIONS.physics).map((c) => c.unit));
  const topicUnits = new Set(['Rotational motion and astrophysics', 'Quanta and waves', 'Electromagnetism']);
  for (const u of topicUnits) assert.ok(units.has(u), `${u} is a heading, spelled as the topic list spells it`);
  // every topic holds a homework sheet and what answers it, in that order, under one title
  for (const g of groups.slice(0, 3)) for (const c of g.categories) {
    assert.equal(c.files.length, 2, `${c.name}: the homework and its solutions`);
    assert.equal(c.files[0].kind, 'q', `${c.name}: the questions come first`);
    assert.ok(['ws', 'ms'].includes(c.files[1].kind), `${c.name}: then the solutions`);
    assert.equal(c.files[0].title, c.files[1].title, `${c.name}: the same title for both`);
  }
  // the one answer sheet that is a printed marking scheme, not handwritten solutions, says so
  const gravitation = groups[0].categories.find((c) => c.id === 'gravitation');
  assert.deepEqual(gravitation.files.map((f) => f.kind), ['q', 'ms']);
  assert.equal(api.extraKindLabel('ms'), 'Marking instructions');
  const byKind = {};
  for (const f of files.filter((x) => x.subject === 'physics')) byKind[f.kind] = (byKind[f.kind] || 0) + 1;
  assert.deepEqual(byKind, { q: 12, ws: 10, ms: 1, qa: 4, notes: 3 });
  const booklets = groups[3].categories.find((c) => c.id === 'booklets');
  assert.deepEqual(booklets.files.map((f) => [f.title, f.kind]), [
    ['Unit 1 tutorial booklet: rotational motion and astrophysics', 'qa'],
    ['Unit 2 tutorial booklet: quanta and waves', 'qa'],
    ['Unit 3 tutorial booklet: electricity', 'qa'],
    ['Unit 2 homework booklet: quanta and waves', 'q'],
    ['Tutorial questions (2024), all three units', 'qa'],
  ]);
  const revision = groups[3].categories.find((c) => c.id === 'revision-and-open-ended-questions');
  assert.deepEqual(revision.files.map((f) => [f.title, f.kind]), [
    ['Compendium of definitions', 'notes'],
    ['Key definitions, derivations and graphs', 'notes'],
    ['Open-ended questions: support materials', 'notes'],
  ]);
  assert.equal(api.extraCategory('physics', 'gravitation').unit, 'Rotational motion and astrophysics');
  assert.equal(api.extraCategory('maths', 'gravitation'), null, 'a physics category is not a maths one');
});

await test('the mechanics PDFs: topics under the course units, the question bank with its solutions, and each homework next to what answers it', () => {
  const groups = plain(api.extraGroups('mechanics'));
  assert.deepEqual(groups.map((g) => g.unit), ['Forces, energy and momentum', 'Straight line, periodic and parabolic motion', 'Mathematical techniques for mechanics', 'Question bank and mixed homework']);
  assert.deepEqual(groups.map((g) => g.categories.map((c) => c.id)), [
    ['friction-and-inclined-planes', 'impulse-momentum-and-collisions', 'work-power-and-energy'],
    ['motion-and-projectiles', 'circular-motion-and-gravitation', 'simple-harmonic-motion'],
    ['differentiation-and-partial-fractions'],
    ['question-bank', 'mixed-homework'],
  ]);
  assert.deepEqual(groups.map((g) => g.categories.reduce((n, c) => n + c.files.length, 0)), [6, 20, 2, 13]);
  // the first three headings are the course units the site's own topic list uses
  const units = new Set(readSiteData(html).topics.mechanics.map((t) => t.unit));
  for (const g of groups.slice(0, 3)) assert.ok(units.has(g.unit), `${g.unit} is one of the units of the topic list`);
  const byKind = {};
  for (const f of files.filter((x) => x.subject === 'mechanics')) byKind[f.kind] = (byKind[f.kind] || 0) + 1;
  assert.deepEqual(byKind, { q: 18, ws: 22, qa: 1 }, 'eighteen homework sheets (Homework 7 is out), 17 sets of their solutions plus five question bank scans, and the bank itself with its answers');
  // every homework sheet is Homework 1 to 19 except 7 (a past paper, taken out), listed once as questions, and its solutions come straight after it under the same title (16 has none)
  const homework = mechanics.flatMap((c) => c.files.map((f, i) => ({ f, next: c.files[i + 1] }))).filter(({ f }) => /^Homework \d+:/.test(f.title) && f.kind === 'q');
  assert.deepEqual(homework.map(({ f }) => Number(/^Homework (\d+):/.exec(f.title)[1])).sort((a, b) => a - b), Array.from({ length: 19 }, (_, i) => i + 1).filter((n) => n !== 7));
  for (const { f, next } of homework) {
    const n = Number(/^Homework (\d+):/.exec(f.title)[1]);
    if (n === 16) { assert.ok(!next || next.title !== f.title, 'Homework 16 came without solutions'); continue; }
    assert.ok(next && next.kind === 'ws' && next.title === f.title, `${f.title}: its solutions follow it under the same title`);
  }
  // the mixed sets are together at the end
  const bank = plain(api.extraCategory('mechanics', 'question-bank'));
  assert.equal(bank.unit, 'Question bank and mixed homework');
  assert.deepEqual(bank.files.map((f) => f.kind), ['qa', 'ws', 'ws', 'ws', 'ws', 'ws']);
  assert.match(bank.files[0].title, /^Mechanics question bank/);
  assert.deepEqual(bank.files.slice(1).map((f) => /Q(\d+)–(\d+)/.exec(f.title).slice(1).map(Number)), [[1, 27], [28, 39], [40, 80], [81, 124], [125, 138]], 'the five solution scans cover questions 1 to 138 in order, with no gaps');
  const mixed = plain(api.extraCategory('mechanics', 'mixed-homework'));
  assert.deepEqual(mixed.files.map((f) => f.title.replace(/:.*/, '')), ['Homework 16', 'Homework 17', 'Homework 17', 'Homework 18', 'Homework 18', 'Homework 19', 'Homework 19']);
  assert.equal(api.extraCategory('mechanics', 'simple-harmonic-motion').files.length, 4, 'Homework 10 and 11, each with its solutions');
  assert.equal(api.extraCategory('mechanics', 'motion-and-projectiles').files.length, 10, 'Homework 1 to 5, each with its solutions');
  assert.equal(api.extraCategory('physics', 'question-bank'), null, 'a mechanics category is not a physics one');
});

await test('no file here is a past paper or a set of past paper questions: Homework 7 (mechanics), four physics homework sets and two maths booklets are out', () => {
  for (const f of files) assert.ok(!/past paper|older sqa|\bsqa\b|section e/i.test(f.title), `${f.subject}: "${f.title}" names a past paper`);
  assert.ok(!files.some((f) => f.subject === 'mechanics' && /^Homework 7:/.test(f.title)), 'no Homework 7 in mechanics');
  assert.deepEqual(plain(api.extraCategories('physics')).map((c) => c.id).filter((id) => ['kinematic-relationships', 'angular-motion', 'rotational-dynamics', 'astrophysics'].includes(id)), [], 'the four physics topics that were past paper homework are gone');
  for (const gone of [
    'extra/mechanics/mixed-homework/homework-7-2003-advanced-higher-past-paper-section-e-mechanics-1-q.pdf',
    'extra/mechanics/mixed-homework/homework-7-2003-advanced-higher-past-paper-section-e-mechanics-1-ws.pdf',
    'extra/maths/binomial-theorem/binomial-theorem-older-sqa-questions-qa.pdf',
    'extra/maths/complex-numbers/complex-numbers-older-sqa-questions-qa.pdf',
    ...['kinematic-relationships', 'angular-motion', 'rotational-dynamics', 'astrophysics'].map((c) => `extra/physics/${c}`),
  ]) assert.ok(!fs.existsSync(path.join(root, gone)), `${gone} is gone from the repository`);
  assert.equal(api.extraCategory('maths', 'binomial-theorem').files.length, 7, 'the other binomial theorem PDFs are still there');
  assert.equal(api.extraCategory('maths', 'complex-numbers').files.length, 7, 'and the other complex numbers ones');
});

await test('the page count reads as words', () => {
  assert.equal(api.extraPagesText(1), '1 page');
  assert.equal(api.extraPagesText(2), '2 pages');
  assert.equal(api.extraPagesText(1234), '1,234 pages');
  for (const bad of [0, -1, 1.5, NaN, Infinity, '3', null, undefined]) assert.equal(api.extraPagesText(bad), '', `pages ${String(bad)}`);
});

await test('every entry is complete: a title, a known kind, a file under its own category, and sensible numbers', () => {
  for (const [subject, cats] of Object.entries(LISTS)) {
  const ids = new Set();
  for (const c of cats) {
    assert.match(c.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, `category id ${c.id}`);
    assert.ok(!ids.has(c.id), `${subject}: category id ${c.id} is used once`);
    ids.add(c.id);
    assert.ok(c.name.trim() && c.unit.trim(), `${c.id} has a name and a heading`);
    assert.ok(c.files.length >= 1, `${c.id} has files`);
    const seen = new Set();
    for (const f of c.files) {
      assert.ok(f.title.trim() && f.title.length <= 120, `a title that fits: ${f.title}`);
      assert.ok(api.extraKindLabel(f.kind), `${f.title}: a known kind`);
      assert.ok(!seen.has(`${f.title}|${f.kind}`), `${c.id}: "${f.title}" with kind ${f.kind} is listed once`);
      seen.add(`${f.title}|${f.kind}`);
      assert.match(f.path, new RegExp(`^extra/${subject}/${c.id}/[a-z0-9]+(-[a-z0-9]+)*\\.pdf$`), `${f.title}: the file is in its category's folder, with a plain name`);
      assert.ok(Number.isInteger(f.pages) && f.pages >= 1 && f.pages <= 500, `${f.title}: pages`);
      assert.ok(Number.isInteger(f.bytes) && f.bytes > 1000 && f.bytes < 25 * 1024 * 1024, `${f.title}: bytes`);
    }
  }
  }
  assert.equal(new Set(files.map((f) => f.path)).size, files.length, 'no two entries share a file');
});

await test('every entry points at a real PDF of the size it says, and no PDF under extra/ is left unlisted', () => {
  const listed = new Set(files.map((f) => f.path));
  for (const f of files) {
    const file = path.join(root, f.path);
    assert.ok(fs.existsSync(file), `${f.path} exists`);
    const bytes = fs.readFileSync(file);
    assert.equal(bytes.length, f.bytes, `${f.path}: size`);
    assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-', `${f.path}: starts like a PDF`);
  }
  const onDisk = [];
  const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else onDisk.push(path.relative(root, p).split(path.sep).join('/')); } };
  walk(path.join(root, 'extra'));
  assert.deepEqual(onDisk.filter((p) => !listed.has(p)), [], 'every file under extra/ is in the list');
});

await test('the PDFs are the files that were given, byte for byte: the manifest records each one\'s checksum and it matches', () => {
  const manifests = readManifests(root);
  const byPath = new Map(manifests.flatMap((manifest) => manifest.groups.flatMap((g) => g.categories.flatMap((c) => c.files))).map((f) => [f.path, f]));
  assert.equal(byPath.size, 117 + 30 + 41);
  for (const f of files) {
    const m = byPath.get(f.path);
    assert.ok(m, `${f.path} is in the manifest`);
    assert.match(m.sha256, /^[0-9a-f]{64}$/);
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f.path))).digest('hex'), m.sha256, `${f.path}: unchanged`);
    assert.equal(m.pages, f.pages);
    assert.equal(m.bytes, f.bytes);
  }
  assert.equal(manifests.find((m) => m.subject === 'maths').skipped.length, 1, 'the one copy that was left out is recorded');
  assert.equal(manifests.find((m) => m.subject === 'physics').skipped.length, 0, 'no copies among the physics files');
  assert.equal(manifests.find((m) => m.subject === 'mechanics').skipped.length, 0, 'no copies among the mechanics files');
  // every file is a copy of the original, except one that was a Word document and was converted: that one says so
  const converted = [...byPath.values()].filter((f) => f.convertedFrom);
  assert.deepEqual(converted.map((f) => f.path), ['extra/physics/revision-and-open-ended-questions/open-ended-questions-support-materials-notes.pdf']);
  assert.match(converted[0].convertedFrom, /\.doc\b.*Word/i);
});

await test('index.html holds exactly what the manifest says: the checking tool finds nothing wrong', () => {
  assert.deepEqual(checkExtra({ root, html, manifests: readManifests(root) }), []);
  const run = spawnSync(process.execPath, [path.join(root, 'tools', 'build-extra.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

await test('the checking tool notices a list that is out of date, a missing file, a changed file and a stray file', () => {
  const manifests = readManifests(root);
  const block = renderExtraBlock(manifests);
  assert.ok(block.includes("extra/maths/differentiation/basic-differentiation-qa.pdf"));
  // a page whose list was edited by hand
  const edited = html.replace("title: \"Basic differentiation\"", "title: \"Basic differentiation (edited)\"");
  assert.notEqual(edited, html, 'the edit changed something');
  assert.ok(checkExtra({ root, html: edited, manifests }).some((p) => /out of date/.test(p)), 'a hand edit is noticed');
  // a manifest that points at a file that is not there
  const missing = plain(manifests);
  missing.find((m) => m.subject === 'maths').groups[0].categories[0].files[0].path = 'extra/maths/differentiation/not-there-qa.pdf';
  assert.ok(checkExtra({ root, html, manifests: missing }).some((p) => /not-there-qa\.pdf/.test(p) && /missing/.test(p)), 'a missing file is noticed');
  // a manifest whose checksum no longer matches the file
  const changed = plain(manifests);
  changed.find((m) => m.subject === 'maths').groups[0].categories[0].files[0].sha256 = '0'.repeat(64);
  assert.ok(checkExtra({ root, html, manifests: changed }).some((p) => /basic-differentiation-qa\.pdf/.test(p) && /changed/.test(p)), 'a changed file is noticed');
  // a PDF in extra/ that no manifest lists
  const stray = path.join(root, 'extra', 'maths', 'vectors', 'stray-check.pdf');
  fs.writeFileSync(stray, '%PDF-1.4\n');
  try { assert.ok(checkExtra({ root, html, manifests }).some((p) => /stray-check\.pdf/.test(p) && /not in any manifest/.test(p)), 'a stray file is noticed'); } finally { fs.unlinkSync(stray); }
  // embedding replaces only the generated block
  const again = embedExtraBlock(html, block);
  assert.equal(again, html, 'writing the block again changes nothing');
});

await test('the footer credits the Extra Questions authors, not Qualifications Scotland, and the page does not claim the PDFs are untouched', () => {
  const footer = /<footer class="site-footer">([\s\S]*?)<\/footer>/.exec(html)[1];
  assert.match(footer, /<strong>Extra Questions\.<\/strong> The PDFs under Extra Questions are not produced by Qualifications Scotland\. Each one is the work of its own author\./);
  assert.ok(footer.indexOf('Extra Questions.') > footer.indexOf('Credit.') && footer.indexOf('Extra Questions.') < footer.indexOf('Official and archive links.'), 'it sits right after the credit to Qualifications Scotland');
  const intro = /h\('p', \{ class: 'extra-intro' \}, '([^']*(?:\\'[^']*)*)'\)/.exec(html)[1];
  assert.match(intro, /separate from Questions by Topic/);
  assert.ok(!/came in|untouched|unchanged/.test(intro), 'one physics PDF was converted from Word, so the intro does not say the files are untouched');
});

await test('every subject the site has is in the list of subjects the tool writes', () => {
  assert.deepEqual([...EXTRA_SUBJECTS].sort(), ['maths', 'mechanics', 'physics']);
});

done();
