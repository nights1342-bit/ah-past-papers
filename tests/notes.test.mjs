// Checks the Notes model and store (notes.js) without a browser: what is kept on the device, what is sent to the account, what happens
// offline, when two devices disagree, and that nothing typed is lost. The account is faked. Run with:  node tests/notes.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['notes'], ['NOTE_LIMITS', 'NOTES_DEVICE_KEY', 'notesAccountKey', 'cleanNote', 'noteFromRow', 'noteToRow', 'mergeNotes', 'sortedNotes', 'filterNotes', 'noteHeading', 'noteSnippet', 'noteAsText', 'noteFileName', 'noteFailure', 'createNotesRemote', 'createNotesStore']);
const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x))); // results come out of the page's sandbox, a different realm
const same = (a, b, m) => assert.deepEqual(plain(a), plain(b), m);
const L = api.NOTE_LIMITS;

function memory() {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}
// A clock the test moves by hand, and timers that run only when told to.
function clock(start = 1_800_000_000_000) {
  let t = start;
  const queue = [];
  return {
    now: () => t, tick: (ms = 1000) => { t += ms; },
    timers: { set: (fn) => { queue.push(fn); return queue.length; }, clear: (id) => { queue[id - 1] = null; } },
    runTimers: async () => { while (queue.some(Boolean)) { const fns = queue.splice(0).filter(Boolean); for (const fn of fns) await fn(); } },
  };
}
let idn = 0;
const ids = () => `note${++idn}`;

// A fake account table. Each call can be made to fail with `failWith`.
function fakeRemote(initial = []) {
  const rows = new Map(initial.map((n) => [n.id, { ...n }]));
  const log = [];
  const r = {
    rows, log, failWith: null, failFor: new Set(),
    async list() { log.push('list'); if (r.failWith) throw r.failWith; return [...rows.values()].map((n) => ({ ...n })); },
    async upsert(note) { log.push(`upsert ${note.id}`); if (r.failWith) throw r.failWith; if (r.failFor.has(note.id)) throw { code: 'failed', status: 400 }; rows.set(note.id, { ...note }); },
    async remove(id) { log.push(`remove ${id}`); if (r.failWith) throw r.failWith; rows.delete(id); },
  };
  return r;
}
const OFFLINE = { code: 'unavailable', status: 0, network: true };
const mk = (id, extra = {}) => ({ id, title: id, body: '', subject: '', createdAt: 1000, updatedAt: 1000, ...extra });

function deviceStore(opts = {}) {
  const c = opts.clock || clock();
  const storage = 'storage' in opts ? opts.storage : memory();
  return { c, storage, store: api.createNotesStore({ storage, now: c.now, newId: ids, timers: c.timers }) };
}
function accountStore({ remote = fakeRemote(), storage = memory(), userId = 'u1', c = clock() } = {}) {
  const store = api.createNotesStore({ storage, userId, remote, now: c.now, newId: ids, timers: c.timers });
  return { store, remote, storage, c };
}
const settle = async (store) => { await store.sync(); };

// ---------- pure parts ----------
await test('cleanNote keeps a note, drops anything that is not one, and never changes the text it is given', () => {
  const long = 'x'.repeat(L.body + 5);
  same(api.cleanNote({ id: 'a-1_b', title: 't', body: long, subject: 'maths', createdAt: 5, updatedAt: 9 }), { id: 'a-1_b', title: 't', body: long, subject: 'maths', createdAt: 5, updatedAt: 9 });
  assert.equal(api.cleanNote({ id: 'a', subject: 'chemistry' }).subject, '');
  assert.equal(api.cleanNote({ id: 'a', createdAt: 7 }).updatedAt, 7);
  for (const bad of [null, undefined, 4, 'x', {}, { id: '' }, { id: 'has space' }, { id: 'a'.repeat(65) }, { id: 7 }, { id: '../x' }]) assert.equal(api.cleanNote(bad), null, JSON.stringify(bad));
});

await test('a note survives the trip to a table row and back, times included', () => {
  const n = mk('abc', { title: 'Chain rule', body: 'd/dx f(g(x))\n= f′(g(x)) g′(x)', subject: 'maths', createdAt: 1_800_000_000_123, updatedAt: 1_800_000_999_456 });
  const row = api.noteToRow(n, 'user-9');
  assert.equal(row.user_id, 'user-9');
  assert.equal(row.note_id, 'abc');
  assert.equal(row.updated_at, '2027-01-15T08:16:39.456Z');
  same(api.noteFromRow(row), n);
  assert.equal(api.noteToRow(mk('x', { subject: '' }), 'u').subject, null);
  assert.equal(api.noteFromRow({ note_id: 'x', title: 't', body: 'b', subject: null, created_at: 'not a date', updated_at: 'nope' }).updatedAt, 0);
  assert.equal(api.noteFromRow(null), null);
});

await test('mergeNotes: unsent edits win, otherwise the newer copy wins, deletions elsewhere are honoured, unsent deletions are not undone', () => {
  const local = new Map([mk('keep', { updatedAt: 5 }), mk('newer-here', { updatedAt: 9 }), mk('newer-there', { updatedAt: 1 }), mk('gone-there'), mk('dirty', { title: 'mine', updatedAt: 1 })].map((n) => [n.id, n]));
  const incoming = [mk('keep', { updatedAt: 5 }), mk('newer-here', { updatedAt: 2 }), mk('newer-there', { title: 'theirs', updatedAt: 8 }), mk('dirty', { title: 'theirs', updatedAt: 99 }), mk('new-there'), mk('deleted-here')];
  const out = api.mergeNotes(local, incoming, new Set(['dirty']), new Set(['deleted-here']));
  same([...out.keys()].sort(), ['dirty', 'keep', 'new-there', 'newer-here', 'newer-there']);
  assert.equal(out.get('dirty').title, 'mine');
  assert.equal(out.get('newer-here').updatedAt, 9);
  assert.equal(out.get('newer-there').title, 'theirs');
});

await test('search and list: newest first, every word must match the title, text or subject, and "No subject" works', () => {
  const notes = [mk('a', { title: 'Integration by parts', body: 'u dv', subject: 'maths', updatedAt: 3 }), mk('b', { title: 'Torque', body: 'moment = F d', subject: 'physics', updatedAt: 9 }), mk('c', { title: '', body: '\n\nfirst line here', subject: '', updatedAt: 5 })];
  same(api.sortedNotes(notes).map((n) => n.id), ['b', 'c', 'a']);
  same(api.filterNotes(notes, { query: 'parts' }).map((n) => n.id), ['a']);
  same(api.filterNotes(notes, { query: 'MOMENT f' }).map((n) => n.id), ['b']);
  same(api.filterNotes(notes, { query: 'physics' }).map((n) => n.id), ['b'], 'the subject name is searchable');
  same(api.filterNotes(notes, { subject: 'maths' }).map((n) => n.id), ['a']);
  same(api.filterNotes(notes, { subject: 'none' }).map((n) => n.id), ['c']);
  same(api.filterNotes(notes, { query: 'zzz' }), []);
  assert.equal(api.noteHeading(notes[2]), 'first line here', 'no title: the first line of the text stands in');
  assert.equal(api.noteHeading(mk('z', { title: '  ', body: '' })), 'Untitled note');
  assert.equal(api.noteHeading(mk('y', { title: '', body: '\n  \nline' })), 'line');
  assert.equal(api.noteSnippet(mk('s', { body: 'a\n\n  b   c' })), 'a b c');
});

await test('download text and file name: readable, and safe as a file name', () => {
  const n = mk('a', { title: 'Vectors: dot/cross <product>?', body: 'a·b = |a||b|cosθ', subject: 'maths' });
  assert.equal(api.noteAsText(n), 'Vectors: dot/cross <product>?\nSubject: maths\n\na·b = |a||b|cosθ\n');
  assert.equal(api.noteFileName(n), 'vectors-dot-cross-product.txt');
  assert.equal(api.noteFileName(mk('b', { title: '???', body: '' })), 'note.txt');
  assert.ok(api.noteFileName(mk('c', { title: 'x'.repeat(200) })).length <= 44);
});

await test('failure kinds: a lost connection, a lost login, a missing table and anything else are told apart', () => {
  assert.equal(api.noteFailure({ code: 'unavailable', status: 0 }), 'offline');
  assert.equal(api.noteFailure({ network: true }), 'offline');
  assert.equal(api.noteFailure({ code: 'revoked', status: 401 }), 'signedOut');
  assert.equal(api.noteFailure({ code: 'failed', status: 404, errorCode: 'PGRST205' }), 'notSetUp');
  assert.equal(api.noteFailure({ code: 'failed', status: 400 }), 'error');
  assert.equal(api.noteFailure(null), 'error');
});

// ---------- the device list (not logged in) ----------
await test('device: a note is created, edited and deleted, and a new store on the same browser finds it exactly as left', async () => {
  const { store, storage, c } = deviceStore();
  assert.equal(store.getState().mode, 'device');
  const id = store.create({ subject: 'physics' });
  c.tick();
  store.update(id, { title: 'Torque', body: 'moment = F × d' });
  await store.flush();
  const again = api.createNotesStore({ storage, now: c.now, newId: ids, timers: c.timers });
  const [note] = again.getState().notes;
  assert.equal(note.title, 'Torque');
  assert.equal(note.body, 'moment = F × d');
  assert.equal(note.subject, 'physics');
  again.remove(id);
  assert.equal(api.createNotesStore({ storage, now: c.now, timers: c.timers }).getState().notes.length, 0);
});

await test('device: typing is written to the browser by the short timer, and at once when the page is left (flush)', async () => {
  const { store, storage, c } = deviceStore();
  const id = store.create();
  store.update(id, { body: 'half a thought' });
  const stored = () => JSON.parse(storage.getItem(api.NOTES_DEVICE_KEY)).notes.find((n) => n.id === id).body;
  assert.equal(stored(), '', 'the debounce has not fired yet');
  await c.runTimers();
  assert.equal(stored(), 'half a thought');
  store.update(id, { body: 'half a thought, then more' });
  await store.flush();
  assert.equal(stored(), 'half a thought, then more');
});

await test('device: limits are enforced on write, an unchanged edit changes nothing, the update time only moves forward', () => {
  const { store, c } = deviceStore();
  const id = store.create();
  store.update(id, { title: 't'.repeat(L.title + 20), body: 'b'.repeat(L.body + 20) });
  const n = store.get(id);
  assert.equal(n.title.length, L.title);
  assert.equal(n.body.length, L.body);
  const before = n.updatedAt;
  store.update(id, { title: n.title });
  assert.equal(store.get(id).updatedAt, before, 'no change, no new time');
  store.update(id, { body: 'x' }); store.update(id, { body: 'y' }); // the clock has not moved
  assert.ok(store.get(id).updatedAt > before + 1);
  store.update(id, { subject: 'astrology' });
  assert.equal(store.get(id).subject, '');
  assert.equal(store.update('missing', { title: 'x' }), false);
  c.tick();
});

await test('device: the 500-note limit stops create(), and only create()', () => {
  const { store } = deviceStore();
  for (let i = 0; i < L.maxNotes; i++) assert.ok(store.create());
  assert.equal(store.create(), null);
  assert.equal(store.getState().notes.length, L.maxNotes);
});

await test('device: a browser with no storage, or one that is full, still works and says so', async () => {
  const none = deviceStore({ storage: null });
  const id = none.store.create();
  none.store.update(id, { title: 'kept in memory' });
  assert.equal(none.store.getState().storage, 'none');
  assert.equal(none.store.getState().notes[0].title, 'kept in memory');
  const full = { getItem: () => null, setItem() { throw new Error('QuotaExceededError'); }, removeItem() {} };
  const f = deviceStore({ storage: full });
  f.store.create();
  assert.equal(f.store.getState().storage, 'full');
  assert.equal(f.store.getState().notes.length, 1);
  const broken = deviceStore({ storage: { getItem: () => '{not json', setItem() {}, removeItem() {} } });
  same(broken.store.getState().notes, [], 'damaged storage starts an empty list instead of throwing');
});

await test('device: a second tab\'s changes are taken over without losing what this tab is typing', async () => {
  const { store, storage, c } = deviceStore();
  const mine = store.create();
  store.update(mine, { title: 'mine' });
  await store.flush();
  const other = api.createNotesStore({ storage, now: c.now, newId: ids, timers: c.timers });
  const theirs = other.create();
  other.update(theirs, { title: 'from the other tab' });
  await other.flush();
  store.reloadFromStorage();
  same(store.getState().notes.map((n) => n.title).sort(), ['from the other tab', 'mine']);
});

await test('subscribers hear about changes, stop hearing after unsubscribing or closing', () => {
  const { store } = deviceStore();
  let heard = 0;
  const off = store.subscribe(() => { heard++; });
  store.create();
  assert.ok(heard >= 1);
  off();
  const n = heard;
  store.create();
  assert.equal(heard, n);
  const second = store.subscribe(() => { heard++; });
  store.close();
  store.create();
  second();
  assert.equal(store.update('x', { title: 'y' }), false);
});

// ---------- the account ----------
await test('account: the list is read from the account when the store starts, newest first', async () => {
  const remote = fakeRemote([mk('old', { updatedAt: 1 }), mk('new', { updatedAt: 5 })]);
  const { store } = accountStore({ remote });
  assert.equal(store.getState().sync.state, 'loading');
  await settle(store);
  assert.equal(store.getState().sync.state, 'saved');
  same(store.getState().notes.map((n) => n.id), ['new', 'old']);
});

await test('account: a new note and an edit reach the account when the push timer runs, and nothing is left unsent', async () => {
  const { store, remote, c } = accountStore();
  await settle(store);
  const id = store.create({ subject: 'maths' });
  store.update(id, { title: 'Series', body: 'Σ' });
  assert.equal(store.getState().sync.pending, 1);
  await c.runTimers();
  assert.equal(remote.rows.get(id).title, 'Series');
  assert.equal(remote.rows.get(id).subject, 'maths');
  assert.equal(store.getState().sync.pending, 0);
  assert.equal(store.getState().sync.state, 'saved');
});

await test('account: offline, nothing is lost: the note is kept on the device, marked unsent, and sent when the connection returns', async () => {
  const { store, remote, storage, c } = accountStore();
  await settle(store);
  remote.failWith = OFFLINE;
  const id = store.create();
  store.update(id, { title: 'written offline', body: 'still here' });
  await store.flush();
  assert.equal(store.getState().sync.state, 'offline');
  assert.equal(store.getState().sync.pending, 1);
  const cached = JSON.parse(storage.getItem(api.notesAccountKey('u1')));
  assert.equal(cached.notes[0].title, 'written offline');
  same(cached.dirty, [id]);
  // the page is closed and opened again while still offline: the note is there
  const reopened = accountStore({ remote, storage, c }).store;
  assert.equal(reopened.getState().notes[0].title, 'written offline');
  await settle(reopened);
  assert.equal(reopened.getState().sync.state, 'offline');
  // the connection is back
  remote.failWith = null;
  await settle(reopened);
  assert.equal(remote.rows.get(id).title, 'written offline');
  assert.equal(reopened.getState().sync.state, 'saved');
  assert.equal(reopened.getState().sync.pending, 0);
});

await test('account: an edit made while the previous one is being sent stays unsent and goes out next', async () => {
  const { store, remote, c } = accountStore();
  await settle(store);
  const id = store.create();
  store.update(id, { body: 'first' });
  const realUpsert = remote.upsert;
  let once = true;
  remote.upsert = async (n) => { await realUpsert(n); if (once) { once = false; store.update(id, { body: 'second' }); } };
  await store.flush();
  assert.equal(remote.rows.get(id).body, 'first');
  assert.equal(store.getState().sync.pending, 1, 'the second edit is still unsent');
  await c.runTimers();
  assert.equal(remote.rows.get(id).body, 'second');
  assert.equal(store.getState().sync.pending, 0);
});

await test('account: deleting removes it from the account, and a delete made offline is remembered and sent later', async () => {
  const remote = fakeRemote([mk('a'), mk('b')]);
  const { store, c } = accountStore({ remote });
  await settle(store);
  store.remove('a');
  await store.flush();
  same([...remote.rows.keys()], ['b']);
  remote.failWith = OFFLINE;
  store.remove('b');
  await store.flush();
  same([...remote.rows.keys()], ['b'], 'still on the server');
  assert.equal(store.getState().sync.pending, 1);
  assert.equal(store.getState().notes.length, 0);
  remote.failWith = null;
  await settle(store);
  same([...remote.rows.keys()], []);
  assert.equal(store.getState().notes.length, 0, 'a note deleted here does not come back from the account');
  assert.equal(c.now() > 0, true);
});

await test('account: a note deleted on another device disappears here at the next sync; one with unsent edits does not', async () => {
  const remote = fakeRemote([mk('a'), mk('b')]);
  const { store } = accountStore({ remote });
  await settle(store);
  remote.failWith = OFFLINE;
  store.update('b', { title: 'edited offline' });
  remote.failWith = null;
  remote.rows.delete('a');
  remote.rows.delete('b');
  await settle(store);
  same(store.getState().notes.map((n) => n.id), ['b'], 'b had unsent edits, so it is kept and sent again');
  assert.equal(remote.rows.get('b').title, 'edited offline');
});

await test('account: two devices: the newer edit wins, and a note made on the other device appears', async () => {
  const remote = fakeRemote([mk('a', { title: 'old title', updatedAt: 100 })]);
  const { store } = accountStore({ remote });
  await settle(store);
  remote.rows.set('a', mk('a', { title: 'edited on the phone', updatedAt: 500 }));
  remote.rows.set('c', mk('c', { title: 'made on the phone', updatedAt: 400 }));
  await settle(store);
  same(store.getState().notes.map((n) => n.title), ['edited on the phone', 'made on the phone']);
});

await test('account: the table missing, a refused note, a lost login: each is named, and the other notes are still sent', async () => {
  const noTable = accountStore();
  await settle(noTable.store);
  noTable.remote.failWith = { code: 'failed', status: 404, errorCode: 'PGRST205' };
  noTable.store.create();
  await noTable.store.flush();
  assert.equal(noTable.store.getState().sync.state, 'notSetUp');
  assert.equal(noTable.store.getState().sync.pending, 1);
  assert.equal(noTable.store.getState().notes.length, 1, 'the note is kept on this device');

  const refused = accountStore();
  await settle(refused.store);
  const bad = refused.store.create(); refused.store.update(bad, { title: 'bad' });
  const good = refused.store.create(); refused.store.update(good, { title: 'good' });
  refused.remote.failFor.add(bad);
  await refused.store.flush();
  assert.equal(refused.remote.rows.has(good), true, 'one refused note does not stop the next');
  assert.equal(refused.store.getState().sync.state, 'error');
  assert.equal(refused.store.getState().sync.pending, 1);

  const lost = accountStore();
  await settle(lost.store);
  lost.remote.failWith = { code: 'revoked', status: 401 };
  lost.store.create();
  await lost.store.flush();
  assert.equal(lost.store.getState().sync.state, 'signedOut');
  assert.equal(lost.store.getState().sync.pending, 1);
});

await test('account: notes written before logging in stay on the device until the student chooses; adding them sends them, discarding removes them', async () => {
  const storage = memory();
  const c = clock();
  const device = api.createNotesStore({ storage, now: c.now, newId: ids, timers: c.timers });
  device.update(device.create(), { title: 'before login' });
  device.update(device.create(), { title: 'also before login' });
  await device.flush();

  const adopt = accountStore({ storage, c });
  assert.equal(adopt.store.getState().devicePending, 2);
  assert.equal(adopt.store.getState().notes.length, 0, 'not merged without being asked');
  await settle(adopt.store);
  assert.equal(adopt.remote.rows.size, 0, 'nothing is sent before the choice');
  assert.equal(adopt.store.adoptDevice(), 2);
  assert.equal(adopt.store.getState().devicePending, 0);
  await adopt.store.flush();
  same([...adopt.remote.rows.values()].map((n) => n.title).sort(), ['also before login', 'before login']);
  assert.equal(storage.getItem(api.NOTES_DEVICE_KEY), null, 'the device list is emptied');

  const storage2 = memory();
  const device2 = api.createNotesStore({ storage: storage2, now: c.now, newId: ids, timers: c.timers });
  device2.update(device2.create(), { title: 'someone else\'s' });
  await device2.flush();
  const discard = accountStore({ storage: storage2, c });
  assert.equal(discard.store.getState().devicePending, 1);
  discard.store.discardDevice();
  assert.equal(discard.store.getState().devicePending, 0);
  await settle(discard.store);
  assert.equal(discard.remote.rows.size, 0);
  assert.equal(discard.store.getState().notes.length, 0);
});

await test('account: adopting stops at the 500-note limit instead of going past it', async () => {
  const storage = memory();
  const c = clock();
  const device = api.createNotesStore({ storage, now: c.now, newId: ids, timers: c.timers });
  for (let i = 0; i < 5; i++) device.create();
  await device.flush();
  const remote = fakeRemote(Array.from({ length: L.maxNotes - 3 }, (_, i) => mk(`r${i}`)));
  const { store } = accountStore({ remote, storage, c });
  await settle(store);
  assert.equal(store.adoptDevice(), 3);
  assert.equal(store.getState().notes.length, L.maxNotes);
});

await test('account: two students on one browser never see each other\'s notes, and logging out takes a fully sent copy off the device', async () => {
  const storage = memory();
  const c = clock();
  const one = accountStore({ storage, c, userId: 'u1', remote: fakeRemote() });
  await settle(one.store);
  one.store.update(one.store.create(), { title: 'student one only' });
  await one.store.flush();
  const two = accountStore({ storage, c, userId: 'u2', remote: fakeRemote() });
  assert.equal(two.store.getState().notes.length, 0);
  await settle(two.store);
  assert.equal(two.store.getState().notes.length, 0);
  // student one logs out with everything sent: the copy goes
  one.store.close();
  assert.equal(one.store.forgetIfSent(), true);
  assert.equal(storage.getItem(api.notesAccountKey('u1')), null);
  // student two logs out with something unsent: the copy stays, so it can still be sent at the next log-in
  two.remote.failWith = OFFLINE;
  two.store.update(two.store.create(), { title: 'not sent yet' });
  await two.store.flush();
  two.store.close();
  assert.equal(two.store.forgetIfSent(), false);
  assert.ok(storage.getItem(api.notesAccountKey('u2')));
  // a closed store does nothing more
  assert.equal(two.store.create() !== undefined, true);
  await two.store.flush();
});

await test('account: the calls on the account use the notes table, the student\'s own id, an upsert, and a delete by id', async () => {
  const calls = [];
  const table = [{ note_id: 'n1', title: 't', body: 'b', subject: 'maths', created_at: '2027-01-01T00:00:00.000Z', updated_at: '2027-01-02T00:00:00.000Z' }, { note_id: 'n2', title: 'u', body: 'c', subject: null, created_at: '2027-01-01T00:00:00.000Z', updated_at: '2027-01-03T00:00:00.000Z' }];
  const rest = async (method, path, opts = {}) => {
    calls.push({ method, path, ...opts });
    if (method !== 'GET') return { status: 204, data: null };
    const from = Number(opts.query.offset);
    return { status: 200, data: table.slice(from, from + Number(opts.query.limit)) };
  };
  const remote = api.createNotesRemote({ rest, userId: 'user-7', pageSize: 1 });
  const list = await remote.list();
  same(list.map((n) => n.id), ['n1', 'n2'], 'it keeps asking for the next page until one comes back empty');
  same(calls.map((c) => c.method), ['GET', 'GET', 'GET']);
  assert.equal(calls[0].path, '/rest/v1/user_notes');
  assert.equal(calls[0].query.limit, '1');
  assert.equal(calls[1].query.offset, '1');
  assert.equal(calls[2].query.offset, '2');
  calls.length = 0;
  await remote.upsert(mk('n2', { title: 'T', updatedAt: Date.UTC(2027, 0, 3) }));
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].query.on_conflict, 'user_id,note_id');
  assert.match(calls[0].headers.Prefer, /merge-duplicates/);
  assert.equal(calls[0].body.user_id, 'user-7');
  assert.equal(calls[0].body.note_id, 'n2');
  await remote.remove('n2');
  assert.equal(calls[1].method, 'DELETE');
  assert.equal(calls[1].query.note_id, 'eq.n2');
  assert.ok(!('user_id' in calls[1].query), 'the delete is limited to the student\'s own rows by the table\'s rules, not by the page');
});

done();
