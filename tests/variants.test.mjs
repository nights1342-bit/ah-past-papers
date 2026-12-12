// Checks the two copies of the site: index.html (given to students, no marker) and owner.html (the same page with the marker switched
// on, written by tools/build-owner.mjs). Run with:  node tests/variants.test.mjs
// The server decides who may use the marker (worker/test/handler.test.mjs); this file checks that the student copy never even asks.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { FILES, ownerHtml, ownerManifest, staleFiles } from '../tools/build-owner.mjs';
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

await test('the two copies differ only in the variant word, the tab title, the home screen label, the manifest link and a robots tag', () => {
  const a = studentHtml.split('\n');
  const b = ownerFile.split('\n').filter((l) => !l.startsWith('<meta name="robots"'));
  assert.equal(b.length, a.length, 'the only added line is the robots tag');
  const changed = a.map((line, i) => (line === b[i] ? null : line.slice(0, 40))).filter(Boolean);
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

await test('the build step refuses a page it does not understand instead of writing a wrong owner copy', () => {
  assert.throws(() => ownerHtml(studentHtml.replace("const SITE_VARIANT = 'student';", 'const SITE_VARIANT = "student";')), /SITE_VARIANT/);
  assert.throws(() => ownerHtml(studentHtml + "\nconst SITE_VARIANT = 'student';"), /more than one/);
  assert.throws(() => ownerManifest('not json'));
});

done();
