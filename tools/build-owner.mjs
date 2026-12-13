// Writes the owner copy of the site from index.html.
//
//   node tools/build-owner.mjs           write owner.html and owner.webmanifest next to index.html
//   node tools/build-owner.mjs --check   exit with an error if either file is missing or out of date (tests/variants.test.mjs runs the same check)
//
// index.html is the student copy and the only file that is edited by hand. owner.html is the same page with the one word SITE_VARIANT
// changed from 'student' to 'owner' (which switches the owner-only marker on, see the ownerMarker.js section), a few head tags changed so
// the owner copy is not mistaken for the student one, its own purple app icon (the owner-* files in icons/, made by tools/make-icons.py)
// and its own web app manifest. Run this again after every change to index.html, or the test fails.
//
// What this does NOT do: it does not make owner.html secret. Both files are on the same public website, and the page's code is public
// either way. What keeps students out of the marker is the Worker, which checks the login on every request (worker/README.md).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const FILES = {
  student: path.join(root, 'index.html'),
  manifest: path.join(root, 'manifest.webmanifest'),
  owner: path.join(root, 'owner.html'),
  ownerManifest: path.join(root, 'owner.webmanifest'),
};

const VARIANT_LINE = "const SITE_VARIANT = 'student';";
// Every place the page names one of the student icon files: four head links, the header logo and the entry-password card.
// The owner copy names the purple owner-* twin of each one instead.
const ICON_FILE = /icons\/(favicon\.ico|favicon-32\.png|favicon-16\.png|apple-touch-icon\.png|icon-192\.png)/g;
export const ICON_REFERENCES = 6;
const escapeHtml = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Replaces exactly one match of `pattern`, or throws, so a change to index.html that this script no longer understands is noticed.
function replaceOnce(text, pattern, replacement, what) {
  const found = text.match(pattern);
  if (!found) throw new Error(`index.html has no ${what}`);
  if (text.indexOf(found[0]) !== text.lastIndexOf(found[0])) throw new Error(`index.html has more than one ${what}`);
  return text.replace(found[0], () => replacement(found));
}

export function ownerHtml(html) {
  let out = html;
  out = replaceOnce(out, /const SITE_VARIANT = 'student';/, () => "const SITE_VARIANT = 'owner';", VARIANT_LINE);
  out = replaceOnce(out, /<title>([^<]*)<\/title>/, (m) => `<title>${m[1]} · Owner</title>`, '<title>');
  out = replaceOnce(out, /<meta name="apple-mobile-web-app-title" content="([^"]*)">/, (m) => `<meta name="apple-mobile-web-app-title" content="${escapeHtml(`${m[1]} Owner`)}">`, 'apple-mobile-web-app-title tag');
  out = replaceOnce(out, /<link rel="manifest" href="manifest\.webmanifest">/, () => '<link rel="manifest" href="owner.webmanifest">', 'manifest link');
  out = replaceOnce(out, /(<meta name="viewport"[^>]*>)/, (m) => `${m[1]}\n<meta name="robots" content="noindex, nofollow">`, 'viewport tag');
  const found = out.match(ICON_FILE) || [];
  if (found.length !== ICON_REFERENCES) throw new Error(`index.html names ${found.length} icon files, expected ${ICON_REFERENCES}`);
  out = out.replace(ICON_FILE, (_all, file) => `icons/owner-${file}`);
  return out;
}

export function ownerManifest(manifestText) {
  const m = JSON.parse(manifestText);
  const icons = (m.icons || []).map((icon) => {
    if (!/^icons\/icon-[^/]+\.png$/.test(icon.src)) throw new Error(`manifest.webmanifest has an icon this script does not know: ${icon.src}`);
    return { ...icon, src: icon.src.replace('icons/icon-', 'icons/owner-icon-') };
  });
  const next = { ...m, name: `${m.name} Owner`, short_name: `${m.short_name} Owner`.slice(0, 12), start_url: 'owner.html', id: 'owner.html', icons };
  return `${JSON.stringify(next, null, 2)}\n`;
}

export function expected() {
  return {
    [FILES.owner]: ownerHtml(fs.readFileSync(FILES.student, 'utf8')),
    [FILES.ownerManifest]: ownerManifest(fs.readFileSync(FILES.manifest, 'utf8')),
  };
}

// The names of the files that differ from what index.html would produce (all of them when a file is missing).
export function staleFiles() {
  const stale = [];
  for (const [file, text] of Object.entries(expected())) {
    let have = null;
    try { have = fs.readFileSync(file, 'utf8'); } catch { have = null; }
    if (have !== text) stale.push(path.basename(file));
  }
  return stale;
}

// Writes both files and says what it wrote.
export function writeOwnerFiles(log = console.log) {
  for (const [file, text] of Object.entries(expected())) {
    fs.writeFileSync(file, text);
    log(`wrote ${path.relative(root, file)} (${text.length.toLocaleString('en-GB')} characters)`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  if (process.argv.includes('--check')) {
    const stale = staleFiles();
    if (stale.length) { console.error(`Out of date or missing: ${stale.join(', ')}. Run: node tools/build-owner.mjs`); process.exit(1); }
    console.log('owner.html and owner.webmanifest are up to date.');
  } else {
    writeOwnerFiles();
  }
}
