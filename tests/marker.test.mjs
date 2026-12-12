// Checks the page side of the owner-only marker without a browser: reading the service's answers, building requests, deciding
// when the marker may show, and that the page holds no key and no other way in. Run with:  node tests/marker.test.mjs
// It reads the ownerMarker.js and marking.js sections straight out of index.html, so it tests the code the page really runs.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const lines = html.split('\n');
function section(name) {
  const start = lines.findIndex((l) => l.startsWith(`// ---- site/src/${name}.js`));
  assert.ok(start >= 0, `section ${name} not found`);
  let end = lines.findIndex((l, i) => i > start && l.startsWith('// ---- site/src/'));
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join('\n');
}
const ctx = vm.createContext({ console, TextDecoder, TextEncoder, btoa, Blob, Uint8Array, Promise, AbortController });
vm.runInContext(`${section('marking')}\n${section('ownerMarker')}\nglobalThis.api = { markerStatusCode, readMarkStream, createRemoteSampler, createOwnerMarker, friendlyError, MARKER_ENDPOINT, MARK_IMAGE_LIMITS };`, ctx);
const api = ctx.api;
const enc = new TextEncoder();
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok  ', name); };
const rejects = async (promise, match) => {
  try { await promise; } catch (e) { for (const [k, v] of Object.entries(match)) assert.deepEqual(e[k], v, `${k} of ${JSON.stringify(e)}`); return e; }
  assert.fail('expected a rejection');
};
// A body that delivers the given text pieces one by one, like a network does.
const bodyOf = (pieces, { failWith = null } = {}) => {
  let i = 0;
  return new ReadableStream({
    pull(c) {
      if (i < pieces.length) { c.enqueue(enc.encode(pieces[i++])); return; }
      if (failWith) c.error(failWith); else c.close();
    },
  }, { highWaterMark: 0 });
};
const line = (o) => `${JSON.stringify(o)}\n`;

// ---------- the page holds nothing it should not ----------
await test('the page has no Claude key in it, and the service address is either empty or a plain https address with no slash at the end', () => {
  assert.equal(/sk-ant-[A-Za-z0-9_-]{8,}/.test(html), false);
  assert.match(api.MARKER_ENDPOINT, /^(|https:\/\/[a-z0-9.-]+[a-z0-9])$/);
});

await test('the old way in, the viewer’s own Claude, is gone: nothing asks window.claude for sampling', () => {
  assert.equal(/claude\.use\(\s*['"]sample['"]\s*\)/.test(html), false);
});

await test('without an address, or without accounts, there is no owner marker at all', () => {
  const accounts = { getState: () => ({ status: 'signedIn', userId: 'u' }), subscribe: () => () => {}, accessToken: async () => 't' };
  assert.equal(api.createOwnerMarker({ endpoint: '', accounts }), null);
  assert.equal(api.createOwnerMarker({ endpoint: 'https://m.example', accounts: null }), null);
});

// ---------- status codes ----------
await test('status codes map onto the page’s own error codes', () => {
  const m = api.markerStatusCode;
  assert.equal(m(401, { error: 'signin_expired' }), 'signin_expired');
  assert.equal(m(401, { error: 'signin_needed' }), 'signin_needed');
  assert.equal(m(401, null), 'signin_needed');
  assert.equal(m(403, { error: 'owner_only' }), 'owner_only');
  assert.equal(m(413, { error: 'prompt_too_large' }), 'prompt_too_large');
  assert.equal(m(413, { error: 'image_rejected' }), 'image_rejected');
  assert.equal(m(413, { error: 'whatever' }), 'too_long');
  assert.equal(m(429, null), 'rate_limited');
  assert.equal(m(500, null), 'service_error');
  assert.equal(m(503, { error: 'not_configured' }), 'service_error');
  for (const code of ['owner_only', 'signin_needed', 'signin_expired']) assert.ok(api.friendlyError({ code }).message.length > 10, code);
  assert.equal(api.friendlyError({ code: 'owner_only' }).hide, true);
  assert.equal(api.friendlyError({ code: 'signin_expired' }).hide, false);
});

// ---------- reading the stream ----------
await test('text arrives piece by piece, even when a line is split across chunks', async () => {
  const seen = [];
  const whole = line({ t: 'text', d: 'Hello ' }) + line({ t: 'text', d: 'wörld' }) + line({ t: 'done', truncated: false });
  const bytes = enc.encode(whole);
  const pieces = [];
  for (let i = 0; i < bytes.length; i += 7) pieces.push(bytes.slice(i, i + 7));
  const body = new ReadableStream({ start(c) { for (const p of pieces) c.enqueue(p); c.close(); } });
  const result = await api.readMarkStream(body, ({ text }) => seen.push(text));
  assert.deepEqual({ ...result }, { text: 'Hello wörld', truncated: false });
  assert.deepEqual(seen, ['Hello ', 'Hello wörld']);
});

await test('a truncated reply is passed on as truncated', async () => {
  const r = await api.readMarkStream(bodyOf([line({ t: 'text', d: 'Part' }), line({ t: 'done', truncated: true })]));
  assert.equal(r.truncated, true);
});

await test('an error line rejects with its code and the text that came before it', async () => {
  await rejects(api.readMarkStream(bodyOf([line({ t: 'text', d: 'Some' }), line({ t: 'error', code: 'rate_limited' })])), { code: 'rate_limited', text: 'Some' });
  await rejects(api.readMarkStream(bodyOf([line({ t: 'error' })])), { code: 'service_error' });
});

await test('a stream that stops without finishing is a connection problem, keeping what arrived', async () => {
  await rejects(api.readMarkStream(bodyOf([line({ t: 'text', d: 'Half' })])), { code: 'network', text: 'Half' });
  await rejects(api.readMarkStream(bodyOf([line({ t: 'text', d: 'Half' })], { failWith: new TypeError('dropped') })), { code: 'network', text: 'Half' });
  const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
  await rejects(api.readMarkStream(bodyOf([line({ t: 'text', d: 'Half' })], { failWith: abort })), { code: 'cancelled', text: 'Half' });
});

await test('junk lines are ignored, and a missing body is a service error', async () => {
  const r = await api.readMarkStream(bodyOf(['not json\n', '\n', '[1,2]\n', line({ t: 'text', d: 'ok' }), line({ t: 'done' })]));
  assert.equal(r.text, 'ok');
  await rejects(api.readMarkStream(null), { code: 'service_error' });
});

// ---------- the request the page sends ----------
function fakeFetch(handler) {
  const calls = [];
  const fn = async (url, init = {}) => { calls.push({ url: String(url), init, body: init.body ? JSON.parse(init.body) : null }); return handler(url, init); };
  fn.calls = calls;
  return fn;
}
const okStream = () => new Response(bodyOf([line({ t: 'text', d: 'Feedback' }), line({ t: 'done', truncated: false })]), { status: 200 });

await test('sample: sends the token, the turns, the pictures as base64 and the tier; returns the feedback', async () => {
  const f = fakeFetch(okStream);
  const sample = api.createRemoteSampler({ endpoint: 'https://m.example/', getToken: async () => 'tok-123', fetchFn: f });
  const png = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
  const seen = [];
  const result = await sample([{ role: 'user', content: 'Mark this' }, { role: 'assistant', content: 'Done' }, { role: 'user', content: 'Again' }], { images: [png], modelTier: 'complex', onText: ({ text }) => seen.push(text) });
  assert.equal(result.text, 'Feedback');
  assert.deepEqual(seen, ['Feedback']);
  const call = f.calls[0];
  assert.equal(call.url, 'https://m.example/mark');
  assert.equal(call.init.method, 'POST');
  assert.equal(call.init.headers.authorization, 'Bearer tok-123');
  assert.equal(call.body.tier, 'complex');
  assert.equal(call.body.turns.length, 3);
  assert.deepEqual(call.body.images, [{ media_type: 'image/png', data: Buffer.from([137, 80, 78, 71]).toString('base64') }]);
  assert.equal(Object.keys(call.body).sort().join(), 'images,tier,turns', 'only turns, images and tier are sent: no model, no key');
});

await test('sample: a plain prompt becomes one user turn, and the default tier is the cheaper one', async () => {
  const f = fakeFetch(okStream);
  const sample = api.createRemoteSampler({ endpoint: 'https://m.example', getToken: async () => 't', fetchFn: f });
  await sample('Read this', {});
  assert.deepEqual(f.calls[0].body.turns, [{ role: 'user', content: 'Read this' }]);
  assert.equal(f.calls[0].body.tier, 'default');
});

await test('sample: no token means nothing is sent', async () => {
  const f = fakeFetch(okStream);
  const sample = api.createRemoteSampler({ endpoint: 'https://m.example', getToken: async () => null, fetchFn: f });
  await rejects(sample('x', {}), { code: 'signin_needed' });
  assert.equal(f.calls.length, 0);
});

await test('sample: refusals and failures turn into the page’s error codes', async () => {
  const cases = [
    [() => new Response('{"error":"owner_only"}', { status: 403 }), 'owner_only'],
    [() => new Response('{"error":"signin_expired"}', { status: 401 }), 'signin_expired'],
    [() => new Response('{"error":"rate_limited"}', { status: 429 }), 'rate_limited'],
    [() => new Response('{"error":"too_long"}', { status: 413 }), 'too_long'],
    [() => new Response('oops', { status: 502 }), 'service_error'],
    [() => { throw new TypeError('offline'); }, 'network'],
    [() => { throw Object.assign(new Error('x'), { name: 'AbortError' }); }, 'cancelled'],
  ];
  for (const [handler, code] of cases) {
    const sample = api.createRemoteSampler({ endpoint: 'https://m.example', getToken: async () => 't', fetchFn: fakeFetch(handler) });
    await rejects(sample('x', {}), { code });
  }
});

await test('sample.limits: what the card needs to cut the pictures', async () => {
  const sample = api.createRemoteSampler({ endpoint: 'https://m.example', getToken: async () => 't', fetchFn: fakeFetch(okStream) });
  const lim = await sample.limits();
  assert.equal(lim.images.maxCount, 8);
  assert.ok(lim.images.maxInputBytes <= 1500000);
  assert.deepEqual([...lim.images.mediaTypes], ['image/png', 'image/jpeg']);
  assert.deepEqual([...lim.modelTiers], ['default', 'complex']);
});

// ---------- who the page lets see the marker ----------
function fakeAccounts(initial) {
  let state = initial;
  const subs = new Set();
  return {
    getState: () => state,
    subscribe: (fn) => { subs.add(fn); return () => subs.delete(fn); },
    accessToken: async () => (state.status === 'signedIn' ? `token-of-${state.userId}` : null),
    set(next) { state = next; for (const fn of [...subs]) fn(state); },
  };
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const whoami = (answers) => fakeFetch(async (url, init) => {
  const user = String(init.headers.authorization).replace('Bearer token-of-', '');
  const a = answers[user];
  if (a instanceof Error) throw a;
  return new Response(JSON.stringify({ owner: a === 200 }), { status: a });
});

await test('signed out: not the owner, and the service is never asked', async () => {
  const accounts = fakeAccounts({ status: 'signedOut', userId: null });
  const f = whoami({});
  const marker = api.createOwnerMarker({ endpoint: 'https://m.example', accounts, fetchFn: f });
  const seen = [];
  marker.subscribe((o) => seen.push(o));
  await tick();
  assert.equal(marker.isOwner(), false);
  assert.equal(f.calls.length, 0);
  assert.deepEqual(seen, [false]);
});

await test('the owner signs in: asked once with their token, then the marker shows; signing out hides it again', async () => {
  const accounts = fakeAccounts({ status: 'signedOut', userId: null });
  const f = whoami({ me: 200 });
  const marker = api.createOwnerMarker({ endpoint: 'https://m.example', accounts, fetchFn: f });
  const seen = [];
  marker.subscribe((o) => seen.push(o));
  accounts.set({ status: 'signedIn', userId: 'me' });
  await tick(); await tick();
  assert.equal(marker.isOwner(), true);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, 'https://m.example/whoami');
  assert.equal(f.calls[0].init.headers.authorization, 'Bearer token-of-me');
  accounts.set({ status: 'signedIn', userId: 'me', busy: true }); // any other change in the account state
  await tick();
  assert.equal(f.calls.length, 1, 'no second question for the same account');
  accounts.set({ status: 'signedOut', userId: null });
  await tick();
  assert.equal(marker.isOwner(), false);
  assert.deepEqual(seen, [false, true, false]);
});

await test('someone else signs in: refused once, never shown, not asked again for the same login', async () => {
  const accounts = fakeAccounts({ status: 'signedIn', userId: 'stranger' });
  const f = whoami({ stranger: 403 });
  const marker = api.createOwnerMarker({ endpoint: 'https://m.example', accounts, fetchFn: f });
  const seen = [];
  marker.subscribe((o) => seen.push(o));
  await tick(); await tick();
  accounts.set({ status: 'signedIn', userId: 'stranger', busy: false, notice: 'x' });
  await tick();
  assert.equal(marker.isOwner(), false);
  assert.equal(f.calls.length, 1);
  assert.deepEqual(seen, [false]);
});

await test('the owner’s session on a shared device: switching to another account hides the marker at once', async () => {
  const accounts = fakeAccounts({ status: 'signedIn', userId: 'me' });
  const f = whoami({ me: 200, other: 403 });
  const marker = api.createOwnerMarker({ endpoint: 'https://m.example', accounts, fetchFn: f });
  const seen = [];
  marker.subscribe((o) => seen.push(o));
  await tick(); await tick();
  assert.equal(marker.isOwner(), true);
  accounts.set({ status: 'signedIn', userId: 'other' });
  assert.equal(marker.isOwner(), false, 'hidden before the answer for the new account is known');
  await tick(); await tick();
  assert.equal(marker.isOwner(), false);
  assert.deepEqual(seen, [false, true, false]);
});

await test('when the service cannot be reached the marker stays hidden and is asked again later', async () => {
  const accounts = fakeAccounts({ status: 'signedIn', userId: 'me' });
  let up = false;
  const f = fakeFetch(async () => { if (!up) throw new TypeError('offline'); return new Response('{"owner":true}', { status: 200 }); });
  const marker = api.createOwnerMarker({ endpoint: 'https://m.example', accounts, fetchFn: f });
  marker.subscribe(() => {});
  await tick(); await tick();
  assert.equal(marker.isOwner(), false);
  up = true;
  accounts.set({ status: 'signedIn', userId: 'me', notice: 'changed' });
  await tick(); await tick();
  assert.equal(marker.isOwner(), true);
  assert.equal(f.calls.length, 2);
});

await test('an answer that is not exactly {owner:true} never shows the marker', async () => {
  for (const body of ['{"owner":"true"}', '{"owner":1}', '{}', 'null', 'not json']) {
    const accounts = fakeAccounts({ status: 'signedIn', userId: 'me' });
    const marker = api.createOwnerMarker({ endpoint: 'https://m.example', accounts, fetchFn: fakeFetch(async () => new Response(body, { status: 200 })) });
    marker.subscribe(() => {});
    await tick(); await tick();
    assert.equal(marker.isOwner(), false, body);
  }
});

console.log(`\n${passed} checks passed`);
