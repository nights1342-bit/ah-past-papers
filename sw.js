'use strict';
/* Service worker for the past papers site. It lets the page open and the question pictures, their marking instructions and the formula
   sheets show without internet.
   Only files from this site are handled; every other address (Qualifications Scotland, Google's viewer, the accounts service) goes
   straight to the network as before.

   - The page itself (index.html): network first, with the saved copy used when the network is down or slower than NAVIGATE_WAIT_MS.
   - q/ and m/ pictures and formulae/ PDFs: saved copy first, fetched and saved on first use. The "Save for offline use" button on the
     home page fills this cache ahead of time.
   - art/ (the pictures on the books of the home page): the same, saved on first use.
   - vendor/ (the PDF reader's library): the same, but only ever fetched on first use. The version is in its folder name, so a new
     version is a new address and the saved copy of the old one is simply never asked for again.

   - covers/ (the pictures on the past paper shelf): the same, kept once they have been seen.

   MEDIA_CACHE must be the cache name that offlineCacheName() in index.html gives for its OFFLINE_VERSION (tests/offline.test.mjs checks
   it). Change both when any existing file in q/, m/ or formulae/ changes, otherwise phones keep showing the old picture. */

const SHELL_CACHE = 'ah-shell-v1';
const MEDIA_CACHE = 'ah-media-v4';
const NAVIGATE_WAIT_MS = 4000;
const SHELL_FILES = ['index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.ico', 'icons/favicon-32.png', 'icons/favicon-16.png'];
const MEDIA_FOLDERS = ['q/', 'm/', 'style/', 'hard/', 'card/', 'formulae/', 'vendor/', 'covers/', 'art/'];

// Reads one "Range" request header against a file of `size` bytes. Returns { start, end } (end included), 'unsatisfiable', or null when
// the header is absent or is not a single byte range (the whole file is then sent).
function parseRange(header, size) {
  if (typeof header !== 'string' || !Number.isInteger(size) || size < 0) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start;
  let end;
  if (m[1] === '') { // the last n bytes
    const n = Number(m[2]);
    if (n === 0) return 'unsatisfiable';
    start = Math.max(size - n, 0);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || start > end) return 'unsatisfiable';
  return { start, end };
}

// The path of an address inside this worker's folder ('' for the folder itself), or null when it is on another site or outside the folder.
function pathInScope(href, scope) {
  try {
    const u = new URL(href);
    const s = new URL(scope);
    if (u.origin !== s.origin || !u.pathname.startsWith(s.pathname)) return null;
    return decodeURIComponent(u.pathname.slice(s.pathname.length));
  } catch (err) { return null; }
}
const isMediaPath = (rel) => typeof rel === 'string' && MEDIA_FOLDERS.some((f) => rel.startsWith(f) && rel.length > f.length);
const isPagePath = (rel) => rel === '' || rel === 'index.html';
const isShellFile = (rel) => typeof rel === 'string' && SHELL_FILES.includes(rel);
const keepable = (res) => !!res && res.status === 200 && res.type !== 'opaque' && res.type !== 'error';

async function rangeResponse(request, hit) {
  const blob = await hit.blob();
  const range = parseRange(request.headers.get('range'), blob.size);
  if (range === null) return hit;
  if (range === 'unsatisfiable') return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } });
  const type = hit.headers.get('Content-Type') || 'application/octet-stream';
  return new Response(blob.slice(range.start, range.end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: { 'Content-Type': type, 'Content-Length': String(range.end - range.start + 1), 'Content-Range': `bytes ${range.start}-${range.end}/${blob.size}` },
  });
}

async function mediaResponse(request) {
  const cache = await caches.open(MEDIA_CACHE);
  const hit = await cache.match(request.url);
  if (hit) return request.headers.has('range') ? rangeResponse(request, hit) : hit;
  const res = await fetch(request);
  if (!request.headers.has('range') && keepable(res)) { try { await cache.put(request.url, res.clone()); } catch (err) { /* storage full: the file is still shown */ } }
  return res;
}

async function pageResponse(request, scope) {
  const cache = await caches.open(SHELL_CACHE);
  const key = new URL('index.html', scope).href;
  const saved = await cache.match(key);
  const network = fetch(request).then((res) => {
    if (keepable(res)) cache.put(key, res.clone()).catch(() => {});
    return res;
  });
  if (!saved) return network; // the first visit: nothing to fall back on
  const late = new Promise((resolve) => setTimeout(() => resolve(saved), NAVIGATE_WAIT_MS));
  try {
    const res = await Promise.race([network, late]);
    return res && res.ok ? res : saved;
  } catch (err) { return saved; }
}

async function shellFileResponse(request) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(request.url);
  const network = fetch(request).then((res) => {
    if (keepable(res)) cache.put(request.url, res.clone()).catch(() => {});
    return res;
  });
  if (hit) { network.catch(() => {}); return hit; } // the next visit gets the new one
  return network;
}

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function' && typeof caches !== 'undefined') {
  self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.add(new Request('index.html', { cache: 'reload' })); // without the page there is nothing to open offline
      await Promise.all(SHELL_FILES.slice(1).map((f) => cache.add(new Request(f, { cache: 'reload' })).catch(() => {})));
      await self.skipWaiting();
    })());
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('ah-') && name !== SHELL_CACHE && name !== MEDIA_CACHE) await caches.delete(name);
      }
      await self.clients.claim();
    })());
  });

  self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const scope = self.registration.scope;
    const rel = pathInScope(request.url, scope);
    if (rel === null) return;
    // A PDF opened in a frame or a new tab is a navigation too, so the media folders are checked before the page.
    if (isMediaPath(rel)) event.respondWith(mediaResponse(request));
    else if (request.mode === 'navigate' && isPagePath(rel)) event.respondWith(pageResponse(request, scope));
    else if (isShellFile(rel)) event.respondWith(shellFileResponse(request));
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseRange, pathInScope, isMediaPath, isPagePath, isShellFile, keepable, SHELL_CACHE, MEDIA_CACHE, SHELL_FILES, MEDIA_FOLDERS };
}
