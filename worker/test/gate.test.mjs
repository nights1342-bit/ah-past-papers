// The site password gate, checked through the same handler the Worker runs. No network is involved.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../src/index.js';
import {
  GATE_LIMITS, cleanPassword, createFailureLimiter, gateConfigProblems, gateDays, gateEnabled, issueToken, passwordMatches, sameBytes, verifyToken,
} from '../src/gate.js';

const SITE = 'https://site.example';
const PASSWORD = 'correct horse battery staple';
const SECRET = 'a-long-random-test-secret-0123456789abcdef'; // not a real secret
const ENV = { SITE_PASSWORD: PASSWORD, GATE_SECRET: SECRET, ALLOWED_ORIGINS: SITE };
const NOW = 1_800_000_000_000; // milliseconds

function makeHandler({ clock = { t: NOW } } = {}) {
  const handle = createHandler({
    fetch: async (url) => { throw new Error(`the gate must not call out: ${url}`); },
    makeClient: () => { throw new Error('the gate must not call Claude'); },
    now: () => clock.t,
  });
  return { handle, clock };
}
const post = (path, body, { origin = SITE, ip = '203.0.113.7' } = {}) => new Request(`https://gate.example${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), ...(ip ? { 'cf-connecting-ip': ip } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
});

test('gate off: status says not required, the other routes say so, and nothing is configured', async () => {
  const { handle } = makeHandler();
  const env = { ALLOWED_ORIGINS: SITE };
  assert.deepEqual(await (await handle(post('/gate/status', {}), env)).json(), { required: false });
  const unlock = await handle(post('/gate/unlock', { password: 'x' }), env);
  assert.equal(unlock.status, 409);
  assert.equal(gateEnabled(env), false);
  assert.deepEqual(gateConfigProblems(env), []);
});

test('gate on: status says required', async () => {
  const { handle } = makeHandler();
  const res = await handle(post('/gate/status', {}), ENV);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { required: true });
  assert.equal(res.headers.get('access-control-allow-origin'), SITE);
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('a password with no signing secret fails closed: 503, and nobody gets a token', async () => {
  const { handle } = makeHandler();
  for (const env of [{ ...ENV, GATE_SECRET: '' }, { ...ENV, GATE_SECRET: 'short' }, { ...ENV, ALLOWED_ORIGINS: '' }]) {
    const res = await handle(post('/gate/unlock', { password: PASSWORD }, { origin: env.ALLOWED_ORIGINS ? SITE : null }), env);
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.equal(body.required, true);
    assert.equal(body.token, undefined);
  }
});

test('the right password gives a token that checks out; a wrong one gives 401 and no token', async () => {
  const { handle } = makeHandler();
  const ok = await handle(post('/gate/unlock', { password: PASSWORD }), ENV);
  assert.equal(ok.status, 200);
  const { token, expiresAt } = await ok.json();
  assert.match(token, /^v1\.\d+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.equal(expiresAt, NOW / 1000 + 30 * 86400);
  const check = await handle(post('/gate/check', { token }), ENV);
  assert.equal(check.status, 200);
  assert.deepEqual(await check.json(), { valid: true });

  for (const password of ['wrong', PASSWORD.toUpperCase(), '', PASSWORD + 'x']) {
    const bad = await handle(post('/gate/unlock', { password }), ENV);
    assert.equal(bad.status, 401, JSON.stringify(password));
    const body = await bad.json();
    assert.equal(body.token, undefined);
    assert.equal(body.error, 'wrong_password');
  }
});

test('spaces around the password are ignored, so a phone keyboard cannot lock someone out', async () => {
  const { handle } = makeHandler();
  const res = await handle(post('/gate/unlock', { password: `  ${PASSWORD} ` }), ENV);
  assert.equal(res.status, 200);
  assert.equal(await passwordMatches(`${PASSWORD}\n`, ENV), true);
  assert.equal(cleanPassword(undefined), '');
});

test('the password and the signing secret never appear in any answer', async () => {
  const { handle } = makeHandler();
  const answers = [];
  for (const [path, body] of [['/gate/status', {}], ['/gate/unlock', { password: PASSWORD }], ['/gate/unlock', { password: 'nope' }], ['/gate/check', { token: 'x' }]]) {
    const res = await handle(post(path, body), ENV);
    answers.push(await res.text());
  }
  const token = JSON.parse(answers[1]).token;
  for (const text of answers) {
    assert.equal(text.includes(PASSWORD), false);
    assert.equal(text.includes(SECRET), false);
  }
  assert.equal(token.includes(PASSWORD), false);
  assert.equal(token.includes(SECRET), false);
});

test('tokens: expired, altered, from another secret and from an old password are all refused', async () => {
  const nowS = NOW / 1000;
  const { token } = await issueToken(ENV, nowS);
  assert.equal(await verifyToken(token, ENV, nowS), true);
  assert.equal(await verifyToken(token, ENV, nowS + 30 * 86400 - 1), true);
  assert.equal(await verifyToken(token, ENV, nowS + 30 * 86400), false, 'expired');

  const [v, exp, pw, sig] = token.split('.');
  assert.equal(await verifyToken([v, String(Number(exp) + 86400), pw, sig].join('.'), ENV, nowS), false, 'the expiry cannot be extended');
  assert.equal(await verifyToken([v, exp, pw, `${sig.slice(0, -2)}AA`].join('.'), ENV, nowS), false, 'the signature cannot be edited');
  assert.equal(await verifyToken([v, exp, 'AAAAAAAAAAA', sig].join('.'), ENV, nowS), false, 'the fingerprint cannot be edited');
  assert.equal(await verifyToken(token, { ...ENV, GATE_SECRET: `${SECRET}-other` }, nowS), false, 'another secret');
  assert.equal(await verifyToken(token, { ...ENV, SITE_PASSWORD: 'a new password' }, nowS), false, 'changing the password ends every token');
  for (const junk of ['', 'v1', 'v1.1.2', 'v2.9999999999.a.b', 42, null, undefined, {}, `${token}.extra`, 'x'.repeat(400)]) {
    assert.equal(await verifyToken(junk, ENV, nowS), false, String(junk).slice(0, 20));
  }
});

test('GATE_DAYS sets the lifetime, within 1 to 365 days', async () => {
  assert.equal(gateDays({}), 30);
  assert.equal(gateDays({ GATE_DAYS: '7' }), 7);
  assert.equal(gateDays({ GATE_DAYS: '0' }), 30);
  assert.equal(gateDays({ GATE_DAYS: 'abc' }), 30);
  assert.equal(gateDays({ GATE_DAYS: '9999' }), 365);
  const { expiresAt } = await issueToken({ ...ENV, GATE_DAYS: '7' }, 1000);
  assert.equal(expiresAt, 1000 + 7 * 86400);
});

test('/gate/check with a stale token answers 401, and a changed password ends the old tokens at the handler too', async () => {
  const { handle, clock } = makeHandler();
  const { token } = await (await handle(post('/gate/unlock', { password: PASSWORD }), ENV)).json();
  assert.equal((await handle(post('/gate/check', { token }), { ...ENV, SITE_PASSWORD: 'changed' })).status, 401);
  clock.t = NOW + 31 * 86400 * 1000;
  const late = await handle(post('/gate/check', { token }), ENV);
  assert.equal(late.status, 401);
  assert.deepEqual(await late.json(), { valid: false });
});

test('ten wrong passwords from one address block that address, not the others, and the right password is held back too', async () => {
  const { handle, clock } = makeHandler();
  for (let i = 0; i < GATE_LIMITS.unlockMaxWrong; i++) {
    assert.equal((await handle(post('/gate/unlock', { password: `guess ${i}` }, { ip: '198.51.100.1' }), ENV)).status, 401);
  }
  const blocked = await handle(post('/gate/unlock', { password: PASSWORD }, { ip: '198.51.100.1' }), ENV);
  assert.equal(blocked.status, 429);
  const body = await blocked.json();
  assert.equal(body.error, 'rate_limited');
  assert.ok(body.retryAfter > 0 && body.retryAfter <= 600);
  assert.equal(blocked.headers.get('retry-after'), String(body.retryAfter));
  assert.equal(body.token, undefined);
  // another address is unaffected
  assert.equal((await handle(post('/gate/unlock', { password: PASSWORD }, { ip: '198.51.100.2' }), ENV)).status, 200);
  // after the window the first address may try again
  clock.t = NOW + 11 * 60 * 1000;
  assert.equal((await handle(post('/gate/unlock', { password: PASSWORD }, { ip: '198.51.100.1' }), ENV)).status, 200);
});

test('right passwords are not counted: a whole class on one network can all get in', async () => {
  const { handle } = makeHandler();
  for (let i = 0; i < 30; i++) assert.equal((await handle(post('/gate/unlock', { password: PASSWORD }, { ip: '198.51.100.9' }), ENV)).status, 200);
});

test('a page on another site is refused, bad bodies are refused, other routes and methods are 404', async () => {
  const { handle } = makeHandler();
  const evil = await handle(post('/gate/unlock', { password: PASSWORD }, { origin: 'https://evil.example' }), ENV);
  assert.equal(evil.status, 403);
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
  const notJson = await handle(new Request('https://gate.example/gate/unlock', { method: 'POST', headers: { origin: SITE }, body: 'not json' }), ENV);
  assert.equal(notJson.status, 400);
  assert.equal((await handle(post('/gate/unlock', { password: 42 }), ENV)).status, 400);
  assert.equal((await handle(post('/gate/unlock', undefined), ENV)).status, 400);
  const huge = await handle(new Request('https://gate.example/gate/unlock', { method: 'POST', headers: { origin: SITE }, body: JSON.stringify({ password: 'x'.repeat(5000) }) }), ENV);
  assert.equal(huge.status, 400);
  assert.equal((await handle(post('/gate/other', {}), ENV)).status, 404);
  assert.equal((await handle(new Request('https://gate.example/gate/status', { method: 'GET', headers: { origin: SITE } }), ENV)).status, 404);
  const preflight = await handle(new Request('https://gate.example/gate/unlock', { method: 'OPTIONS', headers: { origin: SITE, 'access-control-request-method': 'POST' } }), ENV);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), SITE);
});

test('the gate needs no Claude key, owner or Supabase setting, and the marker routes still need theirs', async () => {
  const { handle } = makeHandler();
  assert.equal((await handle(post('/gate/status', {}), ENV)).status, 200);
  assert.equal((await handle(post('/whoami', {}), ENV)).status, 503); // the owner settings are not set in ENV
});

test('the failure limiter forgets addresses and stays bounded', () => {
  let t = 0;
  const limiter = createFailureLimiter({ max: 2, windowMs: 1000, maxKeys: 3, now: () => t });
  limiter.record('a'); limiter.record('a');
  assert.equal(limiter.peek('a').blocked, true);
  t = 1000;
  assert.equal(limiter.peek('a').blocked, false);
  for (const key of ['b', 'c', 'd', 'e', 'f']) limiter.record(key);
  assert.equal(limiter.peek('f').blocked, false); // a flood of new addresses is not remembered past the bound
});

test('sameBytes compares length and content', () => {
  assert.equal(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 2])), true);
  assert.equal(sameBytes(new Uint8Array([1, 2]), new Uint8Array([1, 3])), false);
  assert.equal(sameBytes(new Uint8Array([1]), new Uint8Array([1, 2])), false);
});
