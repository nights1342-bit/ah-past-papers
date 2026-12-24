// Checks the install-on-a-phone and offline parts without a browser: the list of files to save, the texts, the service worker's
// range and routing helpers, the manifest and icons, and that the page and sw.js agree on the cache name.
// Run with:  node tests/offline.test.mjs
// It reads the offline.js section, QUESTION_PICTURES, MARKING_PICTURES and FORMULA_PDFS straight out of index.html, so it tests what the page really runs.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const lines = html.split('\n');
const start = lines.findIndex((l) => l.startsWith('// ---- site/src/offline.js'));
assert.ok(start >= 0, 'offline.js section not found');
let end = lines.findIndex((l, i) => i > start && l.startsWith('// ---- site/src/'));
if (end < 0) end = lines.length;
const picturesLine = lines.find((l) => l.startsWith('const QUESTION_PICTURES = '));
assert.ok(picturesLine, 'QUESTION_PICTURES not found');
const markingLine = lines.find((l) => l.startsWith('const MARKING_PICTURES = '));
assert.ok(markingLine, 'MARKING_PICTURES not found');
const styleBlock = /const STYLE_QUESTIONS = \{\n[\s\S]*?\n\};/.exec(html);
assert.ok(styleBlock, 'STYLE_QUESTIONS not found');
const hardBlock = /const HARD_QUESTIONS = \{\n[\s\S]*?\n\};/.exec(html);
assert.ok(hardBlock, 'HARD_QUESTIONS not found');
const formulaBlock = /const FORMULA_PDFS = \{[\s\S]*?\n\};/.exec(html);
assert.ok(formulaBlock, 'FORMULA_PDFS not found');
const ctx = vm.createContext({ console });
vm.runInContext([lines.slice(start, end).join('\n'), picturesLine, markingLine, styleBlock[0], hardBlock[0], formulaBlock[0],
  'globalThis.api = { OFFLINE_VERSION, OFFLINE_APPROX_BYTES, OFFLINE_PARALLEL, offlineCacheName, stripFile, offlineFiles, megabytes, offlineView, installAdvice, QUESTION_PICTURES, MARKING_PICTURES, STYLE_QUESTIONS, HARD_QUESTIONS, FORMULA_PDFS };'].join('\n'), ctx);
const api = ctx.api;
const sw = createRequire(import.meta.url)(path.join(root, 'sw.js'));

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };
const exists = (rel) => fs.existsSync(path.join(root, rel));

test('the list to save is every strip in q/, m/, style/ and hard/ and every formula PDF, once each, and each file exists', () => {
  const files = api.offlineFiles(api.QUESTION_PICTURES, api.FORMULA_PDFS, api.MARKING_PICTURES, api.STYLE_QUESTIONS, api.HARD_QUESTIONS);
  assert.equal(new Set(files).size, files.length, 'no repeats');
  for (const f of files) assert.ok(exists(f), `${f} is missing from the repository`);
  const folder = (name) => fs.readdirSync(path.join(root, name)).map((f) => `${name}/${f}`);
  const onDisk = [...folder('q'), ...folder('m'), ...folder('style'), ...folder('hard'), ...folder('formulae')].sort();
  assert.deepEqual([...files].sort(), onDisk, 'the list and the five folders agree exactly');
  assert.ok(files.some((f) => f.startsWith('m/')), 'the marking strips are on the list');
});

test('stripFile gives the same address the page uses for a picture', () => {
  assert.equal(api.stripFile('maths-2007', 1, 0), 'q/maths-2007.webp');
  assert.equal(api.stripFile('physics-2023', 10, 9), 'q/physics-2023-10.webp');
  assert.equal(api.stripFile('maths-2024-p1', 1, 0, 'm/'), 'm/maths-2024-p1.webp');
  assert.equal(api.stripFile('maths-2019', 3, 2, 'm/'), 'm/maths-2019-3.webp');
  assert.ok(/stripAddress = \(paperId, part\) => \(isOwnPaper\(paperId\) \? [^:]+ : stripFile\(paperId, QUESTION_PICTURES\[paperId\]\.parts, part\)/.test(html), 'stripAddress must go through stripFile');
});

test('offlineFiles ignores broken entries instead of listing them', () => {
  assert.deepEqual(Array.from(api.offlineFiles({ a: { parts: 0 }, b: { parts: 'x' }, c: null, d: { parts: 2 } }, { m: [{ path: 'formulae/x.pdf' }, { title: 'no path' }, null], n: 'bad' }, { e: { parts: 1 }, f: { parts: 99 } })),
    ['q/d-1.webp', 'q/d-2.webp', 'm/e.webp', 'formulae/x.pdf']);
  assert.deepEqual(Array.from(api.offlineFiles(null, null)), []);
  assert.deepEqual(Array.from(api.offlineFiles({ a: { parts: 1 } }, null)), ['q/a.webp'], 'the marking list is optional');
});

test('the size written in the page is close to the real size of q/, m/, style/ and formulae/, which every student saves', () => {
  let real = 0;
  for (const dir of ['q', 'm', 'style', 'formulae']) for (const f of fs.readdirSync(path.join(root, dir))) real += fs.statSync(path.join(root, dir, f)).size;
  const off = Math.abs(real - api.OFFLINE_APPROX_BYTES) / real;
  assert.ok(off < 0.05, `OFFLINE_APPROX_BYTES is ${api.OFFLINE_APPROX_BYTES} but the files add up to ${real}`);
});

test('the page and sw.js use the same media cache name', () => {
  assert.equal(api.offlineCacheName(), sw.MEDIA_CACHE);
  assert.equal(api.offlineCacheName(7), 'ah-media-v7');
  assert.ok(sw.MEDIA_FOLDERS.includes('q/') && sw.MEDIA_FOLDERS.includes('m/') && sw.MEDIA_FOLDERS.includes('style/') && sw.MEDIA_FOLDERS.includes('hard/') && sw.MEDIA_FOLDERS.includes('formulae/'));
});

test('offlineView: each state says the right thing and offers the right buttons', () => {
  const idle0 = api.offlineView({ phase: 'idle', total: 218, have: 0, bytes: 0 });
  assert.ok(idle0.text.startsWith('Nothing saved yet'));
  assert.equal(idle0.save, 'Save for offline use');
  assert.equal(idle0.remove, false);
  const part = api.offlineView({ phase: 'idle', total: 218, have: 40, bytes: 0 });
  assert.equal(part.text, '40 of 218 files are saved.');
  assert.equal(part.save, 'Continue saving');
  assert.equal(part.remove, true);
  const full = api.offlineView({ phase: 'idle', total: 218, have: 218, bytes: 0 });
  assert.ok(full.text.startsWith('Saved on this device: all 218 files'));
  assert.equal(full.save, '');
  assert.equal(full.remove, true);
  const busy = api.offlineView({ phase: 'saving', total: 218, have: 109, bytes: 24_000_000 });
  assert.equal(busy.percent, 50);
  assert.equal(busy.showBar, true);
  assert.equal(busy.stop, true);
  assert.equal(busy.save, '');
  assert.ok(busy.text.includes('109 of 218') && busy.text.includes('24 MB'));
  const err = api.offlineView({ phase: 'error', total: 218, have: 12, bytes: 0, message: 'This device has no room left for the pictures.' });
  assert.ok(err.text.includes('no room left') && err.text.includes('12 of 218'));
  assert.equal(err.save, 'Continue saving');
  assert.equal(api.offlineView({ phase: 'checking', total: 218, have: 0 }).save, '');
  assert.equal(api.offlineView({ phase: 'idle', total: 0, have: 0 }).save, '');
});

test('offlineView clamps nonsense counts', () => {
  assert.equal(api.offlineView({ phase: 'idle', total: 10, have: 99 }).text.startsWith('Saved on this device'), true);
  assert.equal(api.offlineView({ phase: 'saving', total: 10, have: -4, bytes: NaN }).percent, 0);
  assert.equal(api.megabytes(48138462), '48 MB');
  assert.equal(api.megabytes(2_500_000), '2.5 MB');
  assert.equal(api.megabytes(undefined), '0.0 MB');
});

test('installAdvice: installed, prompt, iOS and other browsers each get their own words', () => {
  assert.equal(api.installAdvice({ standalone: true, canPrompt: true, ios: true }).kind, 'installed');
  assert.equal(api.installAdvice({ standalone: false, canPrompt: true, ios: false }).kind, 'prompt');
  assert.ok(api.installAdvice({ standalone: false, canPrompt: false, ios: true }).text.includes('Share'));
  assert.equal(api.installAdvice({ standalone: false, canPrompt: false, ios: false }).kind, 'menu');
});

test('parseRange reads one byte range and rejects the rest', () => {
  assert.deepEqual(sw.parseRange('bytes=0-99', 1000), { start: 0, end: 99 });
  assert.deepEqual(sw.parseRange('bytes=900-', 1000), { start: 900, end: 999 });
  assert.deepEqual(sw.parseRange('bytes=900-5000', 1000), { start: 900, end: 999 });
  assert.deepEqual(sw.parseRange('bytes=-100', 1000), { start: 900, end: 999 });
  assert.deepEqual(sw.parseRange('bytes=-5000', 1000), { start: 0, end: 999 });
  assert.equal(sw.parseRange('bytes=1000-', 1000), 'unsatisfiable');
  assert.equal(sw.parseRange('bytes=50-10', 1000), 'unsatisfiable');
  assert.equal(sw.parseRange('bytes=-0', 1000), 'unsatisfiable');
  for (const odd of [null, undefined, '', 'bytes=-', 'items=0-5', 'bytes=0-5,10-20', 'bytes=a-b']) assert.equal(sw.parseRange(odd, 1000), null, String(odd));
  assert.equal(sw.parseRange('bytes=0-5', -1), null);
});

test('the service worker routes pictures and PDFs to the media cache, the page to the page, and everything else to the network', () => {
  const scope = 'https://example.github.io/ah-past-papers/';
  const rel = (u) => sw.pathInScope(u, scope);
  assert.equal(rel(scope), '');
  assert.equal(rel(`${scope}index.html`), 'index.html');
  assert.equal(rel(`${scope}q/maths-2007.webp`), 'q/maths-2007.webp');
  assert.equal(rel(`${scope}formulae/maths-formulae-list.pdf?x=1`), 'formulae/maths-formulae-list.pdf');
  assert.equal(rel('https://example.github.io/other/q/a.webp'), null, 'another folder on the same host');
  assert.equal(rel('https://www.sqa.org.uk/ah-past-papers/q/a.webp'), null, 'another host');
  assert.equal(rel('not an address'), null);
  assert.equal(sw.isMediaPath('q/maths-2007.webp'), true);
  assert.equal(sw.isMediaPath('formulae/x.pdf'), true);
  assert.equal(sw.isMediaPath('m/maths-2024-p1.webp'), true);
  assert.equal(sw.isMediaPath('vendor/pdfjs-6.5.438/pdf.min.mjs'), true, 'the PDF reader\'s library is kept after its first use, so reading a PDF works offline too');
  assert.equal(sw.isMediaPath('vendor/'), false);
  assert.equal(sw.isMediaPath('q/'), false);
  assert.equal(sw.isMediaPath('tests/offline.test.mjs'), false);
  assert.equal(sw.isMediaPath(null), false);
  assert.equal(sw.isPagePath(''), true);
  assert.equal(sw.isPagePath('index.html'), true);
  assert.equal(sw.isPagePath('formulae/x.pdf'), false, 'a PDF opened in a frame is a navigation but is not the page');
  assert.equal(sw.isPagePath('worker/index.js'), false);
  assert.equal(sw.isShellFile('manifest.webmanifest'), true);
  assert.equal(sw.isShellFile('sw.js'), false, 'the worker itself is never served from its own cache');
});

test('only whole successful answers are kept', () => {
  assert.equal(sw.keepable({ status: 200, type: 'basic' }), true);
  assert.equal(sw.keepable({ status: 206, type: 'basic' }), false);
  assert.equal(sw.keepable({ status: 404, type: 'basic' }), false);
  assert.equal(sw.keepable({ status: 200, type: 'opaque' }), false);
  assert.equal(sw.keepable(null), false);
});

test('the manifest is valid and every icon it names exists with the size it claims', () => {
  const m = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.ok(m.name && m.short_name && m.short_name.length <= 12);
  assert.match(m.theme_color, /^#[0-9a-f]{6}$/i);
  const purposes = new Set();
  for (const icon of m.icons) {
    const file = path.join(root, icon.src);
    assert.ok(fs.existsSync(file), `${icon.src} is missing`);
    const buf = fs.readFileSync(file);
    assert.equal(buf.subarray(1, 4).toString('latin1'), 'PNG', `${icon.src} is not a PNG`);
    const [w, h] = [buf.readUInt32BE(16), buf.readUInt32BE(20)];
    assert.equal(`${w}x${h}`, icon.sizes, `${icon.src} is ${w}x${h}`);
    purposes.add(icon.purpose);
  }
  assert.ok(purposes.has('any') && purposes.has('maskable'));
  assert.ok(m.icons.some((i) => i.sizes === '192x192') && m.icons.some((i) => i.sizes === '512x512'));
  assert.ok(exists('icons/apple-touch-icon.png'));
});

test('the page links the manifest and icon, and every file the worker saves at install exists', () => {
  assert.ok(html.includes('<link rel="manifest" href="manifest.webmanifest">'));
  assert.ok(html.includes('<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">'));
  for (const f of sw.SHELL_FILES) assert.ok(exists(f), `${f} is missing`);
  assert.ok(html.includes("register('sw.js', { scope: './' })"));
});

// This used to insist on "no site name or brand text". The site now has a name that lives in one place (SITE in index.html), so the
// manifest only has to agree with it; tests/site.test.mjs covers the whole set of places the name is written.
const { evaluateSite } = await import('../tools/site-config.mjs');
test('the manifest name and short name are the ones SITE gives', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  const derived = evaluateSite(html);
  assert.equal(manifest.name, derived.label);
  assert.equal(manifest.short_name, derived.short);
});

console.log(`\n${passed} checks passed`);
