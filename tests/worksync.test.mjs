// Checks how written working, notes and daily counts are kept and joined between devices (the workSync.js section of index.html).
// Run with:  node tests/worksync.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { mergeWork, mergeHome, homeText, createWorkStore, createWorkRemote } = runSections(['workSync'], ['mergeWork', 'mergeHome', 'homeText', 'createWorkStore', 'createWorkRemote'], {
  Blob, setTimeout, clearTimeout,
  noteFailure: (e) => (e && e.code === 'unavailable' ? 'offline' : e && e.status === 404 ? 'notSetUp' : 'error'),
});
const { test, done } = counter();

const stroke = (n) => ({ t: 'p', k: 'pen', c: '#f5f5f7', w: 0.003, p: [n, n] });
const work = (ns, { note = '', height = 420, paper = 'lines' } = {}) => JSON.stringify({ v: 1, height, note, paper, board: JSON.stringify({ v: 1, paper: 'plain', items: ns.map(stroke) }) });
const strokes = (body) => (body ? JSON.parse(JSON.parse(body).board).items.map((i) => i.p[0]) : []);
const noteOf = (body) => JSON.parse(body).note;

function shelf() {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}
function drawer() {
  const m = new Map();
  return { m, get: async (k) => m.get(k) || null, put: async (k, b) => { m.set(k, b); }, delete: async (k) => { m.delete(k); }, keys: async () => [...m.keys()] };
}
// The table, as the page's calls see it.
function table() {
  const t = { rows: new Map(), down: null, saves: 0 };
  t.rest = async (method, path, { query = {}, body } = {}) => {
    if (t.down) throw t.down;
    const item = body && body.item ? body.item : query.item.slice(3);
    const row = t.rows.get(item);
    if (method === 'GET') return { data: row && query.rev !== `neq.${row.rev}` ? [row] : [] };
    t.saves++;
    if (method === 'POST') { if (row) throw { status: 409, code: 'failed' }; t.rows.set(item, { body: body.body, rev: body.rev }); return { data: null }; }
    if (!row || query.rev !== `eq.${row.rev}`) return { data: [] };
    t.rows.set(item, { body: body.body, rev: body.rev });
    return { data: [{ rev: body.rev }] };
  };
  return t;
}
const Q = 'maths-2025-p2__3';
function device(t, userId = 'u1', { storage = shelf(), files = drawer() } = {}) {
  const store = createWorkStore({ storage, files, userId, remote: userId ? createWorkRemote({ rest: t.rest, userId }) : null, pushDelayMs: 1e6 });
  return { store, storage, files };
}

await test('joining: additions on both sides are kept, and what either side rubbed out goes', () => {
  assert.deepEqual(strokes(mergeWork(work([1, 2]), work([1, 2, 3]), work([1, 2, 4]))), [1, 2, 4, 3]);
  assert.deepEqual(strokes(mergeWork(work([1, 2]), work([1, 3]), work([1, 2, 4]))), [1, 4, 3]);
  assert.equal(mergeWork(work([1]), '', work([1])), '', 'cleared here, untouched there');
  assert.equal(mergeWork(work([1]), work([1]), ''), '', 'cleared there, untouched here');
  assert.deepEqual(strokes(mergeWork(work([1]), '', work([1, 2]))), [2], 'cleared here while something was added there');
  assert.deepEqual(strokes(mergeWork('', 'not json', work([5]))), [5], 'damaged text never loses the good side');
});

await test('joining: a note changed on one side wins, and changed on both keeps both', () => {
  const m = (b, o, t) => noteOf(mergeWork(work([1], { note: b }), work([1, 2], { note: o }), work([1, 3], { note: t })));
  assert.equal(m('a', 'a', 'b'), 'b');
  assert.equal(m('a', 'c', 'a'), 'c');
  assert.equal(m('a', 'mine', 'theirs'), 'theirs\nmine');
  assert.equal(m('a', 'a longer', 'a long'), 'a longer');
});

await test('counts: joining gives the same text either way round, counts a question once, and keeps the newest place', () => {
  const a = homeText({ days: { '2026-12-21': 4, '2026-12-22': 2 }, today: '2026-12-22', keys: ['q1', 'q2'], last: { subject: 'maths', id: 'x', i: 1, t: 5 } });
  const b = homeText({ days: { '2026-12-20': 1, '2026-12-22': 2 }, today: '2026-12-22', keys: ['q2', 'q3'], last: { subject: 'physics', id: 'y', i: 2, t: 9 } });
  assert.equal(mergeHome(a, b), mergeHome(b, a));
  const m = JSON.parse(mergeHome(a, b));
  assert.deepEqual(m.days, { '2026-12-20': 1, '2026-12-21': 4, '2026-12-22': 3 });
  assert.equal(m.last.id, 'y');
  assert.equal(mergeHome(a, ''), a);
  assert.equal(homeText({ days: { nonsense: 4, '2026-12-22': -1 } }), '');
});

await test('two devices: working goes up, comes down, and writing on both at once keeps both', async () => {
  const t = table();
  const a = device(t); const b = device(t);
  await a.store.put(Q, work([1])); await a.store.flush();
  assert.equal(a.store.status(), 'saved');
  await b.store.pull(Q);
  assert.deepEqual(strokes(await b.store.get(Q)), [1]);
  await a.store.put(Q, work([1, 2]), work([1]));
  await b.store.put(Q, work([1, 3]), work([1]));
  await a.store.flush(); await b.store.flush(); await a.store.pull(Q);
  assert.deepEqual(strokes(await a.store.get(Q)).sort(), [1, 2, 3]);
  assert.equal(await a.store.get(Q), await b.store.get(Q));
  await a.store.put(Q, '', await a.store.get(Q)); await a.store.flush(); await b.store.pull(Q);
  assert.equal(await b.store.get(Q), '', 'clearing it follows too');
});

await test('a save made from an out-of-date page is joined, not written over the newer working', async () => {
  const t = table();
  t.rows.set(Q, { body: work([1, 2]), rev: 4 });
  const { store } = device(t);
  await store.pull(Q);
  const kept = await store.put(Q, work([9]), ''); // the page was still blank when the student began
  assert.deepEqual(strokes(kept), [1, 2, 9]);
  await store.flush();
  assert.deepEqual(strokes(t.rows.get(Q).body), [1, 2, 9]);
});

await test('offline: working is kept, remembered as unsent over a reload, and sent later', async () => {
  const t = table();
  t.down = { code: 'unavailable', status: 0 };
  const a = device(t);
  await a.store.put(Q, work([1])); await a.store.flush();
  assert.equal(a.store.status(), 'offline');
  assert.equal(await a.store.forgetIfSent(), false, 'unsent working is never cleared away');
  t.down = null;
  const again = device(t, 'u1', a);
  await again.store.sync();
  assert.deepEqual(strokes(t.rows.get(Q).body), [1]);
  assert.equal(await again.store.forgetIfSent(), true);
  assert.equal(a.files.m.size, 0);
});

await test('no table yet: it says so and keeps everything here', async () => {
  const t = table();
  t.down = { code: 'failed', status: 404 };
  const { store } = device(t);
  await store.put(Q, work([1])); await store.flush();
  assert.equal(store.status(), 'notSetUp');
  assert.deepEqual(strokes(await store.get(Q)), [1]);
});

await test('one item the account refuses does not hold up the others', async () => {
  const t = table();
  const rest = t.rest;
  t.rest = (m, p, o) => { if (o.body && o.body.item === 'bad') return Promise.reject({ code: 'failed', status: 400 }); return rest(m, p, o); };
  const { store } = device(t);
  await store.put('bad', work([1])); await store.put(Q, work([2])); await store.flush();
  assert.equal(store.status(), 'error');
  assert.ok(t.rows.has(Q));
});

await test('before logging in: working waits for a choice, is joined with the account when added, and is left alone otherwise', async () => {
  const t = table();
  t.rows.set(Q, { body: work([1]), rev: 1 });
  const out = device(t, null);
  await out.store.put(Q, work([7]));
  out.storage.setItem('ah-activity-v1', JSON.stringify({ days: { '2026-12-22': 1 }, today: '2026-12-22', keys: [Q] }));
  const a = device(t, 'u1', out);
  await a.store.sync(); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual({ ...a.store.waiting() }, { questions: 1, counts: true });
  await a.store.pull(Q);
  assert.deepEqual(strokes(await a.store.get(Q)), [1], 'not mixed in without being asked');
  await a.store.adoptDevice(); await a.store.flush();
  assert.deepEqual(strokes(t.rows.get(Q).body).sort(), [1, 7]);
  assert.match(t.rows.get('home').body, /"2026-12-22":1/);
  assert.deepEqual({ ...a.store.waiting() }, { questions: 0, counts: false });

  const out2 = device(t, null);
  await out2.store.put(Q, work([8]));
  const b = device(t, 'u2', out2);
  await b.store.sync(); await b.store.leaveDevice();
  assert.ok(out2.files.m.has(Q), 'nothing is deleted');
  const b2 = device(t, 'u2', out2);
  await b2.store.sync(); await new Promise((r) => setTimeout(r, 5));
  assert.equal(b2.store.waiting().questions, 0, 'and it is not asked again');
});

await test('nothing changed: opening and syncing send nothing', async () => {
  const t = table();
  t.rows.set(Q, { body: work([1]), rev: 3 });
  const { store } = device(t);
  await store.pull(Q); await store.pull(Q); await store.sync();
  assert.equal(t.saves, 0);
});

done();
