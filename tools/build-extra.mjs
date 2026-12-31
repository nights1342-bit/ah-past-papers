#!/usr/bin/env node
// Extra Questions: PDF question sets, booklets and revision notes kept apart from the past paper questions. The PDFs live in extra/<subject>/<category>/, and the list the page shows
// is built into index.html (between the extra-data markers in the extraQuestions section). Both come from one manifest per subject,
// tools/extra/<subject>.json, which says which file goes in which category, what it is called and what kind of PDF it is.
//
//   node tools/build-extra.mjs add <subject> "<folder of PDFs>"   copy the PDFs named in tools/extra/<subject>.json out of that folder into
//                                                                  extra/, note each one's page count, size and checksum in the manifest,
//                                                                  and write the list into index.html
//   node tools/build-extra.mjs                                    write the list into index.html from the manifests
//   node tools/build-extra.mjs covers                             draw the first page of each PDF that has no picture in covers/extra/ yet
//                                                                  (--force: of every PDF). "add" does this too; it needs pdftoppm
//   node tools/build-extra.mjs --check                            change nothing; say what is out of date, missing, changed or unlisted
//
// After any of the first two, run node tools/build-owner.mjs: owner.html is made from index.html. tests/extra.test.mjs runs --check.
// "add" needs pdfinfo (poppler-utils) to count pages. The PDFs are copied as they are: nothing is converted, compressed or renamed inside them.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const EXTRA_SUBJECTS = ['maths', 'physics', 'mechanics'];
export const EXTRA_KIND_IDS = ['q', 'qa', 'ws', 'ms', 'notes'];
const BEGIN = '// extra-data:begin (written by tools/build-extra.mjs from the manifests in tools/extra/; do not edit by hand)';
const END = '// extra-data:end';
const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const MANIFEST_DIR = (root) => path.join(root, 'tools', 'extra');
const slugOf = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90).replace(/-+$/, '');
const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const posix = (p) => p.split(path.sep).join('/');

export function readManifests(root = ROOT) {
  const dir = MANIFEST_DIR(root);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort().map((n) => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')));
}

const filesOf = (manifest) => manifest.groups.flatMap((g) => g.categories.flatMap((c) => c.files.map((f) => ({ ...f, category: c.id }))));

// The text that goes into index.html: one array of categories for every subject (empty for a subject with no manifest).
export function renderExtraBlock(manifests) {
  const q = (s) => JSON.stringify(String(s));
  const lines = [BEGIN, 'const EXTRA_QUESTIONS = {'];
  for (const subject of EXTRA_SUBJECTS) {
    const m = manifests.find((x) => x.subject === subject);
    const cats = m ? m.groups.flatMap((g) => g.categories.map((c) => ({ ...c, unit: g.unit }))) : [];
    if (!cats.length) { lines.push(`  ${subject}: [],`); continue; }
    lines.push(`  ${subject}: [`);
    for (const c of cats) {
      lines.push(`    { id: ${q(c.id)}, name: ${q(c.name)}, unit: ${q(c.unit)}, files: [`);
      for (const f of c.files) lines.push(`      { title: ${q(f.title)}, kind: ${q(f.kind)}, path: ${q(f.path)}, pages: ${f.pages}, bytes: ${f.bytes} },`);
      lines.push('    ] },');
    }
    lines.push('  ],');
  }
  lines.push('};', END);
  return lines.join('\n');
}

const blockPattern = () => new RegExp(`^${BEGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n[\\s\\S]*?^${END}$`, 'm');
export function embedExtraBlock(html, block) {
  if (!blockPattern().test(html)) throw new Error('index.html has no extra-data block to write into');
  return html.replace(blockPattern(), () => block);
}

function walkPdfs(dir, found = []) {
  if (!fs.existsSync(dir)) return found;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkPdfs(p, found); else if (/\.pdf$/i.test(e.name)) found.push(p);
  }
  return found;
}

// Everything that can be wrong, as sentences. An empty list means the manifests, the files under extra/ and index.html agree.
export function checkExtra({ root = ROOT, html, manifests }) {
  const problems = [];
  const listed = new Set();
  for (const m of manifests) {
    if (!EXTRA_SUBJECTS.includes(m.subject)) { problems.push(`manifest for "${m.subject}": not a subject of this site`); continue; }
    const cats = new Set();
    for (const g of m.groups) {
      for (const c of g.categories) {
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.id) || cats.has(c.id)) problems.push(`${m.subject}: category id "${c.id}" is not a plain, unused id`);
        cats.add(c.id);
        const titles = new Set();
        for (const f of c.files) {
          const where = f.path || f.title;
          if (!EXTRA_KIND_IDS.includes(f.kind)) problems.push(`${where}: kind "${f.kind}" is not one of ${EXTRA_KIND_IDS.join(', ')}`);
          if (titles.has(`${f.title}|${f.kind}`)) problems.push(`${where}: "${f.title}" with kind ${f.kind} is listed twice in ${c.id}`);
          titles.add(`${f.title}|${f.kind}`);
          if (typeof f.path !== 'string' || !f.path.startsWith(`extra/${m.subject}/${c.id}/`)) { problems.push(`${where}: the path is not under extra/${m.subject}/${c.id}/`); continue; }
          if (listed.has(f.path)) problems.push(`${f.path}: used by two entries`);
          listed.add(f.path);
          const abs = path.join(root, f.path);
          if (!fs.existsSync(abs)) { problems.push(`${f.path}: the file is missing`); continue; }
          const bytes = fs.readFileSync(abs);
          if (bytes.length !== f.bytes || sha256(bytes) !== f.sha256) problems.push(`${f.path}: the file has changed since it was recorded (size or checksum differs)`);
          if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') problems.push(`${f.path}: does not start like a PDF`);
        }
      }
    }
  }
  for (const abs of walkPdfs(path.join(root, 'extra'))) {
    const rel = posix(path.relative(root, abs));
    if (!listed.has(rel)) problems.push(`${rel}: a PDF that is not in any manifest`);
  }
  const covers = new Map();
  for (const f of manifests.flatMap(filesOf)) {
    if (typeof f.path !== 'string') continue;
    const cover = coverOf(f);
    if (covers.has(cover) && covers.get(cover) !== f.path) problems.push(`${f.path}: has the same file name as ${covers.get(cover)}, so they would share a picture`);
    covers.set(cover, f.path);
    if (!fs.existsSync(path.join(root, cover))) problems.push(`${cover}: the picture of a PDF's first page is missing (run node tools/build-extra.mjs covers)`);
  }
  if (html !== undefined) {
    let expected;
    try { expected = renderExtraBlock(manifests); } catch (err) { expected = null; }
    const found = blockPattern().exec(html);
    if (!found) problems.push('index.html has no extra-data block');
    else if (found[0] !== expected) problems.push('the list in index.html is out of date: run node tools/build-extra.mjs, then node tools/build-owner.mjs');
  }
  return problems;
}

// The picture on a PDF's card: covers/extra/<PDF name>.jpg, its first page.
export const coverOf = (f) => `covers/extra/${path.posix.basename(f.path, '.pdf')}.jpg`;

// Draws the first page of every PDF that has no picture yet (all of them with force), and deletes the pictures of PDFs that are gone.
export function drawCovers({ root = ROOT, manifests = readManifests(root), force = false } = {}) {
  const dir = path.join(root, 'covers', 'extra');
  fs.mkdirSync(dir, { recursive: true });
  const files = manifests.flatMap(filesOf);
  const wanted = new Set(files.map(coverOf));
  for (const n of fs.readdirSync(dir)) if (!wanted.has(`covers/extra/${n}`)) fs.unlinkSync(path.join(dir, n));
  let drawn = 0;
  for (const f of files) {
    const out = path.join(root, coverOf(f));
    if (!force && fs.existsSync(out)) continue;
    const run = spawnSync('pdftoppm', ['-jpeg', '-singlefile', '-f', '1', '-l', '1', '-scale-to-x', '320', '-scale-to-y', '-1', '-jpegopt', 'quality=80', path.join(root, f.path), out.replace(/\.jpg$/, '')], { encoding: 'utf8' });
    if (run.error) throw new Error('pdftoppm (poppler-utils) is needed to draw the pictures');
    if (run.status !== 0 || !fs.existsSync(out)) throw new Error(`pdftoppm could not draw ${f.path}: ${(run.stderr || '').trim()}`);
    drawn += 1;
  }
  return drawn;
}

function pageCount(file) {
  const run = spawnSync('pdfinfo', [file], { encoding: 'utf8' });
  if (run.error) throw new Error('pdfinfo (poppler-utils) is needed to count pages');
  const m = /^Pages:\s+(\d+)/m.exec(run.stdout || '');
  if (run.status !== 0 || !m) throw new Error(`pdfinfo could not read ${file}: ${(run.stderr || '').trim()}`);
  return Number(m[1]);
}

// Copies the PDFs a manifest names out of `source` into extra/ and fills in each entry's path, pages, bytes and sha256.
export function addFiles({ root = ROOT, subject, source }) {
  const file = path.join(MANIFEST_DIR(root), `${subject}.json`);
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (manifest.subject !== subject) throw new Error(`${file} is for "${manifest.subject}", not "${subject}"`);
  const taken = new Set();
  const hashes = new Set();
  const used = new Set();
  for (const g of manifest.groups) {
    for (const c of g.categories) {
      for (const f of c.files) {
        if (!EXTRA_KIND_IDS.includes(f.kind)) throw new Error(`${f.title}: kind "${f.kind}" is not one of ${EXTRA_KIND_IDS.join(', ')}`);
        const from = path.join(source, f.from);
        if (!fs.existsSync(from)) throw new Error(`${f.from}: not found in ${source}`);
        const bytes = fs.readFileSync(from);
        if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error(`${f.from}: does not start like a PDF`);
        const slug = slugOf(f.title);
        if (!slug) throw new Error(`${f.title}: the title gives no file name`);
        const rel = `extra/${subject}/${c.id}/${slug}-${f.kind}.pdf`;
        if (taken.has(rel)) throw new Error(`${rel}: two entries would be written there`);
        taken.add(rel);
        used.add(posix(f.from));
        const dest = path.join(root, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, bytes);
        const sum = sha256(bytes);
        hashes.add(sum);
        if (sha256(fs.readFileSync(dest)) !== sum) throw new Error(`${rel}: the copy differs from the original`);
        Object.assign(f, { path: rel, pages: pageCount(dest), bytes: bytes.length, sha256: sum });
      }
    }
  }
  for (const s of manifest.skipped || []) {
    const from = path.join(source, s.from);
    if (!fs.existsSync(from)) throw new Error(`${s.from}: skipped, but not found in ${source}`);
    if (!hashes.has(sha256(fs.readFileSync(from)))) throw new Error(`${s.from}: said to be a copy of another file, but no listed file is identical to it`);
    used.add(posix(s.from));
  }
  const left = walkPdfs(source).map((p) => posix(path.relative(source, p))).filter((p) => !used.has(p));
  if (left.length) throw new Error(`these PDFs in the folder are in no category (add them to the manifest, or list them under "skipped"):\n  ${left.join('\n  ')}`);
  fs.writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
  return { files: taken.size, skipped: (manifest.skipped || []).length };
}

function embed(root = ROOT) {
  const htmlPath = path.join(root, 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const next = embedExtraBlock(html, renderExtraBlock(readManifests(root)));
  if (next !== html) fs.writeFileSync(htmlPath, next);
  return next !== html;
}

function main(argv) {
  if (argv[0] === 'add') {
    const [, subject, source] = argv;
    if (!EXTRA_SUBJECTS.includes(subject) || !source) { console.error('usage: node tools/build-extra.mjs add <maths|physics|mechanics> "<folder of PDFs>"'); return 2; }
    const r = addFiles({ subject, source: path.resolve(source) });
    console.log(`copied ${r.files} PDFs into extra/${subject}/ (${r.skipped} left out as copies)`);
    console.log(`drew ${drawCovers()} pictures into covers/extra/`);
    console.log(embed() ? 'index.html updated. Now run: node tools/build-owner.mjs' : 'index.html already had this list.');
    return 0;
  }
  if (argv[0] === 'covers') { console.log(`drew ${drawCovers({ force: argv.includes('--force') })} pictures into covers/extra/`); return 0; }
  if (argv.includes('--check')) {
    const problems = checkExtra({ html: fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), manifests: readManifests(ROOT) });
    if (problems.length) { console.error(problems.map((p) => `- ${p}`).join('\n')); return 1; }
    console.log('Extra Questions: the PDFs, the manifests and index.html agree.');
    return 0;
  }
  console.log(embed() ? 'index.html updated. Now run: node tools/build-owner.mjs' : 'index.html already had this list.');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exitCode = 1; }
}
