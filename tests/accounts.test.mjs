// Checks the sign-up email confirmation in accounts.js: the code form, resend, an unconfirmed log-in, and that nothing logs in before the
// server says so. The account service is faked. Run with:  node tests/accounts.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['accounts'], ['createAccounts', 'MESSAGES']);
const plain = (x) => JSON.parse(JSON.stringify(x)); // results come out of the page's sandbox, a different realm
const URL_BASE = 'https://proj.supabase.co';

// A fake account service. `handlers` maps "METHOD /path" to a function (body, query, headers) -> { status, json }.
function world(handlers) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    const key = `${init.method || 'GET'} ${u.pathname}`;
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ key, body, query: Object.fromEntries(u.searchParams), headers: init.headers });
    const h = handlers[key];
    if (!h) return new Response(JSON.stringify({ error_code: 'not_found' }), { status: 404 });
    const out = await h(body, Object.fromEntries(u.searchParams), init.headers);
    return new Response(JSON.stringify(out.json ?? null), { status: out.status ?? 200 });
  };
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
  const accounts = api.createAccounts({ url: URL_BASE, anonKey: 'pub-key', fetch, storage, redirectTo: 'https://site.example/papers/', timers: { set: (fn) => { fn(); return 1; }, clear() {} } });
  return { accounts, calls, storage };
}
const session = (email = 'a@b.co') => ({ access_token: 'acc', refresh_token: 'ref', expires_in: 3600, user: { id: 'user-1', email } });

await test('sign-up with "Confirm email" on: no session comes back, the page is told to ask for the code, and nobody is logged in', async () => {
  const w = world({ 'POST /auth/v1/signup': () => ({ json: { id: 'user-1', email: 'a@b.co', identities: [] } }) });
  const r = await w.accounts.signUp('A@B.co', 'longenough');
  assert.deepEqual({ ok: r.ok, needsConfirm: r.needsConfirm }, { ok: true, needsConfirm: true });
  assert.equal(w.accounts.getState().status, 'signedOut');
  assert.equal(w.storage.getItem('ah-session-v1'), null);
  assert.equal(w.calls[0].query.redirect_to, 'https://site.example/papers/');
  assert.equal(w.calls[0].body.email, 'a@b.co');
});

await test('the right code confirms the email and logs in; spaces and dashes in the code are ignored; the account is told which email', async () => {
  const w = world({ 'POST /auth/v1/verify': (body) => (body.token === '123456' && body.email === 'a@b.co' && body.type === 'email' ? { json: session() } : { status: 403, json: { error_code: 'otp_expired' } }) });
  const r = await w.accounts.verifyCode(' A@B.co ', '123 456');
  assert.deepEqual(plain(r), { ok: true });
  assert.equal(w.accounts.getState().status, 'signedIn');
  assert.equal(w.accounts.getState().email, 'a@b.co');
  assert.equal(w.accounts.getState().notice, api.MESSAGES.confirmed);
  assert.ok(w.storage.getItem('ah-session-v1'), 'the session is saved');
  assert.equal((await world({ 'POST /auth/v1/verify': () => ({ json: session() }) }).accounts.verifyCode('a@b.co', '123-456')).ok, true);
});

await test('a wrong or expired code is refused in plain words and nobody is logged in; the server decides, not the page', async () => {
  for (const [status, errorCode] of [[403, 'otp_expired'], [400, 'validation_failed_x'], [401, 'invalid_grant'], [422, 'otp_invalid']]) {
    const w = world({ 'POST /auth/v1/verify': () => ({ status, json: { error_code: errorCode } }) });
    const r = await w.accounts.verifyCode('a@b.co', '000000');
    assert.equal(r.ok, false, `${status} ${errorCode}`);
    assert.equal(r.error, api.MESSAGES.codeBad);
    assert.equal(w.accounts.getState().status, 'signedOut');
    assert.equal(w.storage.getItem('ah-session-v1'), null);
  }
});

await test('a code of the wrong shape never reaches the server', async () => {
  const w = world({ 'POST /auth/v1/verify': () => ({ json: session() }) });
  for (const code of ['', '12345', 'abcdef', '1234567890123', '12 34 5a']) {
    const r = await w.accounts.verifyCode('a@b.co', code);
    assert.equal(r.ok, false, code);
    assert.equal(r.error, api.MESSAGES.codeFormat);
  }
  assert.equal((await w.accounts.verifyCode('not-an-email', '123456')).error, api.MESSAGES.email);
  assert.equal(w.calls.length, 0);
});

await test('a server that does not know the "email" type is asked once more with "signup"; a wrong code is not retried', async () => {
  const types = [];
  const old = world({ 'POST /auth/v1/verify': (body) => { types.push(body.type); return body.type === 'signup' ? { json: session() } : { status: 422, json: { error_code: 'validation_failed' } }; } });
  assert.equal((await old.accounts.verifyCode('a@b.co', '123456')).ok, true);
  assert.deepEqual(types, ['email', 'signup']);
  const wrong = world({ 'POST /auth/v1/verify': () => ({ status: 403, json: { error_code: 'otp_expired' } }) });
  await wrong.accounts.verifyCode('a@b.co', '123456');
  assert.equal(wrong.calls.length, 1);
});

await test('a verify answer with no session is not treated as a log-in', async () => {
  const w = world({ 'POST /auth/v1/verify': () => ({ json: { user: { id: 'u' } } }) });
  const r = await w.accounts.verifyCode('a@b.co', '123456');
  assert.equal(r.ok, false);
  assert.equal(w.accounts.getState().status, 'signedOut');
});

await test('log-in before the email is confirmed fails, says so, and hands the page what it needs to show the code screen', async () => {
  const w = world({ 'POST /auth/v1/token': () => ({ status: 400, json: { error_code: 'email_not_confirmed' } }) });
  const r = await w.accounts.logIn('A@B.co', 'longenough');
  assert.equal(r.ok, false);
  assert.equal(r.needsConfirm, true);
  assert.equal(r.email, 'a@b.co');
  assert.equal(r.error, api.MESSAGES.unconfirmed);
  assert.equal(w.accounts.getState().status, 'signedOut');
  const wrong = world({ 'POST /auth/v1/token': () => ({ status: 400, json: { error_code: 'invalid_credentials' } }) });
  const r2 = await wrong.accounts.logIn('a@b.co', 'nope');
  assert.equal(r2.needsConfirm, false);
  assert.equal(r2.error, api.MESSAGES.badLogin);
});

await test('resend: asks for a new sign-up email with the return address; a 429 says wait; a bad address is refused before any call', async () => {
  const w = world({ 'POST /auth/v1/resend': () => ({ json: {} }) });
  assert.deepEqual(plain(await w.accounts.resendConfirmation('A@B.co')), { ok: true });
  assert.deepEqual(w.calls[0].body, { type: 'signup', email: 'a@b.co' });
  assert.equal(w.calls[0].query.redirect_to, 'https://site.example/papers/');
  const limited = world({ 'POST /auth/v1/resend': () => ({ status: 429, json: { error_code: 'over_email_send_rate_limit' } }) });
  const r = await limited.accounts.resendConfirmation('a@b.co');
  assert.equal(r.ok, false);
  assert.equal(r.error, api.MESSAGES.resendWait);
  assert.equal((await w.accounts.resendConfirmation('nope')).ok, false);
  assert.equal(w.calls.length, 1);
});

await test('sign-up with "Confirm email" off logs in at once (the old behaviour): the dashboard setting is what makes confirmation compulsory', async () => {
  const w = world({ 'POST /auth/v1/signup': () => ({ json: session() }) });
  const r = await w.accounts.signUp('a@b.co', 'longenough');
  assert.deepEqual({ ok: r.ok, needsConfirm: r.needsConfirm }, { ok: true, needsConfirm: false });
  assert.equal(w.accounts.getState().status, 'signedIn');
});

await test('rest(): calls the account service as the signed-in student, and refuses when nobody is signed in', async () => {
  const w = world({ 'POST /auth/v1/token': () => ({ json: session() }), 'GET /rest/v1/user_notes': (_b, _q, headers) => ({ json: [{ note_id: 'n1', auth: headers.Authorization }] }) });
  await assert.rejects(() => w.accounts.rest('GET', '/rest/v1/user_notes'), { code: 'revoked' });
  await w.accounts.logIn('a@b.co', 'longenough');
  const { data } = await w.accounts.rest('GET', '/rest/v1/user_notes', { query: { select: '*' } });
  assert.deepEqual(plain(data), [{ note_id: 'n1', auth: 'Bearer acc' }]);
});

await test('rest(): a file body goes out untouched without a JSON Content-Type, and a file answer comes back as a Blob (the note file storage)', async () => {
  const seen = [];
  const fetch = async (url, init = {}) => {
    const u = new URL(url);
    seen.push({ key: `${init.method || 'GET'} ${u.pathname}`, body: init.body, headers: init.headers });
    if (u.pathname === '/auth/v1/token') return new Response(JSON.stringify(session()), { status: 200 });
    if (u.pathname.endsWith('/missing')) return new Response(JSON.stringify({ statusCode: '404', error: 'not_found', message: 'Object not found' }), { status: 404 });
    if (u.pathname.startsWith('/storage/v1/object/authenticated/')) return new Response(new Blob(['hello'], { type: 'text/plain' }), { status: 200 });
    if (u.pathname.startsWith('/storage/v1/object/')) return new Response(JSON.stringify({ Key: 'note-files/x' }), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  const accounts = api.createAccounts({ url: URL_BASE, anonKey: 'pub-key', fetch, storage, redirectTo: 'https://site.example/papers/', timers: { set: (fn) => { fn(); return 1; }, clear() {} } });
  await accounts.logIn('a@b.co', 'longenough');
  const form = new FormData();
  form.append('', new Blob(['{"v":1}'], { type: 'application/json' }));
  await accounts.rest('POST', '/storage/v1/object/note-files/user-1/n1-1.json', { rawBody: form, headers: { 'x-upsert': 'true' } });
  const up = seen.find((c) => c.key.startsWith('POST /storage/'));
  assert.equal(up.body, form, 'the form is sent as it is, not turned into JSON text');
  assert.equal(up.headers['Content-Type'], undefined, 'the browser must set the multipart boundary itself');
  assert.equal(up.headers['x-upsert'], 'true');
  assert.equal(up.headers.Authorization, 'Bearer acc');
  const { data } = await accounts.rest('GET', '/storage/v1/object/authenticated/note-files/user-1/n1-1.json', { asBlob: true });
  assert.ok(data instanceof Blob);
  assert.equal(await data.text(), 'hello');
  await assert.rejects(() => accounts.rest('GET', '/storage/v1/object/authenticated/note-files/missing', { asBlob: true }), { code: 'failed', status: 404 });
});

done();
