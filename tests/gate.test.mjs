// Checks the page's side of the password gate: when it opens, locks and re-locks the page, what it keeps on the device, and that it
// holds no password. The Worker is faked; worker/test/gate.test.mjs checks the real checking. Run with:  node tests/gate.test.mjs
import assert from 'node:assert/strict';
import { html, runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['gate'], ['createGate', 'GATE_ENDPOINT', 'GATE_KEY', 'GATE_MESSAGES'], { MARKER_ENDPOINT: '' });
const plain = (x) => JSON.parse(JSON.stringify(x));
const BASE = 'https://gate.example';

function memory() {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}
// `routes` maps "/gate/..." to (body) -> { status, json } or throws for a dead network.
function setup(routes, { now = () => 1_800_000_000_000, storage = memory() } = {}) {
  const calls = [];
  const fetch = async (url, init) => {
    const path = new URL(url).pathname;
    calls.push({ path, body: JSON.parse(init.body), method: init.method });
    const route = routes[path];
    if (!route) throw new Error(`unexpected ${path}`);
    const out = await route(JSON.parse(init.body));
    return new Response(JSON.stringify(out.json ?? {}), { status: out.status ?? 200 });
  };
  return { gate: api.createGate({ endpoint: `${BASE}/`, storage, fetch, now }), calls, storage };
}
const FUTURE = 1_800_000_000 + 86400; // seconds

await test('no service address, no gate: the page opens as it always did, and the shipped page has no address and no password in it', () => {
  assert.equal(api.createGate({ endpoint: '', storage: memory() }), null);
  assert.equal(api.createGate({ endpoint: '  ', storage: memory() }), null);
  assert.equal(api.GATE_ENDPOINT, '');
  assert.ok(!/SITE_PASSWORD\s*[:=]\s*['"][^'"]/.test(html), 'no password is written into the page');
  assert.ok(!/GATE_SECRET\s*[:=]\s*['"][^'"]/.test(html), 'no signing secret is written into the page');
});

await test('begin: the Worker says the gate is off -> open; on -> locked; half set up -> misconfigured; unreachable or odd -> unreachable', async () => {
  const states = [];
  for (const [res, want] of [
    [{ status: 200, json: { required: false } }, 'open'],
    [{ status: 200, json: { required: true } }, 'locked'],
    [{ status: 503, json: { error: 'not_configured', required: true } }, 'misconfigured'],
    [{ status: 502, json: {} }, 'unreachable'],
    [{ status: 200, json: {} }, 'unreachable'],
    [{ status: 200, json: { required: 'yes' } }, 'unreachable'],
  ]) {
    const { gate } = setup({ '/gate/status': () => res });
    states.push(await gate.begin());
    assert.equal(states.at(-1), want, JSON.stringify(res));
  }
  const down = setup({ '/gate/status': () => { throw new TypeError('offline'); } });
  assert.equal(await down.gate.begin(), 'unreachable');
});

await test('unlock: the right password stores the token and opens; the page sends only the password', async () => {
  const { gate, storage, calls } = setup({ '/gate/unlock': (b) => (b.password === 'pw' ? { json: { ok: true, token: 'tok', expiresAt: FUTURE } } : { status: 401, json: { error: 'wrong_password' } }) });
  assert.deepEqual(plain(await gate.unlock('pw')), { ok: true });
  assert.deepEqual(JSON.parse(storage.getItem(api.GATE_KEY)), { token: 'tok', expiresAt: FUTURE });
  assert.deepEqual(Object.keys(calls[0].body), ['password']);
  assert.equal(calls[0].method, 'POST');
});

await test('unlock: wrong password, empty, rate limit, bad setup, network and odd answers each give their own words and store nothing', async () => {
  const cases = [
    [{ status: 401, json: { error: 'wrong_password' } }, api.GATE_MESSAGES.wrong],
    [{ status: 429, json: { error: 'rate_limited', retryAfter: 125 } }, /Wait 3 minutes/],
    [{ status: 429, json: { error: 'rate_limited', retryAfter: 20 } }, /Wait 1 minute,/],
    [{ status: 503, json: { error: 'not_configured' } }, api.GATE_MESSAGES.notConfigured],
    [{ status: 500, json: {} }, api.GATE_MESSAGES.generic],
    [{ status: 200, json: { ok: true } }, api.GATE_MESSAGES.generic], // success without a token is not success
    [{ status: 200, json: { ok: true, token: 'x', expiresAt: 'soon' } }, api.GATE_MESSAGES.generic],
  ];
  for (const [res, want] of cases) {
    const { gate, storage } = setup({ '/gate/unlock': () => res });
    const r = await gate.unlock('anything');
    assert.equal(r.ok, false, JSON.stringify(res));
    if (want instanceof RegExp) assert.match(r.error, want); else assert.equal(r.error, want);
    assert.equal(storage.getItem(api.GATE_KEY), null);
  }
  const { gate, calls } = setup({ '/gate/unlock': () => ({ status: 401 }) });
  assert.equal((await gate.unlock('   ')).error, api.GATE_MESSAGES.empty);
  assert.equal(calls.length, 0, 'an empty password is not sent');
  const down = setup({ '/gate/unlock': () => { throw new TypeError('offline'); } });
  assert.equal((await down.gate.unlock('pw')).error, api.GATE_MESSAGES.network);
  assert.deepEqual(plain(await setup({ '/gate/unlock': () => ({ status: 409, json: { error: 'gate_off' } }) }).gate.unlock('pw')), { ok: true }, 'the gate was switched off meanwhile');
});

await test('a saved token opens the page at once with no call; recheck then asks the Worker and only a 401 locks again', async () => {
  const storage = memory();
  storage.setItem(api.GATE_KEY, JSON.stringify({ token: 'tok', expiresAt: FUTURE }));
  let verdict = { status: 200, json: { valid: true } };
  const { gate, calls } = setup({ '/gate/status': () => { throw new Error('must not ask'); }, '/gate/check': () => verdict }, { storage });
  assert.equal(await gate.begin(), 'open');
  assert.equal(calls.length, 0);
  let lost = 0;
  await gate.recheck(() => { lost++; });
  assert.deepEqual(calls.map((c) => c.path), ['/gate/check']);
  assert.deepEqual(calls[0].body, { token: 'tok' });
  assert.equal(lost, 0);
  verdict = { status: 401, json: { valid: false } };
  await gate.recheck(() => { lost++; });
  assert.equal(lost, 1);
  assert.equal(storage.getItem(api.GATE_KEY), null, 'a refused token is forgotten');
});

await test('recheck while offline, or while the Worker has a bad day, keeps the saved token', async () => {
  for (const verdict of [() => { throw new TypeError('offline'); }, () => ({ status: 503, json: {} }), () => ({ status: 500, json: {} })]) {
    const storage = memory();
    storage.setItem(api.GATE_KEY, JSON.stringify({ token: 'tok', expiresAt: FUTURE }));
    const { gate } = setup({ '/gate/check': verdict }, { storage });
    let lost = 0;
    await gate.recheck(() => { lost++; });
    assert.equal(lost, 0);
    assert.ok(storage.getItem(api.GATE_KEY));
  }
});

await test('an expired or damaged saved token is not used and is removed', async () => {
  for (const saved of [JSON.stringify({ token: 'tok', expiresAt: 1_700_000_000 }), 'not json', JSON.stringify({ token: '', expiresAt: FUTURE }), JSON.stringify({ token: 'tok' }), JSON.stringify(null)]) {
    const storage = memory();
    storage.setItem(api.GATE_KEY, saved);
    const { gate, calls } = setup({ '/gate/status': () => ({ json: { required: true } }) }, { storage });
    assert.equal(await gate.begin(), 'locked', saved);
    assert.deepEqual(calls.map((c) => c.path), ['/gate/status']);
  }
});

await test('storage that throws (private browsing) does not break the gate', async () => {
  const hostile = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const { gate } = setup({ '/gate/status': () => ({ json: { required: true } }), '/gate/unlock': () => ({ json: { ok: true, token: 't', expiresAt: FUTURE } }) }, { storage: hostile });
  assert.equal(await gate.begin(), 'locked');
  assert.deepEqual(plain(await gate.unlock('pw')), { ok: true });
  assert.equal(api.createGate({ endpoint: BASE, storage: null, fetch: async () => new Response('{}') }) !== null, true);
});

done();
