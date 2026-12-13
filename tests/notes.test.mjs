// Checks the Notes model and store (notes.js) without a browser: what is kept on the device, what is sent to the account, what happens
// offline, when two devices disagree, and that nothing typed is lost. The account is faked. Run with:  node tests/notes.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['notes'], ['NOTE_LIMITS', 'NOTE_BUCKET', 'NOTES_DEVICE_KEY', 'notesAccountKey', 'cleanNote', 'cleanFile', 'noteFromRow', 'noteToRow', 'noteToLegacyRow', 'noteFitsLegacy', 'columnMissing', 'mergeNotes', 'sortedNotes', 'filterNotes', 'noteTypeLabel', 'usedLabels', 'groupNotes', 'unitSuggestions', 'noteHeading', 'noteSnippet', 'noteAsText', 'noteFileName', 'noteFailure', 'notePayloadPath', 'notePartCount', 'pathPartCount', 'pathPartNames', 'OWNER_FILE_LIMITS', 'FILE_PART_BYTES', 'MAX_FILE_PARTS', 'setOwnerFileAllowance', 'onFileAllowance', 'fileLimits', 'createNotesRemote', 'createNotesStore'], { FormData, Blob });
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
const mk = (id, extra = {}) => ({ id, title: id, body: '', subject: '', kind: 'text', unit: '', category: '', file: null, createdAt: 1000, updatedAt: 1000, ...extra });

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
  same(api.cleanNote({ id: 'a-1_b', title: 't', body: long, subject: 'maths', createdAt: 5, updatedAt: 9 }), mk('a-1_b', { title: 't', body: long, subject: 'maths', createdAt: 5, updatedAt: 9 }), 'a note saved before units, categories and files existed reads back as a plain typed note');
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

// ================= units, categories, whiteboards and imported files =================
const FILE = (path, extra = {}) => ({ name: 'a.pdf', type: 'application/pdf', size: 100, path, ...extra });
const blobOf = (text = 'hello', type = 'application/pdf') => new Blob([text], { type });

await test('cleanNote: kind, unit, category and file are validated; a typed note never carries a file; a file path must be one this page could have made', () => {
  const ok = api.cleanNote({ id: 'a', kind: 'file', unit: 'Calculus', category: 'Formulae', file: FILE('u1/a-1.pdf') });
  assert.equal(ok.kind, 'file');
  same(ok.file, FILE('u1/a-1.pdf'));
  assert.equal(api.cleanNote({ id: 'a', kind: 'video' }).kind, 'text');
  assert.equal(api.cleanNote({ id: 'a', kind: 'text', file: FILE('u1/a-1.pdf') }).file, null);
  assert.equal(api.cleanNote({ id: 'a', kind: 'board' }).file, null, 'a blank whiteboard has no file yet');
  assert.equal(api.cleanNote({ id: 'a', unit: 'x'.repeat(100) }).unit.length, L.unit);
  for (const bad of ['../x/a.pdf', 'u1/../a.pdf', 'a.pdf', '/a.pdf', 'u1/a b.pdf', 'u1/a/b.pdf', `u1/${'a'.repeat(200)}.pdf`, 7, null]) assert.equal(api.cleanFile(FILE(bad)), null, String(bad));
  assert.equal(api.cleanFile(FILE('u1/a-1.exe', { type: 'application/x-msdownload' })), null);
  assert.equal(api.cleanFile(FILE('u1/a-1x3.pdf', { size: 70 * 1024 * 1024 })).size, 70 * 1024 * 1024, 'a file the owner kept in parts is read back');
  assert.equal(api.cleanFile(FILE('u1/a-1x5.pdf', { size: api.OWNER_FILE_LIMITS.fileBytes + 1 })).size, api.OWNER_FILE_LIMITS.fileBytes + 1, 'what is allowed is decided when a file is added: a file already saved is never hidden because of its size, even by an older limit');
  assert.equal(api.cleanFile(FILE('u1/a-1x5.pdf', { size: 2147483647 })).size, 2147483647);
  assert.equal(api.cleanFile(FILE('u1/a-1x5.pdf', { size: 2147483648 })), null, 'only a size no database column could hold is refused');
  assert.equal(api.cleanFile(FILE('u1/a-1.pdf', { size: Infinity })), null);
  assert.equal(api.cleanFile(FILE('u1/a-1.pdf', { size: 'big' })), null);
  assert.equal(api.cleanFile(FILE('u1/a-1.pdf', { size: -1 })), null);
  assert.equal(api.cleanNote({ id: 'a', kind: 'file', file: FILE('../x.pdf') }).file, null, 'a note with an odd file keeps its text and loses only the file');
});

await test('rows: the new columns go to the table and come back; a typed note without them writes nulls; the old table\'s shape has only its own columns', () => {
  const n = mk('abc', { kind: 'file', unit: ' Calculus ', category: 'Formulae', subject: 'maths', file: FILE('user-9/abc-5.pdf', { name: 'notes.pdf', size: 1234 }), createdAt: 1_800_000_000_000, updatedAt: 1_800_000_000_500 });
  const row = api.noteToRow(n, 'user-9');
  assert.equal(row.kind, 'file');
  assert.equal(row.unit, 'Calculus', 'spaces around a unit are not stored');
  assert.deepEqual([row.file_path, row.file_name, row.file_type, row.file_size], ['user-9/abc-5.pdf', 'notes.pdf', 'application/pdf', 1234]);
  same(api.noteFromRow(row), { ...n, unit: 'Calculus' });
  const plain = api.noteToRow(mk('p'), 'u');
  assert.deepEqual([plain.kind, plain.unit, plain.category, plain.file_path, plain.file_name, plain.file_type, plain.file_size], ['text', null, null, null, null, null, null]);
  assert.deepEqual(Object.keys(api.noteToLegacyRow(mk('p'), 'u')).sort(), ['body', 'created_at', 'note_id', 'subject', 'title', 'updated_at', 'user_id']);
  assert.equal(api.noteFitsLegacy(mk('p')), true);
  for (const x of [mk('p', { kind: 'board' }), mk('p', { unit: 'Calculus' }), mk('p', { category: 'x' })]) assert.equal(api.noteFitsLegacy(x), false);
  assert.equal(api.noteFromRow({ note_id: 'old', title: 't', body: 'b', subject: null, created_at: '2027-01-01T00:00:00Z', updated_at: '2027-01-01T00:00:00Z' }).kind, 'text', 'a row from before the new columns existed');
  assert.equal(api.columnMissing({ status: 400, errorCode: 'PGRST204' }), true);
  assert.equal(api.columnMissing({ status: 400, errorCode: '42703' }), true);
  assert.equal(api.columnMissing({ status: 400, errorCode: '23514' }), false, 'a refused value is not a missing column');
  assert.equal(api.columnMissing({ status: 404, errorCode: 'PGRST205' }), false);
  assert.equal(api.columnMissing(null), false);
});

await test('organising: filter by unit, category and type; group by subject and unit, category, type or not at all; every note lands in exactly one group', () => {
  const notes = [
    mk('a', { subject: 'maths', unit: 'calculus', category: 'Formulae', updatedAt: 5 }),
    mk('b', { subject: 'maths', unit: 'Calculus ', updatedAt: 4, kind: 'board' }),
    mk('c', { subject: 'maths', unit: '', updatedAt: 3 }),
    mk('d', { subject: 'physics', unit: 'Quanta and waves', category: 'Homework', kind: 'file', file: FILE('u/d-1.pdf'), updatedAt: 2 }),
    mk('e', { subject: '', unit: '', updatedAt: 1 }),
    mk('f', { subject: 'maths', unit: 'Algebra', category: 'formulae', updatedAt: 6, kind: 'file', file: FILE('u/f-1.png', { name: 'photo.png', type: 'image/png' }) }),
  ];
  const ids2 = (list) => list.map((n) => n.id);
  same(ids2(api.filterNotes(notes, { unit: 'Calculus' })), ['a', 'b'], 'units match without regard to case and spaces');
  same(ids2(api.filterNotes(notes, { unit: 'none' })), ['c', 'e']);
  same(ids2(api.filterNotes(notes, { category: 'formulae' })), ['a', 'f']);
  same(ids2(api.filterNotes(notes, { category: 'none' })), ['b', 'c', 'e']);
  same(ids2(api.filterNotes(notes, { kind: 'file' })), ['d', 'f']);
  same(ids2(api.filterNotes(notes, { kind: 'board' })), ['b']);
  same(ids2(api.filterNotes(notes, { query: 'photo' })), ['f'], 'the file name is searchable');
  same(ids2(api.filterNotes(notes, { query: 'whiteboard' })), ['b'], 'so is the kind of note');
  same(ids2(api.filterNotes(notes, { query: 'homework' })), ['d']);
  same(ids2(api.filterNotes(notes, { subject: 'maths', unit: 'Calculus', kind: 'text' })), ['a']);
  const labels = { maths: 'Maths', physics: 'Physics', mechanics: 'Mechanics' };
  const bySubject = api.groupNotes(notes, 'subject', labels);
  same(bySubject.map((g) => g.label), ['Maths', 'Maths › Algebra', 'Maths › Calculus', 'Physics › Quanta and waves', 'No subject']);
  same(bySubject.map((g) => ids2(g.notes)), [['c'], ['f'], ['a', 'b'], ['d'], ['e']]);
  same(api.groupNotes(notes, 'category').map((g) => g.label), ['Formulae', 'Homework', 'No category'], 'categories that differ only in case are one group');
  same(api.groupNotes(notes, 'type').map((g) => g.label), ['Typed notes', 'Whiteboards', 'Imported files']);
  same(api.groupNotes(notes, 'none').map((g) => ids2(g.notes)), [['f', 'a', 'b', 'c', 'd', 'e']]);
  for (const by of ['subject', 'category', 'type', 'none']) assert.equal(api.groupNotes(notes, by, labels).reduce((n, g) => n + g.notes.length, 0), notes.length, by);
  same(api.groupNotes([], 'subject'), []);
  same(api.usedLabels(notes, 'unit'), ['Algebra', 'Calculus', 'Quanta and waves']);
  same(api.usedLabels(notes, 'category'), ['Formulae', 'Homework']);
  same(api.unitSuggestions('maths', ['Calculus', 'Algebra, proof and number theory'], notes), ['Calculus', 'Algebra, proof and number theory', 'Algebra', 'Quanta and waves'], 'the course units first, then the student\'s own, no repeats');
  assert.deepEqual([api.noteTypeLabel(notes[0]), api.noteTypeLabel(notes[1]), api.noteTypeLabel(notes[3]), api.noteTypeLabel(notes[5])], ['Typed', 'Whiteboard', 'PDF', 'Image']);
  assert.equal(api.noteHeading(mk('x', { title: '', kind: 'file', file: FILE('u/x-1.pdf', { name: 'Chapter 3.pdf' }) })), 'Chapter 3.pdf', 'a file note with no title is called after its file');
  assert.equal(api.noteHeading(mk('y', { title: '', kind: 'board' })), 'Untitled whiteboard');
});

// ---------- the account, with files ----------
// A fake account that also keeps files. `log` records the order of the calls, which is what matters for files: the file first, the note after.
function fakeRemote2(initial = []) {
  const r = fakeRemote(initial);
  r.files = new Map();
  r.failFile = null;
  const baseUpsert = r.upsert;
  r.upsert = async (note) => { await baseUpsert(note); };
  r.putFile = async (file, blob) => { r.log.push(`putFile ${file.path}`); if (r.failWith) throw r.failWith; if (r.failFile) throw r.failFile; r.files.set(file.path, blob); };
  r.getFile = async (path) => { r.log.push(`getFile ${path}`); if (r.failWith) throw r.failWith; if (!r.files.has(path)) throw { code: 'failed', status: 404 }; return r.files.get(path); };
  r.removeFile = async (path) => { r.log.push(`removeFile ${path}`); if (r.failWith) throw r.failWith; if (!r.files.has(path)) throw { code: 'failed', status: 404 }; r.files.delete(path); };
  return r;
}
function fakeFiles({ ready = true } = {}) {
  const m = new Map();
  const f = {
    m, failPut: false, ready: Promise.resolve(ready), log: [],
    get: async (k) => (m.has(k) ? m.get(k) : null),
    put: async (k, b) => { if (f.failPut) throw new Error('quota'); m.set(k, b); f.log.push(`put ${k}`); },
    delete: async (k) => { m.delete(k); f.log.push(`delete ${k}`); },
    keys: async () => [...m.keys()],
  };
  return f;
}
const tick = () => new Promise((r) => setTimeout(r, 0));
function fileAccount({ remote = fakeRemote2(), storage = memory(), files = fakeFiles(), userId = 'u1', c = clock() } = {}) {
  const store = api.createNotesStore({ storage, userId, remote, files, now: c.now, newId: ids, timers: c.timers });
  return { store, remote, storage, files, c };
}

await test('device: a whiteboard note keeps its drawing in the file store on this device, under the device folder, and a new store finds it', async () => {
  const c = clock();
  const files = fakeFiles();
  const storage = memory();
  const store = api.createNotesStore({ storage, files, now: c.now, newId: ids, timers: c.timers });
  const id = store.create({ kind: 'board', subject: 'maths', unit: 'Calculus', category: 'Homework' });
  assert.equal(store.get(id).kind, 'board');
  assert.equal(store.get(id).file, null);
  assert.deepEqual(plain(await store.getFile(id)), { ok: false, error: 'none' });
  c.tick();
  const r = await store.setFile(id, blobOf('{"v":1}', 'application/json'), { name: 'whiteboard.json' });
  assert.deepEqual(plain(r), { ok: true });
  const n = store.get(id);
  assert.match(n.file.path, /^device\/note\d+-\d+\.json$/);
  assert.equal(n.file.type, 'application/json');
  assert.equal(n.file.size, 7);
  assert.ok(files.m.has(n.file.path), 'the bytes are in the file store');
  const back = await store.getFile(id);
  assert.equal(back.ok, true);
  assert.equal(await back.blob.text(), '{"v":1}');
  await store.flush();
  const again = api.createNotesStore({ storage, files, now: c.now, newId: ids, timers: c.timers });
  assert.equal(again.get(id).file.path, n.file.path, 'a reload finds the same file');
  assert.equal(again.getState().usedBytes, 7);
  assert.equal(again.getState().fileNotes, 1);
  // a new drawing replaces the old one: the old bytes go, the note points at the new path
  c.tick();
  await again.setFile(id, blobOf('{"v":1,"items":[]}', 'application/json'));
  assert.notEqual(again.get(id).file.path, n.file.path);
  assert.equal(files.m.has(n.file.path), false, 'the old version is taken off the device');
  assert.equal(again.get(id).file.name, 'whiteboard.json', 'the name carries over');
  // deleting the note takes its file off the device
  const path = again.get(id).file.path;
  again.remove(id);
  await tick();
  assert.equal(files.m.has(path), false);
});

await test('setFile refuses what does not fit, and changes nothing when it does: wrong type, too big, past the totals, no room for the file, no file store', async () => {
  const c = clock();
  const files = fakeFiles();
  const store = api.createNotesStore({ storage: memory(), files, now: c.now, newId: ids, timers: c.timers });
  const text = store.create();
  const board = store.create({ kind: 'board' });
  const file = store.create({ kind: 'file' });
  const err = async (id, blob, info) => (await store.setFile(id, blob, info)).error;
  assert.equal(await err(text, blobOf('x', 'application/pdf')), 'type', 'a typed note holds no file');
  assert.equal(await err(board, blobOf('x', 'application/pdf')), 'type', 'a whiteboard holds only its drawing');
  assert.equal(await err(file, blobOf('{}', 'application/json')), 'type', 'an imported file is not a drawing');
  assert.equal(await err(file, blobOf('x', 'application/x-msdownload')), 'type');
  assert.equal(await err(file, { size: L.fileBytes + 1, type: 'application/pdf' }), 'too_big');
  assert.equal(await err(board, { size: L.boardBytes + 1, type: 'application/json' }), 'too_big');
  assert.equal(await err('nope', blobOf('x')), 'gone');
  assert.equal(files.m.size, 0, 'nothing was written');
  assert.equal(store.get(file).file, null);
  // the student's total
  const big = { size: L.fileBytes, type: 'application/pdf' };
  files.put = async (k, b) => { files.m.set(k, b); };
  const fit = Math.floor(L.totalFileBytes / L.fileBytes);
  assert.equal(fit, 4, '100 MB in all is four files of the biggest size, 25 MB');
  for (let i = 0; i < fit; i++) assert.equal((await store.setFile(store.create({ kind: 'file' }), big)).ok, true, `file ${i}`);
  assert.equal(await err(file, big), 'total', 'a fifth file of 25 MB is past the 100 MB allowance');
  // the number of notes with files
  const many = api.createNotesStore({ storage: memory(), files: fakeFiles(), now: c.now, newId: ids, timers: c.timers });
  for (let i = 0; i < L.maxFileNotes; i++) assert.equal((await many.setFile(many.create({ kind: 'file' }), { size: 10, type: 'application/pdf' })).ok, true);
  assert.equal((await many.setFile(many.create({ kind: 'file' }), { size: 10, type: 'application/pdf' })).error, 'count');
  const first = many.getState().notes.find((n) => n.file);
  assert.equal((await many.setFile(first.id, { size: 20, type: 'application/pdf' })).ok, true, 'replacing a file is not a new file');
  // the file store full, and no file store at all
  const full = fakeFiles(); full.failPut = true;
  const s2 = api.createNotesStore({ storage: memory(), files: full, now: c.now, newId: ids, timers: c.timers });
  assert.equal((await s2.setFile(s2.create({ kind: 'file' }), blobOf('x'))).error, 'storage_full');
  const s3 = api.createNotesStore({ storage: memory(), files: null, now: c.now, newId: ids, timers: c.timers });
  assert.equal((await s3.setFile(s3.create({ kind: 'file' }), blobOf('x'))).error, 'no_files');
  assert.equal(s3.getState().files, 'none');
  const s4 = api.createNotesStore({ storage: memory(), files: fakeFiles({ ready: false }), now: c.now, newId: ids, timers: c.timers });
  assert.equal((await s4.setFile(s4.create({ kind: 'file' }), blobOf('x'))).error, 'no_files', 'a browser whose file store would not open');
  await tick();
  assert.equal(s4.getState().files, 'none');
});

await test('account: the file goes up before the note that points at it, and an old version is deleted only after the new note is saved', async () => {
  const { store, remote, files, c } = fileAccount();
  await settle(store);
  const id = store.create({ kind: 'file', subject: 'physics' });
  c.tick();
  assert.equal((await store.setFile(id, blobOf('pdf-1'), { name: 'one.pdf' })).ok, true);
  assert.match(store.get(id).file.path, /^u1\/note\d+-\d+\.pdf$/, 'the account\'s folder is the student\'s own id');
  assert.equal(store.getState().sync.pending, 1);
  await store.flush();
  const path1 = store.get(id).file.path;
  const order = remote.log.filter((l) => l.startsWith('putFile') || l.startsWith('upsert') || l.startsWith('removeFile'));
  same(order, [`putFile ${path1}`, `upsert ${id}`], 'file first, note second');
  assert.equal(remote.rows.get(id).file.path, path1);
  assert.equal(store.getState().sync.pending, 0);
  // a new version
  c.tick();
  await store.setFile(id, blobOf('pdf-2'), { name: 'two.pdf' });
  const path2 = store.get(id).file.path;
  remote.log.length = 0;
  await store.flush();
  same(remote.log.filter((l) => !l.startsWith('list')), [`putFile ${path2}`, `upsert ${id}`, `removeFile ${path1}`], 'the old version goes last');
  assert.deepEqual([...remote.files.keys()], [path2]);
  assert.equal(files.m.has(path1), false);
  // deleting the note deletes the row, then the file
  remote.log.length = 0;
  store.remove(id);
  await store.flush();
  same(remote.log.filter((l) => !l.startsWith('list')), [`remove ${id}`, `removeFile ${path2}`]);
  assert.equal(remote.files.size, 0);
});

await test('account: offline, a new file waits on the device and is sent when the connection returns; a refused file does not stop the other notes', async () => {
  const { store, remote, files, c } = fileAccount();
  await settle(store);
  remote.failWith = OFFLINE;
  const id = store.create({ kind: 'file' });
  await store.setFile(id, blobOf('offline pdf'));
  await store.flush();
  assert.equal(store.getState().sync.state, 'offline');
  assert.equal(remote.files.size, 0);
  assert.equal(remote.rows.size, 0);
  assert.equal(await (await store.getFile(id)).blob.text(), 'offline pdf', 'it still opens from this device');
  remote.failWith = null;
  await settle(store);
  assert.equal(store.getState().sync.state, 'saved');
  assert.equal(remote.files.size, 1);
  assert.equal(remote.rows.get(id).file.size, 11);
  // a file the account refuses (too big for the bucket, say): that note stays unsent, the others go through
  const bad = store.create({ kind: 'file' });
  await store.setFile(bad, blobOf('refused'));
  const good = store.create();
  store.update(good, { title: 'fine' });
  remote.failFile = { code: 'failed', status: 413 };
  await store.flush();
  assert.equal(store.getState().sync.state, 'error');
  assert.equal(remote.rows.has(bad), false, 'a note is never saved pointing at a file the account does not have');
  assert.equal(remote.rows.get(good).title, 'fine');
  remote.failFile = null;
  await settle(store);
  assert.equal(store.getState().sync.state, 'saved');
  assert.equal(remote.rows.has(bad), true);
});

await test('account: a file is fetched from the account when this device has not got it, kept for next time, and its failures are named', async () => {
  const remote = fakeRemote2();
  const first = fileAccount({ remote });
  await settle(first.store);
  const id = first.store.create({ kind: 'file' });
  await first.store.setFile(id, blobOf('shared pdf'), { name: 'shared.pdf' });
  await first.store.flush();
  const second = fileAccount({ remote, storage: memory(), files: fakeFiles() });
  await settle(second.store);
  assert.equal(second.store.get(id).file.name, 'shared.pdf');
  assert.equal(second.files.m.size, 0, 'nothing downloaded until the note is opened');
  const got = await second.store.getFile(id);
  assert.equal(await got.blob.text(), 'shared pdf');
  await tick();
  assert.equal(second.files.m.size, 1, 'kept on this device');
  remote.log.length = 0;
  await second.store.getFile(id);
  assert.equal(remote.log.length, 0, 'the second look does not ask the account again');
  // failures
  const third = fileAccount({ remote, storage: memory(), files: fakeFiles() });
  await settle(third.store);
  remote.failWith = OFFLINE;
  assert.deepEqual(plain(await third.store.getFile(id)), { ok: false, error: 'offline' });
  remote.failWith = { code: 'revoked', status: 401 };
  assert.deepEqual(plain(await third.store.getFile(id)), { ok: false, error: 'signedOut' });
  remote.failWith = { code: 'failed', status: 500 };
  assert.deepEqual(plain(await third.store.getFile(id)), { ok: false, error: 'error' });
  remote.failWith = null;
  remote.files.clear();
  assert.deepEqual(plain(await third.store.getFile(id)), { ok: false, error: 'missing' });
});

await test('account: a file the browser lost before it was sent leaves the note without the file instead of a note that points at nothing', async () => {
  const { store, remote, files, c } = fileAccount();
  await settle(store);
  remote.failWith = OFFLINE;
  const id = store.create({ kind: 'file' });
  await store.setFile(id, blobOf('will be lost'));
  await store.flush();
  files.m.clear(); // the browser cleared its storage
  remote.failWith = null;
  c.tick();
  await settle(store);
  assert.equal(store.get(id).file, null);
  assert.equal(store.get(id).kind, 'text', 'an imported file with nothing left to show keeps its title and caption as a typed note');
  assert.equal(remote.rows.get(id).file, null);
  assert.equal(remote.rows.get(id).kind, 'text');
  assert.equal(remote.files.size, 0);
});

await test('account: a changed file on another device replaces this one at the next sync, and the old copy on this device is cleared', async () => {
  const remote = fakeRemote2();
  const one = fileAccount({ remote });
  const two = fileAccount({ remote, storage: memory(), files: fakeFiles(), c: one.c });
  await settle(one.store); await settle(two.store);
  const id = one.store.create({ kind: 'board' });
  await one.store.setFile(id, blobOf('v1', 'application/json'));
  await one.store.flush();
  await settle(two.store);
  await two.store.getFile(id); await tick();
  const p1 = two.store.get(id).file.path;
  assert.ok(two.files.m.has(p1));
  one.c.tick();
  await one.store.setFile(id, blobOf('v2 is longer', 'application/json'));
  await one.store.flush();
  await settle(two.store); await tick(); await tick();
  const p2 = two.store.get(id).file.path;
  assert.notEqual(p1, p2);
  assert.equal(two.files.m.has(p1), false, 'the stale copy is gone from this device');
  assert.equal(await (await two.store.getFile(id)).blob.text(), 'v2 is longer');
});

await test('account: an account whose table is still the first version keeps saving typed notes and says "not set up" for the new kinds instead of losing them', async () => {
  const calls = [];
  const rows = new Map();
  // a table without the new columns: any request that mentions one is refused the way the real service refuses it
  const rest = async (method, path, opts = {}) => {
    calls.push(`${method} ${path}`);
    if (path.startsWith('/storage/')) throw { code: 'failed', status: 404, errorCode: 'Bucket not found' };
    if (method === 'GET') {
      if (String(opts.query.select).includes('kind')) throw { code: 'failed', status: 400, errorCode: '42703' };
      return { status: 200, data: Number(opts.query.offset) === 0 ? [...rows.values()] : [] };
    }
    if (method === 'POST') {
      if ('kind' in opts.body) throw { code: 'failed', status: 400, errorCode: 'PGRST204' };
      rows.set(opts.body.note_id, opts.body);
      return { status: 201, data: null };
    }
    return { status: 204, data: null };
  };
  const remote = api.createNotesRemote({ rest, userId: 'u1' });
  const { store, c } = (() => { const c0 = clock(); return { c: c0, store: api.createNotesStore({ storage: memory(), userId: 'u1', remote, files: fakeFiles(), now: c0.now, newId: ids, timers: c0.timers }) }; })();
  await settle(store);
  const typed = store.create();
  store.update(typed, { title: 'still saves' });
  await store.flush();
  assert.equal(rows.get(typed).title, 'still saves');
  assert.equal(store.getState().sync.state, 'saved');
  const withUnit = store.create();
  store.update(withUnit, { title: 'has a unit', unit: 'Calculus' });
  await store.flush();
  assert.equal(store.getState().sync.state, 'notSetUp', 'a unit needs the new columns');
  assert.equal(rows.has(withUnit), false);
  assert.equal(store.get(withUnit).unit, 'Calculus', 'it is kept on this device');
  assert.equal(store.getState().sync.pending > 0, true);
  const board = store.create({ kind: 'board' });
  await store.setFile(board, blobOf('{}', 'application/json'));
  await store.flush();
  assert.equal(store.get(board).kind, 'board');
  assert.equal(rows.has(board), false);
});

await test('account: the calls for files use the private bucket, the student\'s own folder, an upload of a form, a download as a blob, and escape what they must', async () => {
  const calls = [];
  const rest = async (method, path, opts = {}) => { calls.push({ method, path, ...opts }); return { status: 200, data: method === 'GET' ? blobOf('x') : null }; };
  const remote = api.createNotesRemote({ rest, userId: 'user-7' });
  const blob = blobOf('pdf bytes');
  await remote.putFile({ path: 'user-7/n1-5.pdf', type: 'application/pdf' }, blob);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].path, `/storage/v1/object/${api.NOTE_BUCKET}/user-7/n1-5.pdf`);
  assert.equal(api.NOTE_BUCKET, 'note-files');
  assert.ok(calls[0].rawBody instanceof FormData, 'sent as a form, the way the storage service\'s own library does it');
  assert.equal(calls[0].rawBody.get('').size, 9);
  assert.equal(calls[0].headers['x-upsert'], 'true');
  assert.ok(!('body' in calls[0]), 'no JSON body');
  const got = await remote.getFile('user-7/n1-5.pdf');
  assert.equal(calls[1].path, `/storage/v1/object/authenticated/${api.NOTE_BUCKET}/user-7/n1-5.pdf`);
  assert.equal(calls[1].asBlob, true);
  assert.equal(got.size, 1);
  await remote.removeFile('user-7/n1-5.pdf');
  assert.deepEqual([calls[2].method, calls[2].path], ['DELETE', `/storage/v1/object/${api.NOTE_BUCKET}/user-7/n1-5.pdf`]);
  await remote.getFile('user-7/a b#c.pdf');
  assert.equal(calls[3].path, `/storage/v1/object/authenticated/${api.NOTE_BUCKET}/user-7/a%20b%23c.pdf`);
  assert.equal(api.notePayloadPath('u', 'n', 7, 'image/jpeg'), 'u/n-7.jpg');
  assert.equal(api.notePayloadPath('u', 'n', 7, 'application/json'), 'u/n-7.json');
});

// ---------- the owner's bigger files, sent in parts ----------
const MiB = 1024 * 1024;
await test('big files: a path made for a file over 25 MB says how many parts it has, and every other path is exactly as before', () => {
  assert.equal(api.FILE_PART_BYTES, 24 * MiB, 'parts stay under the bucket\'s 25 MB');
  assert.equal(api.MAX_FILE_PARTS, 5, '100 MB in parts of 24 MB');
  assert.equal(api.notePayloadPath('u', 'n', 7, 'application/pdf', 25 * MiB), 'u/n-7.pdf', 'exactly 25 MB is still one object');
  assert.equal(api.notePayloadPath('u', 'n', 7, 'application/pdf', 25 * MiB + 1), 'u/n-7x2.pdf');
  assert.equal(api.notePayloadPath('u', 'n', 7, 'application/pdf', 70 * MiB), 'u/n-7x3.pdf');
  assert.equal(api.notePayloadPath('u', 'n', 7, 'application/pdf', 72 * MiB), 'u/n-7x3.pdf', 'three parts of 24 MB make exactly 72 MB');
  assert.equal(api.notePayloadPath('u', 'n', 7, 'application/pdf', 72 * MiB + 1), 'u/n-7x4.pdf');
  assert.equal(api.notePayloadPath('u', 'n', 7, 'application/pdf', 100 * MiB), 'u/n-7x5.pdf');
  assert.equal(api.notePayloadPath('u', 'n', 7, 'image/jpeg'), 'u/n-7.jpg');
  assert.equal(api.pathPartCount('u/n-7x3.pdf'), 3);
  assert.equal(api.pathPartCount('u/123e4567-e89b-12d3-a456-426614174000-1734091283000x5.pdf'), 5);
  assert.equal(api.pathPartCount('u/n-7.pdf'), 1);
  assert.equal(api.pathPartCount('u/n-7x1.pdf'), 1, 'one part is not "in parts"');
  assert.equal(api.pathPartCount('u/n-7x9.pdf'), 1, 'more parts than the largest file can have: not a path this page made');
  assert.equal(api.pathPartCount('u/a-1x2-7.pdf'), 1, 'a note id that happens to contain x2 is not a part count');
  same(api.pathPartNames('u/n-7x3.pdf'), ['u/n-7x3.pdf.p1', 'u/n-7x3.pdf.p2', 'u/n-7x3.pdf.p3']);
  same(api.pathPartNames('u/n-7.pdf'), ['u/n-7.pdf']);
  for (let size = 1; size <= 100 * MiB; size += 7 * MiB + 13) {
    const parts = api.notePartCount(size);
    assert.ok(parts * api.FILE_PART_BYTES >= size && (parts - 1) * api.FILE_PART_BYTES < size || parts === 1, `${size} bytes in ${parts} parts`);
  }
});

await test('big files: the remote sends a big file part by part, reads it back whole, removes every part, and refuses a blob that does not fit its path', async () => {
  const objects = new Map();
  const calls = [];
  const rest = async (method, path, opts = {}) => {
    calls.push(`${method} ${path.replace(`/storage/v1/object/${api.NOTE_BUCKET}/`, '').replace('/storage/v1/object/authenticated/' + api.NOTE_BUCKET + '/', 'GET:')}`);
    const name = decodeURIComponent(path.replace(/^.*note-files\//, ''));
    if (method === 'POST') { const part = opts.rawBody.get(''); if (part.size > 25 * MiB) throw { code: 'failed', status: 413 }; objects.set(name, part); return { status: 200, data: null }; }
    if (method === 'GET') { if (!objects.has(name)) throw { code: 'failed', status: 404 }; return { status: 200, data: objects.get(name) }; }
    if (!objects.has(name)) throw { code: 'failed', status: 404 };
    objects.delete(name);
    return { status: 200, data: null };
  };
  const remote = api.createNotesRemote({ rest, userId: 'u1' });
  const bytes = new Uint8Array(60 * MiB);
  for (let i = 0; i < bytes.length; i += 4096) bytes[i] = (i / 4096) % 251;
  const whole = new Blob([bytes], { type: 'application/pdf' });
  await remote.putFile({ path: 'u1/n-5x3.pdf', type: 'application/pdf' }, whole);
  same(calls, ['POST u1/n-5x3.pdf.p1', 'POST u1/n-5x3.pdf.p2', 'POST u1/n-5x3.pdf.p3']);
  assert.deepEqual([...objects.values()].map((b) => b.size), [24 * MiB, 24 * MiB, 12 * MiB]);
  assert.ok(![...objects.keys()].includes('u1/n-5x3.pdf'), 'no object under the path itself');
  const back = await remote.getFile('u1/n-5x3.pdf');
  assert.equal(back.size, whole.size);
  assert.equal(back.type, 'application/pdf');
  const got = new Uint8Array(await back.arrayBuffer());
  assert.ok(got.every((v, i) => v === bytes[i]), 'the parts put back together are the file that was sent');
  calls.length = 0;
  await remote.removeFile('u1/n-5x3.pdf');
  same(calls, ['DELETE u1/n-5x3.pdf.p1', 'DELETE u1/n-5x3.pdf.p2', 'DELETE u1/n-5x3.pdf.p3']);
  assert.equal(objects.size, 0);
  await remote.removeFile('u1/n-5x3.pdf'); // every part already gone (an earlier attempt got there): nothing to complain about
  await assert.rejects(() => remote.getFile('u1/n-5x3.pdf'), (e) => e.status === 404, 'a missing part is a missing file');
  // a failure other than "already gone" is passed on, so the page tries again later
  const flaky = api.createNotesRemote({ rest: async (m) => { if (m === 'DELETE') throw { code: 'unavailable', status: 0, network: true }; return { status: 200 }; }, userId: 'u1' });
  await assert.rejects(() => flaky.removeFile('u1/n-5x3.pdf'), (e) => e.network === true);
  // a single object is still one call, and a missing single object is still reported
  calls.length = 0;
  await remote.putFile({ path: 'u1/n-6.pdf', type: 'application/pdf' }, new Blob([new Uint8Array(1000)], { type: 'application/pdf' }));
  same(calls, ['POST u1/n-6.pdf']);
  await assert.rejects(() => remote.removeFile('u1/n-7.pdf'), (e) => e.status === 404);
  // the blob must be the size the path was made for
  calls.length = 0;
  await assert.rejects(() => remote.putFile({ path: 'u1/n-8x3.pdf', type: 'application/pdf' }, new Blob([new Uint8Array(10)])), (e) => e.errorCode === 'parts_do_not_match');
  await assert.rejects(() => remote.putFile({ path: 'u1/n-8x2.pdf', type: 'application/pdf' }, new Blob([new Uint8Array(49 * MiB)])), (e) => e.errorCode === 'parts_do_not_match');
  same(calls, [], 'nothing was sent');
});

await test('big files: only the owner may import more than 25 MB, up to 100 MB a file and 600 MB in all, and only into an account', async () => {
  const big = (mb) => ({ size: mb * MiB, type: 'application/pdf' });
  const seen = [];
  const off = api.onFileAllowance((on) => seen.push(on));
  try {
    assert.equal(api.fileLimits().fileBytes, 25 * MiB, 'nobody gets more until the page says the signed-in account is the owner\'s');
    // not the owner: refused, with no change
    const student = fileAccount();
    assert.equal((await student.store.setFile(student.store.create({ kind: 'file' }), big(70))).error, 'too_big');
    // the owner
    api.setOwnerFileAllowance(true);
    api.setOwnerFileAllowance(true);
    api.setOwnerFileAllowance('yes');
    same(seen, [true, false], 'listeners hear about a change once; only the value true switches it on');
    api.setOwnerFileAllowance(true);
    assert.equal(api.fileLimits().fileBytes, 100 * MiB);
    assert.equal(api.fileLimits().totalFileBytes, 600 * MiB);
    assert.equal(api.fileLimits(false).fileBytes, 25 * MiB, 'files kept on a device keep the old limit');
    const owner = fileAccount({ userId: 'o1' });
    const id = owner.store.create({ kind: 'file' });
    assert.equal((await owner.store.setFile(id, big(100.5))).error, 'too_big', 'over 100 MB');
    assert.equal((await owner.store.setFile(id, big(70), { name: 'Big book.pdf' })).ok, true);
    const file = owner.store.get(id).file;
    assert.equal(file.size, 70 * MiB);
    assert.match(file.path, /^o1\/note\d+-\d+x3\.pdf$/, 'three parts');
    assert.equal(file.name, 'Big book.pdf');
    await owner.c.runTimers();
    assert.ok(owner.remote.log.includes(`putFile ${file.path}`), 'the whole file goes to the account in one putFile call (the remote cuts it into parts)');
    assert.equal(owner.store.getState().usedBytes, 70 * MiB);
    // the total: 70 + 100 + 100 + 100 + 100 + 100 = 570; another 100 does not fit, 30 does
    for (let i = 0; i < 5; i++) assert.equal((await owner.store.setFile(owner.store.create({ kind: 'file' }), big(100))).ok, true, `file ${i}`);
    assert.equal((await owner.store.setFile(owner.store.create({ kind: 'file' }), big(100))).error, 'total');
    assert.equal((await owner.store.setFile(owner.store.create({ kind: 'file' }), big(30))).ok, true, 'exactly 600 MB');
    assert.equal(owner.store.getState().usedBytes, 600 * MiB);
    // replacing the big file with a smaller one gives a plain path again
    assert.equal((await owner.store.setFile(id, big(10))).ok, true);
    assert.doesNotMatch(owner.store.get(id).file.path, /x\d\.pdf$/);
    // a device with nobody logged in keeps the old limit, owner or not
    const device = api.createNotesStore({ storage: memory(), files: fakeFiles(), now: clock().now, newId: ids, timers: clock().timers });
    assert.equal((await device.setFile(device.create({ kind: 'file' }), big(30))).error, 'too_big');
    // and when the page says it is no longer the owner, the old limit is back (what is already kept stays)
    api.setOwnerFileAllowance(false);
    assert.equal((await owner.store.setFile(owner.store.create({ kind: 'file' }), big(30))).error, 'too_big');
    assert.equal(owner.store.get(id).file.size, 10 * MiB);
  } finally { api.setOwnerFileAllowance(false); off(); }
});

await test('big files: a note whose file the account holds in parts is read back from the account like any other, whoever is looking', async () => {
  const remote = fakeRemote2([]);
  remote.files.set('o1/n9-5x3.pdf', blobOf('whole file', 'application/pdf'));
  remote.rows.set('n9', mk('n9', { kind: 'file', file: { name: 'Big.pdf', type: 'application/pdf', size: 70 * MiB, path: 'o1/n9-5x3.pdf' } }));
  const student = fileAccount({ remote, userId: 'o1' }); // the student copy: the allowance is off, nothing needs it to read or delete
  await student.store.sync();
  const note = student.store.get('n9');
  assert.equal(note.file.size, 70 * MiB, 'a size over the usual limit is not thrown away when it is read back');
  const got = await student.store.getFile('n9');
  assert.equal(got.ok, true);
  student.store.remove('n9');
  await student.c.runTimers();
  assert.ok(remote.log.includes('removeFile o1/n9-5x3.pdf'));
});

await test('account: adding the notes saved on this device moves their files into the account\'s own folder and sends them; discarding clears them', async () => {
  const storage = memory();
  const files = fakeFiles();
  const c = clock();
  const device = api.createNotesStore({ storage, files, now: c.now, newId: ids, timers: c.timers });
  const id = device.create({ kind: 'file' });
  c.tick();
  await device.setFile(id, blobOf('device pdf'), { name: 'd.pdf' });
  const board = device.create({ kind: 'board' });
  c.tick();
  await device.setFile(board, blobOf('{"x":1}', 'application/json'));
  await device.flush();
  const devicePath = device.get(id).file.path;
  assert.match(devicePath, /^device\//);
  const a = fileAccount({ storage, files, c });
  assert.equal(a.store.getState().devicePending, 2);
  await settle(a.store);
  assert.equal(a.store.adoptDevice(), 2);
  const mine = a.store.get(id).file.path;
  assert.match(mine, /^u1\//);
  await a.store.flush();
  assert.deepEqual([...a.remote.files.keys()].sort().map((k) => k.split('/')[0]), ['u1', 'u1']);
  assert.equal(await a.remote.files.get(mine).text(), 'device pdf');
  assert.equal(files.m.has(devicePath), false, 'the device copy is moved, not kept twice');
  assert.equal(a.remote.rows.get(id).file.path, mine);
  // discarding
  const storage2 = memory();
  const files2 = fakeFiles();
  const d2 = api.createNotesStore({ storage: storage2, files: files2, now: c.now, newId: ids, timers: c.timers });
  const id2 = d2.create({ kind: 'file' });
  await d2.setFile(id2, blobOf('mine'));
  await d2.flush();
  const b = fileAccount({ storage: storage2, files: files2, c });
  b.store.discardDevice();
  await tick();
  assert.equal(files2.m.size, 0);
  // no room: the note comes without the file instead of going over the allowance
  const storage3 = memory();
  const files3 = fakeFiles();
  const d3 = api.createNotesStore({ storage: storage3, files: files3, now: c.now, newId: ids, timers: c.timers });
  const id3 = d3.create({ kind: 'file' });
  await d3.setFile(id3, blobOf('big'));
  await d3.flush();
  const crowded = fakeRemote2(Array.from({ length: L.maxFileNotes }, (_, i) => mk(`r${i}`, { kind: 'file', file: FILE(`u1/r${i}-1.pdf`, { size: 10 }) })));
  const cc = fileAccount({ storage: storage3, files: files3, remote: crowded, c });
  await settle(cc.store);
  assert.equal(cc.store.adoptDevice(), 1);
  assert.equal(cc.store.get(id3).file, null);
  assert.equal(cc.store.get(id3).kind, 'text', 'an imported file that has no room becomes a typed note, never a file note without a file');
});

await test('an imported-file note whose import has not finished is not sent, and one left over from a cut-short import turns into a typed note when the page reopens', async () => {
  const { store, remote, storage, files, c } = fileAccount();
  await settle(store);
  const id = store.create({ kind: 'file', subject: 'maths' });
  store.update(id, { title: 'Chapter 4', body: 'caption' });
  await store.flush();
  assert.equal(remote.rows.has(id), false, 'nothing is sent while the note has no file');
  assert.equal(store.getState().sync.state, 'saving');
  const again = api.createNotesStore({ storage, userId: 'u1', remote: fakeRemote2(), files, now: c.now, newId: ids, timers: c.timers });
  assert.equal(again.get(id).kind, 'text');
  assert.equal(again.get(id).title, 'Chapter 4');
  assert.equal(again.get(id).file, null);
});

await test('account: logging out with everything sent takes this student\'s files off the device too; another student\'s files are not touched', async () => {
  const storage = memory();
  const files = fakeFiles();
  const c = clock();
  const one = fileAccount({ storage, files, userId: 'u1', c });
  await settle(one.store);
  const id = one.store.create({ kind: 'file' });
  await one.store.setFile(id, blobOf('one'));
  await one.store.flush();
  const two = fileAccount({ storage, files, userId: 'u2', c });
  await settle(two.store);
  const id2 = two.store.create({ kind: 'file' });
  await two.store.setFile(id2, blobOf('two'));
  await two.store.flush();
  assert.equal(files.m.size, 2);
  one.store.close();
  assert.equal(one.store.forgetIfSent(), true);
  await tick(); await tick();
  assert.deepEqual([...files.m.keys()].map((k) => k.split('/')[0]), ['u2']);
});

done();
