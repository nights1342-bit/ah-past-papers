// Renders a thumbnail of each past paper's own front cover (its PDF's own first page), so the past-papers shelf shows
// the real paper instead of a plain subject colour. Only papers missing a covers/<id>.jpg are fetched, so a re-run
// after a host comes back up, or after a new paper is added, is cheap and does not re-download what already worked.
//
//   node tools/build-covers.mjs            render any paper missing its cover, then update index.html's own DATA
//   node tools/build-covers.mjs --force    re-render every paper's cover, even one already cached
//
// A paper whose PDF cannot be fetched or rasterised (a dead link, a host down for maintenance, a file that is not
// really a PDF) is skipped and reported at the end; its book keeps no coverPath, so it falls back to the plain
// subject-coloured cover index.html already draws. Needs pdftoppm (poppler-utils) on PATH and network access to
// each paper's own host.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readSiteData, withSiteData } from './site-data.mjs';

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(root, 'index.html');
const COVERS_DIR = path.join(root, 'covers');

// Google Drive's file-view address does not serve the file itself; this is the same file as a direct download.
function downloadUrl(paperUrl) {
  const u = new URL(paperUrl);
  if (u.hostname === 'drive.google.com') {
    const m = u.pathname.match(/\/file\/d\/([^/]+)/);
    if (m) return `https://drive.google.com/uc?export=download&id=${m[1]}`;
  }
  return paperUrl;
}

// Node's own fetch does not pick up the HTTPS_PROXY this environment needs, so this shells out to curl, which does.
// The egress proxy can answer a burst of requests with a transient 429/503 of its own; one retry after a short pause
// tells that apart from a host that is genuinely down.
async function fetchPdfOnce(url, tmpFile) {
  const { stdout } = await run('curl', ['-sL', '--max-time', '30', '-w', '%{http_code}', '-o', tmpFile, url]);
  const status = Number(stdout.trim());
  if (status !== 200) { fs.rmSync(tmpFile, { force: true }); throw new Error(`HTTP ${status || 'no response'}`); }
  const head = Buffer.alloc(4);
  const fd = fs.openSync(tmpFile, 'r');
  try { fs.readSync(fd, head, 0, 4, 0); } finally { fs.closeSync(fd); }
  if (head.toString('latin1') !== '%PDF') { fs.rmSync(tmpFile, { force: true }); throw new Error('not a PDF (host likely returned an error or maintenance page)'); }
}
async function fetchPdf(url, tmpFile) {
  try {
    await fetchPdfOnce(url, tmpFile);
  } catch (err) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      await fetchPdfOnce(url, tmpFile);
    } catch {
      throw err;
    }
  }
}

// Page 1 of the PDF, as a JPEG about 480px wide, saved straight to its final path. pdftoppm pads the page number in
// its output name to the source PDF's own page count (01, 001, ...), not always "-1", so this finds whatever it wrote.
async function renderCover(tmpPdf, outFile) {
  const tmpPrefix = `${outFile}.tmp`;
  try {
    await run('pdftoppm', ['-jpeg', '-f', '1', '-l', '1', '-scale-to-x', '480', '-scale-to-y', '-1', '-r', '150', '-jpegopt', 'quality=82', tmpPdf, tmpPrefix]);
    const dir = path.dirname(tmpPrefix);
    const base = path.basename(tmpPrefix);
    const produced = fs.readdirSync(dir).find((f) => f.startsWith(`${base}-`) && f.endsWith('.jpg'));
    if (!produced) throw new Error('pdftoppm produced no output file');
    fs.renameSync(path.join(dir, produced), outFile);
  } finally {
    fs.rmSync(tmpPdf, { force: true });
    for (const f of fs.readdirSync(path.dirname(tmpPrefix))) {
      if (f.startsWith(`${path.basename(tmpPrefix)}-`) && f.endsWith('.jpg')) fs.rmSync(path.join(path.dirname(tmpPrefix), f), { force: true });
    }
  }
}

// The addresses to try for one paper: the one its cover opens, then the second copies the data lists, so a host that is down does not
// leave the paper without its cover.
const coverSources = (p) => [p.paperUrl, ...(p.extraLinks || []).filter((e) => /^Papers? (1 )?copy$/.test(e.label)).map((e) => e.url)];

async function main() {
  const force = process.argv.includes('--force');
  fs.mkdirSync(COVERS_DIR, { recursive: true });
  const html = fs.readFileSync(INDEX, 'utf8');
  const data = readSiteData(html);

  let rendered = 0;
  let cached = 0;
  const failed = [];
  for (const p of data.papers) {
    const coverPath = `covers/${p.id}.jpg`;
    const outFile = path.join(root, coverPath);
    if (!force && fs.existsSync(outFile)) {
      p.coverPath = coverPath;
      cached++;
      continue;
    }
    try {
      const tmpPdf = `${outFile}.src.pdf`;
      let problem = null;
      for (const url of coverSources(p)) {
        try { await fetchPdf(downloadUrl(url), tmpPdf); problem = null; break; } catch (err) { problem = problem || err; }
      }
      if (problem) throw problem;
      await renderCover(tmpPdf, outFile);
      p.coverPath = coverPath;
      rendered++;
      console.log(`ok    ${p.id}`);
    } catch (err) {
      delete p.coverPath;
      failed.push({ id: p.id, reason: err.message });
      console.log(`SKIP  ${p.id}: ${err.message}`);
    }
  }

  fs.writeFileSync(INDEX, withSiteData(html, data));
  console.log(`\n${rendered} rendered, ${cached} already cached, ${failed.length} skipped. Now run node tools/build-owner.mjs.`);
  if (failed.length) {
    console.log('Skipped (still show the plain subject-coloured cover; re-run this script later to retry):');
    for (const f of failed) console.log(`  ${f.id}: ${f.reason}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
