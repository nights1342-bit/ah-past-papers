// Shared parts of the browser checks: a small web server for the site's files, a stand-in for the account service (Supabase: sign-in
// token, the user_notes table and the note-files bucket, with the same rules the real SQL sets), and a way to start Chromium.
// Playwright is not a dependency of this repository. It is used when it is installed (the Claude Code on the web image has it);
// everything else in tests/ runs with plain Node.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.pdf': 'application/pdf', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.pfb': 'application/octet-stream', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.jpg': 'image/jpeg' };

export function playwright() {
  try { return createRequire(import.meta.url)('playwright'); } catch { return null; }
}

export function serveSite() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404).end('not found'); return; }
    const type = MIME[path.extname(file)] || 'application/octet-stream';
    const range = path.extname(file) === '.mp4' && /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); // a video can only be moved along when parts of it can be asked for
    if (range) {
      const { size } = fs.statSync(file);
      const start = Number(range[1]);
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end(); return; }
      res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Content-Range': `bytes ${start}-${end}/${size}` });
      fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
      return;
    }
    res.writeHead(200, { 'Content-Type': type });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => server.close(r)) })));
}

export const accountUrl = () => /"accounts":\{"url":"([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'))[1];

const CORS = (req) => ({
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
  'access-control-allow-headers': req.headers()['access-control-request-headers'] || 'authorization,apikey,content-type,x-upsert,prefer',
  'access-control-expose-headers': '*',
});

// The pieces of a multipart upload: [{ name, filename, type, bytes }].
function multipartParts(buffer, contentType) {
  const boundary = /boundary=(.+)$/.exec(contentType || '')[1];
  const marker = Buffer.from(`--${boundary}`);
  const parts = [];
  let at = buffer.indexOf(marker);
  while (at >= 0) {
    const next = buffer.indexOf(marker, at + marker.length);
    if (next < 0) break;
    const chunk = buffer.subarray(at + marker.length + 2, next - 2); // drop the line break after the marker and before the next
    const split = chunk.indexOf('\r\n\r\n');
    const head = chunk.subarray(0, split).toString('utf8');
    parts.push({
      name: (/name="([^"]*)"/.exec(head) || [])[1] ?? null,
      filename: (/filename="([^"]*)"/.exec(head) || [])[1] ?? null,
      type: (/content-type:\s*([^\r\n]+)/i.exec(head) || [])[1] || '',
      bytes: chunk.subarray(split + 4),
    });
    at = next;
  }
  return parts;
}

// The account service. Tokens look like "token-<user id>"; every rule below is one the real database or bucket enforces
// (supabase/notes.sql and notes-v2.sql), so a page bug that would be refused there is refused here too.
export function fakeAccounts({ ready = true } = {}) {
  const base = accountUrl();
  const db = { rows: new Map(), files: new Map(), cards: new Map(), cardsReady: true, log: [], refused: [], ready, legacyTable: false, work: new Map(), workReady: true, failNext: null, offline: false, owners: new Set() }; // owners: user ids listed in the note_owners table
  const userOf = (req) => { const m = /^Bearer token-(.+)$/.exec(req.headers().authorization || ''); return m ? m[1] : null; };
  const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body ?? null) });
  const refuse = (what) => { db.refused.push(what); };

  async function handle(route) {
    const req = route.request();
    const cors = CORS(req);
    if (req.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
    if (db.offline) { await route.abort('connectionfailed'); return; }
    const reply = (r) => route.fulfill({ ...r, headers: { ...cors, ...(r.headers || {}) } });
    const url = new URL(req.url());
    const p = url.pathname;
    const user = userOf(req);
    db.log.push(`${req.method()} ${p}${url.search ? '?…' : ''}`);
    if (db.failNext) { const f = db.failNext; db.failNext = null; await reply(json(f.status, f.body)); return; }
    if (p === '/auth/v1/user') { await reply(user ? json(200, { id: user, email: `${user}@example.test` }) : json(401, { error_code: 'bad_jwt' })); return; }
    if (p === '/auth/v1/token') {
      const body = JSON.parse(req.postData() || '{}');
      const id = (body.email || 'user-1@example.test').split('@')[0];
      await reply(json(200, { access_token: `token-${id}`, refresh_token: `refresh-${id}`, expires_in: 3600, user: { id, email: `${id}@example.test` } }));
      return;
    }
    if (!user) { await reply(json(401, { error_code: 'bad_jwt' })); return; }
    if (p === '/rest/v1/user_notes') {
      if (req.method() === 'GET') {
        if (!db.ready) { await reply(json(404, { code: 'PGRST205', message: 'no table' })); return; }
        const select = url.searchParams.get('select') || '';
        if (db.legacyTable && /kind|unit|category|file_/.test(select)) { await reply(json(400, { code: '42703', message: 'column user_notes.kind does not exist' })); return; }
        const mine = [...db.rows.values()].filter((r) => r.user_id === user).sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.note_id.localeCompare(b.note_id));
        const offset = Number(url.searchParams.get('offset') || 0);
        const limit = Number(url.searchParams.get('limit') || 1000);
        await reply(json(200, mine.slice(offset, offset + limit)));
        return;
      }
      if (req.method() === 'POST') {
        const row = JSON.parse(req.postData());
        if (row.user_id !== user) { refuse('row for another user'); await reply(json(403, { code: '42501' })); return; }
        if (db.legacyTable && ('kind' in row || 'unit' in row)) { await reply(json(400, { code: 'PGRST204', message: 'column not found' })); return; }
        const kind = row.kind ?? 'text';
        if (!['text', 'board', 'file'].includes(kind)) { refuse('kind'); await reply(json(400, { code: '23514' })); return; }
        if (kind === 'text' && (row.file_path || row.file_name || row.file_type || row.file_size)) { refuse('text with file'); await reply(json(400, { code: '23514' })); return; }
        if (kind === 'file' && !row.file_path) { refuse('file note without file'); await reply(json(400, { code: '23514' })); return; }
        if (row.file_path && (!row.file_path.startsWith(`${user}/`) || row.file_path.includes('..'))) { refuse('file path outside own folder'); await reply(json(400, { code: '23514' })); return; }
        if (row.file_path) {
          // user_notes_file_limits in supabase/notes-v2.sql: 25 MB a file and 100 MB in all, or 100 MB and 600 MB for a listed owner
          const owner = db.owners.has(user);
          const MiB = 1024 * 1024;
          const others = [...db.rows.values()].filter((r) => r.user_id === user && r.note_id !== row.note_id && r.file_path);
          if (row.file_size > (owner ? 100 : 25) * MiB) { refuse('file bigger than the account may keep'); await reply(json(400, { code: '54000', message: 'file is bigger than this account may keep' })); return; }
          if (others.reduce((n, r) => n + r.file_size, 0) + row.file_size > (owner ? 600 : 100) * MiB) { refuse('file storage limit'); await reply(json(400, { code: '54000', message: 'file storage limit reached' })); return; }
          // a path made for a big file (…-<revision>x3.pdf) stands for the objects <path>.p1 to .p3
          const parts = /-\d+x(\d{1,2})\.[A-Za-z0-9]{1,8}$/.exec(row.file_path);
          const names = parts && Number(parts[1]) >= 2 ? Array.from({ length: Number(parts[1]) }, (_, i) => `${row.file_path}.p${i + 1}`) : [row.file_path];
          if (!names.every((name) => db.files.has(name))) refuse('row points at a file that was never uploaded'); // the page must upload first
        }
        db.rows.set(`${row.user_id}/${row.note_id}`, row);
        await reply({ status: 201, body: '' });
        return;
      }
      if (req.method() === 'DELETE') {
        const id = (url.searchParams.get('note_id') || '').replace(/^eq\./, '');
        db.rows.delete(`${user}/${id}`);
        await reply({ status: 204, body: '' });
        return;
      }
    }
    if (p === '/rest/v1/user_cards') { // supabase/flashcards.sql: one row per student
      if (!db.cardsReady) { await reply(json(404, { code: 'PGRST205', message: 'no table' })); return; }
      if (req.method() === 'GET') { await reply(json(200, db.cards.has(user) ? [{ data: db.cards.get(user) }] : [])); return; }
      const row = JSON.parse(req.postData());
      if (row.user_id !== user) { refuse('cards for another user'); await reply(json(403, { code: '42501' })); return; }
      db.cards.set(user, row.data);
      await reply({ status: 201, body: '' });
      return;
    }
    if (p === '/rest/v1/user_work') { // supabase/working.sql: a save only goes over the revision it names
      if (!db.workReady) { await reply(json(404, { code: 'PGRST205', message: 'no table' })); return; }
      const eq = (name) => (url.searchParams.get(name) || '').replace(/^(eq|neq)\./, '');
      const body = req.method() === 'GET' ? null : JSON.parse(req.postData());
      const id = `${user}/${body && body.item ? body.item : eq('item')}`;
      const row = db.work.get(id);
      if ((body && body.user_id && body.user_id !== user) || (url.searchParams.has('user_id') && eq('user_id') !== user)) { refuse('working of another user'); await reply(json(403, { code: '42501' })); return; }
      if (req.method() === 'GET') { await reply(json(200, row && !(url.searchParams.has('rev') && String(row.rev) === eq('rev')) ? [row] : [])); return; }
      if (req.method() === 'POST') {
        if (row) { await reply(json(409, { code: '23505' })); return; }
        db.work.set(id, { body: body.body, rev: body.rev });
        await reply({ status: 201, body: '' });
        return;
      }
      const hit = row && String(row.rev) === eq('rev');
      if (hit) db.work.set(id, { body: body.body, rev: body.rev });
      await reply(json(200, hit ? [{ rev: body.rev }] : []));
      return;
    }
    if (p === '/rest/v1/user_docs') { await reply(req.method() === 'GET' ? json(200, []) : { status: 204, body: '' }); return; }
    const storage = /^\/storage\/v1\/object\/(authenticated\/)?note-files\/(.+)$/.exec(p);
    if (storage) {
      const filePath = decodeURIComponent(storage[2]);
      if (filePath.split('/')[0] !== user) { refuse('file in another folder'); await reply(json(403, { error: 'Unauthorized', statusCode: '403' })); return; }
      if (req.method() === 'POST') {
        const part = multipartParts(req.postDataBuffer(), req.headers()['content-type']).find((x) => x.name === '');
        if (!part) { await reply(json(400, { error: 'no file' })); return; }
        if (part.bytes.length > 25 * 1024 * 1024) { refuse('file over 25 MiB'); await reply(json(413, { error: 'too big' })); return; } // the bucket's limit (supabase/notes-v2.sql)
        db.files.set(filePath, { bytes: part.bytes, type: part.type });
        await reply(json(200, { Key: `note-files/${filePath}` }));
        return;
      }
      if (req.method() === 'GET') {
        const f = db.files.get(filePath);
        await reply(f ? { status: 200, contentType: f.type || 'application/octet-stream', body: f.bytes } : json(404, { error: 'not_found', statusCode: '404' }));
        return;
      }
      if (req.method() === 'DELETE') { db.files.delete(filePath); await reply(json(200, { message: 'Successfully deleted' })); return; }
    }
    await reply(json(404, { error_code: 'not_found' }));
  }
  return { base, db, handle };
}

export const sessionFor = (id) => JSON.stringify({ access_token: `token-${id}`, refresh_token: `refresh-${id}`, expires_at: Math.floor(Date.now() / 1000) + 86400, user: { id, email: `${id}@example.test` } });

// A page with the site open. `signedInAs` seeds a stored login before the page starts. `seenWhatsNew` is the release the visitor is taken to have
// closed already: the default is newer than any release, so the window that announces the newest one stays shut and does not stand in front of
// the page being tested; pass null to leave it unset, as for a first visit. `seenTutorial: false` is the same for the tutorial video's window. `gatePassword` puts the entry password page in front of the site. `goToNotes: false` leaves the page where it opened (the Notes tab is opened by default). Returns { page, context, errors, close }.
export async function openSite(browser, site, fake, { path: sitePath = '/index.html', signedInAs = null, viewport = { width: 1280, height: 1600 }, hasTouch = false, isMobile = false, pdfViewer = true, seenWhatsNew = '999.0', seenTutorial = true, gatePassword = null, goToNotes = true, whoami = { status: 403, body: { error: 'owner_only', owner: false } } } = {}) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch, isMobile, acceptDownloads: true });
  const errors = [];
  const workerLog = []; // every request the page made to the Worker (the marking and entry-password service)
  await context.route(/^https:\/\/marker-api\.nights1342\.workers\.dev\//, (route) => {
    const u = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    workerLog.push(`${route.request().method()} ${u.pathname}`);
    if (u.pathname === '/whoami') return route.fulfill({ status: whoami.status, contentType: 'application/json', headers: cors, body: JSON.stringify(whoami.body) });
    if (u.pathname === '/gate/status') return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ required: gatePassword !== null }) });
    if (u.pathname === '/gate/unlock' && gatePassword !== null) {
      const ok = JSON.parse(route.request().postData() || '{}').password === gatePassword;
      return route.fulfill({ status: ok ? 200 : 401, contentType: 'application/json', headers: cors, body: JSON.stringify(ok ? { ok: true, token: 'gate-token', expiresAt: Math.floor(Date.now() / 1000) + 86400 } : { error: 'wrong_password' }) });
    }
    if (u.pathname === '/gate/check') return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ valid: true }) });
    return route.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: '{}' });
  });
  await context.route((u) => u.href.startsWith(fake.base), fake.handle);
  await context.route((u) => !/^(https?:\/\/(127\.0\.0\.1|localhost)|data:|blob:|about:)/.test(u.href) && !u.href.startsWith(fake.base) && !/marker-api\.nights1342/.test(u.href), (route) => route.abort());
  if (signedInAs) await context.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, ['ah-session-v1', sessionFor(signedInAs)]);
  if (seenWhatsNew !== null) await context.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, ['ah-whatsnew-seen-v1', seenWhatsNew]);
  if (seenTutorial) await context.addInitScript(() => localStorage.setItem('ah-tutorial-seen-v1', '1'));
  // Desktop browsers show a PDF inside a page; headless Chromium, like Chrome on Android, says it cannot. pdfViewer: false keeps the real answer.
  if (pdfViewer) await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'pdfViewerEnabled', { get: () => true, configurable: true }));
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`); });
  await page.goto(`${site.url}${sitePath}`);
  await page.waitForSelector(gatePassword !== null ? '.gate' : '#site-brand, .tabs-wrap');
  if (goToNotes) await openNotes(page);
  return { page, context, errors, workerLog, close: () => context.close() };
}

// The page starts on Home whatever the address says; the Notes tab is opened the way a student does it, through the address bar's hash.
export async function openNotes(page) {
  await page.waitForSelector('#main-panel'); // after a reload the site opens Home a moment later, which would undo an address set before it
  await page.evaluate(() => { window.location.hash = '#notes'; });
  await page.waitForSelector('#notes-root');
}

// Waits (in the test, not the page) until check() is true.
export async function until(check, what, ms = 12000) {
  const start = Date.now();
  for (;;) {
    if (await check()) return;
    if (Date.now() - start > ms) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
