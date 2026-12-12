// Sets the site's name in every place it has to be written down.
//
//   node tools/site-config.mjs                          show the current name and whether every file agrees
//   node tools/site-config.mjs --name "The Name"        set the name (and the short name to the same, unless --short is given)
//   node tools/site-config.mjs --name "The Name" --short "Short"   also set the short name (the label under the phone home screen icon;
//                                                       phones cut it off after about 12 characters)
//   node tools/site-config.mjs --descriptor "..."       change the plain description that stands in for the name
//   node tools/site-config.mjs --blank                  no name at all: no brand in the header, the descriptor is used everywhere
//   node tools/site-config.mjs --check                  exit with an error if a file disagrees (tests/site.test.mjs runs the same check)
//
// index.html holds the one real setting, the SITE constant in its siteConfig.js section. The page title, the phone home screen label and the
// link-preview tags in its <head>, and manifest.webmanifest, are plain text that cannot read that constant, so this script writes them.
// The derived texts (title, label, short label) come from the page's own functions, so there is no second copy of the rules here.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { writeOwnerFiles } from './build-owner.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTML = path.join(root, 'index.html');
const MANIFEST = path.join(root, 'manifest.webmanifest');
const SITE_BLOCK = /const SITE = \{[\s\S]*?\n\};/;

const quote = (v) => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const escapeHtml = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function siteSection(html) {
  const start = html.indexOf('// ---- site/src/siteConfig.js');
  if (start < 0) throw new Error('index.html has no siteConfig.js section');
  const end = html.indexOf('// ---- site/src/', start + 10);
  return html.slice(start, end < 0 ? html.length : end);
}

// What the page's own code makes of the SITE constant in `html`.
export function evaluateSite(html) {
  const ctx = vm.createContext({});
  vm.runInContext(`${siteSection(html)}\nglobalThis.out = JSON.stringify({ site: SITE, title: pageTitle(''), label: siteLabel(), short: siteShortLabel(), brand: siteBrand() });`, ctx);
  return JSON.parse(ctx.out);
}

export function withSite(html, { name, shortName, descriptor }) {
  if (!SITE_BLOCK.test(html)) throw new Error('could not find the SITE constant in index.html');
  return html.replace(SITE_BLOCK, `const SITE = {\n  name: ${quote(name)},\n  shortName: ${quote(shortName)},\n  descriptor: ${quote(descriptor)},\n};`);
}

const HEAD_RULES = (d) => [
  [/<title>[^<]*<\/title>/, `<title>${escapeHtml(d.title)}</title>`],
  [/<meta name="apple-mobile-web-app-title" content="[^"]*">/, `<meta name="apple-mobile-web-app-title" content="${escapeHtml(d.short)}">`],
  [/<meta property="og:site_name" content="[^"]*">/, `<meta property="og:site_name" content="${escapeHtml(d.label)}">`],
  [/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${escapeHtml(d.title)}">`],
];
export function withHead(html, derived) {
  let out = html;
  for (const [pattern, replacement] of HEAD_RULES(derived)) {
    if (!pattern.test(out)) throw new Error(`index.html is missing ${replacement.slice(0, 40)}…`);
    out = out.replace(pattern, replacement);
  }
  return out;
}

const jsonString = (v) => JSON.stringify(String(v));
export function withManifest(text, derived) {
  let out = text;
  for (const [field, value] of [['name', derived.label], ['short_name', derived.short]]) {
    const pattern = new RegExp(`("${field}":\\s*)"(?:[^"\\\\]|\\\\.)*"`);
    if (!pattern.test(out)) throw new Error(`manifest.webmanifest has no "${field}"`);
    out = out.replace(pattern, (_m, lead) => `${lead}${jsonString(value)}`);
  }
  return out;
}

// The ways the plain files disagree with the SITE constant, as sentences. Empty when everything is in step.
export function syncProblems(html, manifestText) {
  const d = evaluateSite(html);
  const problems = [];
  let want = withHead(html, d);
  if (want !== html) problems.push('the <title>, the home screen label or the link-preview tags in index.html do not match SITE');
  want = withManifest(manifestText, d);
  if (want !== manifestText) problems.push('manifest.webmanifest does not match SITE (name or short_name)');
  const manifest = JSON.parse(manifestText);
  if (manifest.name !== d.label || manifest.short_name !== d.short) problems.push(`manifest.webmanifest says "${manifest.name}" / "${manifest.short_name}" but SITE gives "${d.label}" / "${d.short}"`);
  return problems;
}

export function applyAll({ name, shortName, descriptor } = {}) {
  let html = fs.readFileSync(HTML, 'utf8');
  const current = evaluateSite(html).site;
  const next = { name: name ?? current.name, shortName: shortName ?? (name !== undefined ? name : current.shortName), descriptor: descriptor ?? current.descriptor };
  html = withSite(html, next);
  const derived = evaluateSite(html);
  html = withHead(html, derived);
  const manifest = withManifest(fs.readFileSync(MANIFEST, 'utf8'), derived);
  fs.writeFileSync(HTML, html);
  fs.writeFileSync(MANIFEST, manifest);
  return derived;
}

function main(argv) {
  const args = argv.slice(2);
  const take = (flag) => { const i = args.indexOf(flag); if (i < 0) return undefined; const v = args[i + 1]; if (v === undefined || v.startsWith('--')) throw new Error(`${flag} needs a value`); return v; };
  const html = fs.readFileSync(HTML, 'utf8');
  const manifest = fs.readFileSync(MANIFEST, 'utf8');
  if (args.includes('--check')) {
    const problems = syncProblems(html, manifest);
    if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
    console.log('every file agrees with SITE');
    return;
  }
  const changes = {};
  if (args.includes('--blank')) { changes.name = ''; changes.shortName = ''; }
  if (take('--name') !== undefined) changes.name = take('--name');
  if (take('--short') !== undefined) changes.shortName = take('--short');
  if (take('--descriptor') !== undefined) changes.descriptor = take('--descriptor');
  if (Object.keys(changes).length) {
    const d = applyAll(changes);
    console.log('updated index.html and manifest.webmanifest');
    writeOwnerFiles((line) => console.log(line)); // the owner copy is made from index.html, so it follows
    if (d.short.length > 12) console.log(`note: "${d.short}" is ${d.short.length} characters; a phone home screen shows about 12, so give a shorter one with --short`);
  }
  const d = evaluateSite(fs.readFileSync(HTML, 'utf8'));
  console.log(`name:        ${d.site.name === '' ? '(blank: no brand text)' : d.site.name}`);
  console.log(`short name:  ${d.short}`);
  console.log(`descriptor:  ${d.site.descriptor}`);
  console.log(`tab title:   ${d.title}`);
  const problems = syncProblems(fs.readFileSync(HTML, 'utf8'), fs.readFileSync(MANIFEST, 'utf8'));
  console.log(problems.length ? `OUT OF STEP:\n  ${problems.join('\n  ')}` : 'every file agrees with SITE');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv); } catch (e) { console.error(`error: ${e.message}`); process.exit(1); }
}
