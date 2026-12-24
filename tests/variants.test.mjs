// Checks the two copies of the site: index.html (given to students, no marker) and owner.html (the same page with the marker switched
// on, written by tools/build-owner.mjs). Run with:  node tests/variants.test.mjs
// The server decides who may use the marker (worker/test/handler.test.mjs); this file checks that the student copy never even asks.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';
import { FILES, ICON_REFERENCES, ownerHtml, ownerManifest, staleFiles } from '../tools/build-owner.mjs';
import { counter } from './_sections.mjs';

const { test, done } = counter();
const studentHtml = fs.readFileSync(FILES.student, 'utf8');
const ownerFile = fs.existsSync(FILES.owner) ? fs.readFileSync(FILES.owner, 'utf8') : '';

function sectionOf(html, name) {
  const lines = html.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`// ---- site/src/${name}.js`));
  assert.ok(start >= 0, `section ${name} not found`);
  let end = lines.findIndex((l, i) => i > start && l.startsWith('// ---- site/src/'));
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join('\n');
}
// Runs a copy's marker section and gate section in a sandbox. `fetch` records every address the page tries to contact.
function load(html) {
  const calls = [];
  const ctx = vm.createContext({
    console, TextDecoder, TextEncoder, btoa, Blob, Uint8Array, Promise, AbortController, URL,
    siteBrand: () => '', h: () => ({}), field: () => ({}),
    fetch: async (url) => { calls.push(String(url)); return { ok: false, status: 503, json: async () => ({}) }; },
  });
  vm.runInContext(`${sectionOf(html, 'ownerMarker')}\n${sectionOf(html, 'gate')}\nglobalThis.api = { SITE_VARIANT, OWNER_COPY, API_ENDPOINT, MARKER_ENDPOINT, GATE_ENDPOINT, createOwnerMarker, createGate };`, ctx);
  return { api: ctx.api, calls };
}
const signedIn = () => {
  const subs = new Set();
  return { getState: () => ({ status: 'signedIn', userId: 'u1' }), subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); }, accessToken: async () => 'token' };
};

await test('owner.html and owner.webmanifest are exactly what tools/build-owner.mjs makes from the current index.html', () => {
  assert.deepEqual(staleFiles(), [], 'run: node tools/build-owner.mjs');
});

await test('the two copies differ only in the variant word, the tab title, the home screen label, the manifest link, the icon files and a robots tag', () => {
  const a = studentHtml.split('\n');
  const b = ownerFile.split('\n').filter((l) => !l.startsWith('<meta name="robots"'));
  assert.equal(b.length, a.length, 'the only added line is the robots tag');
  // Put the owner icon names back first: those lines must then match the student copy exactly, so an icon line may differ in the file name only.
  const iconLines = a.filter((line, i) => line !== b[i] && line === b[i].replaceAll('icons/owner-', 'icons/'));
  assert.equal(iconLines.length, 6, 'four head links, the header logo and the entry-password card');
  const back = b.map((line) => line.replaceAll('icons/owner-', 'icons/'));
  const changed = a.map((line, i) => (line === back[i] ? null : line.slice(0, 40))).filter(Boolean);
  assert.deepEqual(changed, [
    '<link rel="manifest" href="manifest.webm',
    '<meta name="apple-mobile-web-app-title" ',
    '<title>Summit \u00b7 Advanced Higher Past Pap',
    "const SITE_VARIANT = 'student'; // 'stud",
  ]);
});

await test('the student copy says student, has no marker address, and still has the password gate address', () => {
  const { api } = load(studentHtml);
  assert.equal(api.SITE_VARIANT, 'student');
  assert.equal(api.OWNER_COPY, false);
  assert.equal(api.MARKER_ENDPOINT, '');
  assert.match(api.API_ENDPOINT, /^https:\/\/[a-z0-9.-]+[a-z0-9]$/);
  assert.equal(api.GATE_ENDPOINT, api.API_ENDPOINT);
});

await test('the owner copy says owner and points the marker at the same service as the gate', () => {
  const { api } = load(ownerFile);
  assert.equal(api.SITE_VARIANT, 'owner');
  assert.equal(api.OWNER_COPY, true);
  assert.equal(api.MARKER_ENDPOINT, api.API_ENDPOINT);
  assert.equal(api.GATE_ENDPOINT, api.API_ENDPOINT);
});

await test('flashcards, the Grade A Challenge and the question book are switched on in the owner copy only', () => {
  for (const [html, on] of [[studentHtml, false], [ownerFile, true]]) {
    const ctx = vm.createContext({ console });
    assert.equal(vm.runInContext(`${sectionOf(html, 'ownerMarker')}\n[CARDS_ON, CHALLENGE_ON, BOOK_ON].join()`, ctx), [on, on, on].join());
  }
});

await test('student copy: even a signed-in account gets no marker, and nothing is ever contacted for it', async () => {
  const { api, calls } = load(studentHtml);
  const marker = api.createOwnerMarker({ endpoint: api.MARKER_ENDPOINT, accounts: signedIn() });
  assert.equal(marker, null);
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(calls, []);
});

await test('owner copy: the marker exists and asks the service who the account is (only after sign-in)', async () => {
  const { api, calls } = load(ownerFile);
  const marker = api.createOwnerMarker({ endpoint: api.MARKER_ENDPOINT, accounts: signedIn(), fetchFn: async (url) => { calls.push(String(url)); return { status: 403, json: async () => ({ owner: false }) }; } });
  assert.ok(marker);
  assert.equal(marker.isOwner(), false);
  await marker.check();
  assert.deepEqual(calls, [`${api.API_ENDPOINT}/whoami`]);
  assert.equal(marker.isOwner(), false);
});

await test('both copies hold no Claude key', () => {
  for (const html of [studentHtml, ownerFile]) assert.equal(/sk-ant-[A-Za-z0-9_-]{8,}/.test(html), false);
});

await test('the owner copy is not indexed, has its own manifest that opens the owner copy, and the service worker never saves it', () => {
  assert.match(ownerFile, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(ownerFile, /<link rel="manifest" href="owner\.webmanifest">/);
  assert.doesNotMatch(studentHtml, /noindex/);
  const m = JSON.parse(fs.readFileSync(FILES.ownerManifest, 'utf8'));
  assert.equal(m.start_url, 'owner.html');
  assert.match(m.name, /Owner$/);
  assert.ok(m.short_name.length <= 12);
  const sw = fs.readFileSync(path.join(path.dirname(FILES.student), 'sw.js'), 'utf8');
  assert.doesNotMatch(sw, /owner/);
});

// ---------- the owner app icon ----------
const root = path.dirname(FILES.student);
function readPng(file) {
  const b = fs.readFileSync(path.join(root, file));
  assert.equal(b.subarray(1, 4).toString('latin1'), 'PNG', `${file} is not a PNG`);
  const width = b.readUInt32BE(16);
  const height = b.readUInt32BE(20);
  return { b, width, height, bitDepth: b[24], colourType: b[25] };
}
// The colour of one pixel of an 8-bit RGB or RGBA PNG (the only kinds tools/make-icons.py writes), so the test can see the icon colour
// and not only the file name.
function pixel(file, x, y) {
  const { b, width, height, bitDepth, colourType } = readPng(file);
  assert.equal(bitDepth, 8, `${file} is not 8-bit`);
  const bpp = colourType === 6 ? 4 : colourType === 2 ? 3 : 0;
  assert.ok(bpp, `${file} is neither RGB nor RGBA`);
  const chunks = [];
  for (let at = 8; at < b.length;) {
    const len = b.readUInt32BE(at);
    if (b.subarray(at + 4, at + 8).toString('latin1') === 'IDAT') chunks.push(b.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const stride = width * bpp;
  const rows = [];
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)];
    const line = Buffer.from(raw.subarray(row * (stride + 1) + 1, (row + 1) * (stride + 1)));
    const up = row ? rows[row - 1] : Buffer.alloc(stride);
    for (let i = 0; i < stride; i += 1) {
      const left = i >= bpp ? line[i - bpp] : 0;
      const upLeft = i >= bpp ? up[i - bpp] : 0;
      let add = 0;
      if (filter === 1) add = left;
      else if (filter === 2) add = up[i];
      else if (filter === 3) add = (left + up[i]) >> 1;
      else if (filter === 4) {
        const p = left + up[i] - upLeft;
        const pa = Math.abs(p - left); const pb = Math.abs(p - up[i]); const pc = Math.abs(p - upLeft);
        add = pa <= pb && pa <= pc ? left : pb <= pc ? up[i] : upLeft;
      } else assert.equal(filter, 0, `${file} uses an unknown PNG filter`);
      line[i] = (line[i] + add) & 255;
    }
    rows.push(line);
  }
  const at = x * bpp;
  return { r: rows[y][at], g: rows[y][at + 1], b: rows[y][at + 2], a: bpp === 4 ? rows[y][at + 3] : 255 };
}

const OWNER_ICON_SIZES = {
  'icons/owner-icon-source.png': 1024, 'icons/owner-icon-512.png': 512, 'icons/owner-icon-192.png': 192, 'icons/owner-icon-maskable-512.png': 512,
  'icons/owner-apple-touch-icon.png': 180, 'icons/owner-favicon-32.png': 32, 'icons/owner-favicon-16.png': 16,
};

await test('every owner icon file exists with the size it is used at, and none is the student file under another name', () => {
  for (const [file, side] of Object.entries(OWNER_ICON_SIZES)) {
    const { width, height } = readPng(file);
    assert.deepEqual([width, height], [side, side], file);
    const student = file.replace('icons/owner-', 'icons/');
    assert.ok(!fs.readFileSync(path.join(root, file)).equals(fs.readFileSync(path.join(root, student))), `${file} is a copy of ${student}`);
  }
  const ico = fs.readFileSync(path.join(root, 'icons/owner-favicon.ico'));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.ok(ico.readUInt16LE(4) >= 1, 'the .ico holds at least one image');
  assert.ok(!ico.equals(fs.readFileSync(path.join(root, 'icons/favicon.ico'))));
});

await test('the owner icon is purple and the student icon is not (checked on the pixels, near the top edge of the 192 px icon)', () => {
  const owner = pixel('icons/owner-icon-192.png', 96, 14);
  const student = pixel('icons/icon-192.png', 96, 14);
  assert.ok(owner.a === 255 && student.a === 255, 'the sampled pixel is inside the rounded square');
  assert.ok(owner.r > owner.g + 25 && owner.b > owner.g + 60, `owner icon is not purple: rgb(${owner.r}, ${owner.g}, ${owner.b})`);
  assert.ok(!(student.r > student.g + 25), `student icon changed colour: rgb(${student.r}, ${student.g}, ${student.b})`);
});

await test('owner copy: every icon the page and the manifest name is an owner icon that exists; the student copy names none', () => {
  const named = [...ownerFile.matchAll(/icons\/[A-Za-z0-9._-]+\.(?:png|ico)/g)].map((m) => m[0]);
  assert.equal(named.length, ICON_REFERENCES);
  for (const file of named) assert.ok(file.startsWith('icons/owner-') && fs.existsSync(path.join(root, file)), `${file} is not an existing owner icon`);
  assert.deepEqual([...studentHtml.matchAll(/icons\/owner-/g)], []);
  assert.deepEqual([...fs.readFileSync(FILES.manifest, 'utf8').matchAll(/owner/gi)], []);

  const student = JSON.parse(fs.readFileSync(FILES.manifest, 'utf8'));
  const owner = JSON.parse(fs.readFileSync(FILES.ownerManifest, 'utf8'));
  assert.equal(owner.icons.length, student.icons.length);
  owner.icons.forEach((icon, i) => {
    assert.equal(icon.src, student.icons[i].src.replace('icons/icon-', 'icons/owner-icon-'));
    assert.equal(icon.sizes, student.icons[i].sizes);
    assert.equal(icon.purpose, student.icons[i].purpose);
    const { width, height } = readPng(icon.src);
    assert.equal(`${width}x${height}`, icon.sizes, `${icon.src} is ${width}x${height}`);
  });
  assert.ok(owner.icons.some((icon) => icon.purpose === 'maskable'));
});

await test('the service worker neither names nor saves the owner icons', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.doesNotMatch(sw, /owner/);
});

await test('the build step refuses a page it does not understand instead of writing a wrong owner copy', () => {
  assert.throws(() => ownerHtml(studentHtml.replace("const SITE_VARIANT = 'student';", 'const SITE_VARIANT = "student";')), /SITE_VARIANT/);
  assert.throws(() => ownerHtml(studentHtml + "\nconst SITE_VARIANT = 'student';"), /more than one/);
  assert.throws(() => ownerManifest('not json'));
  assert.throws(() => ownerHtml(studentHtml.replace('<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">', '')), /icon files/);
  assert.throws(() => ownerManifest(JSON.stringify({ name: 'A', short_name: 'A', icons: [{ src: 'img/logo.png', sizes: '192x192' }] })), /icon this script does not know/);
});

done();
