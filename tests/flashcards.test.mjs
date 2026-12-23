// Checks the flashcards without a browser: that every card can be read, sits in a real topic and draws in the copy of KaTeX the page uses,
// when cards come back, and how progress is kept and joined between devices.
// Run with:  node tests/flashcards.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { root, html, runSections, counter } from './_sections.mjs';

const api = runSections(['flashcardData', 'flashcards'], ['FLASHCARD_TEXT', 'parseFlashcards', 'mathParts', 'cardExamples', 'exampleNumber', 'cardShown', 'exampleKey', 'applyCardEdits', 'addDays', 'longestWait', 'scheduleCard', 'cardStage', 'tallyCards', 'sessionCards', 'waitText', 'cleanCardDoc', 'mergeCardDocs', 'cardDocText', 'createCardRemote', 'createCardStore', 'CARDS_KEY', 'CARD_LIMITS', 'CARD_MAX_DAYS']);
const plain = (x) => JSON.parse(JSON.stringify(x)); // values made in the sandbox have its own Object and Array
const cards = plain(api.parseFlashcards(api.FLASHCARD_TEXT));
const topicIds = [...new Set([...html.matchAll(/"id":\s*"([mpk]-[a-z0-9-]+)"/g)].map((m) => m[1]))];
const basicsIds = [...html.slice(html.indexOf('const BASICS_TOPICS = ['), html.indexOf('];', html.indexOf('const BASICS_TOPICS = ['))).matchAll(/id: '(n-[a-z-]+)'/g)].map((m) => m[1]); // the N5/Higher deck
const katexPath = /script: '(vendor\/katex-([\d.]+)\/katex\.min\.js)'/.exec(html);
const katex = createRequire(import.meta.url)(path.join(root, katexPath[1]));
const { test, done } = counter();
const TODAY = '2027-01-10';

await test('every topic has cards, every card belongs to a topic, and no id is used twice', () => {
  assert.ok(topicIds.length >= 60, `found ${topicIds.length} topics`);
  const used = new Set(cards.map((c) => c.topic));
  assert.equal(basicsIds.length, 5);
  assert.deepEqual([...topicIds, ...basicsIds].filter((t) => !used.has(t)), [], 'topics without cards');
  assert.deepEqual([...used].filter((t) => ![...topicIds, ...basicsIds].includes(t)), [], 'cards in a topic that does not exist');
  for (const letter of 'mpkn') { const ids = cards.filter((c) => c.topic[0] === letter).map((c) => c.id); assert.equal(new Set(ids).size, ids.length, `an id twice in ${letter}`); }
  for (const c of cards.filter((x) => x.topic[0] !== 'n')) assert.equal(c.id.startsWith(`${c.topic}/`), !c.alsoIn, c.id);
  // A card that moved to the N5/Higher deck keeps the id it had, so progress on it is kept. No card there is in another deck.
  for (const c of cards.filter((x) => x.topic[0] === 'n')) { assert.ok([c.topic, ...topicIds].includes(c.id.split('/')[0]), c.id); assert.equal(cards.filter((x) => x.id === c.id).length, 1, c.id); }
  for (const t of used) if (t[0] !== 'n') assert.ok(cards.filter((c) => c.topic === t).length >= 4, `${t} has very few cards`);
});

await test('every formula on every card draws without an error, and no dollar sign is left over', () => {
  for (const c of cards.flatMap((x) => x.others.length ? [x, ...x.others.map((o, i) => ({ ...o, id: `${x.id} example ${i + 2}` }))] : [x])) {
    for (const line of `${c.front}\n${c.back}`.split('\n')) {
      for (const p of api.mathParts(line)) {
        if (p.text !== undefined) { assert.ok(!/[$\\]|\*\*/.test(p.text), `${c.id}: "${p.text}"`); continue; }
        assert.doesNotThrow(() => katex.renderToString(p.math, { displayMode: p.block, throwOnError: true, strict: 'ignore', macros: { '\\cosec': '\\operatorname{cosec}' } }), `${c.id}: ${p.math}`);
      }
    }
    assert.ok(c.front.length <= api.CARD_LIMITS.front && c.back.length <= api.CARD_LIMITS.back, `${c.id} is too long`);
  }
});

await test('every sketch a card asks for exists, every sketch is used, and each one draws with a description', () => {
  const { CARD_ART } = runSections(['flashcardArt'], ['CARD_ART']);
  const used = new Set();
  for (const c of cards.flatMap((x) => [x, ...x.others.map((o) => ({ ...o, id: x.id }))])) {
    for (const line of `${c.front}\n${c.back}`.split('\n').filter((l) => l.includes('@@'))) {
      const name = /^@@([a-z0-9-]+)$/.exec(line)?.[1];
      assert.ok(name && CARD_ART[name], `${c.id}: "${line}"`);
      used.add(name);
    }
  }
  assert.deepEqual(Object.keys(CARD_ART).filter((n) => !used.has(n)), [], 'sketches on no card');
  for (const [name, [label, width, height, draw]] of Object.entries(CARD_ART)) {
    assert.ok(label.length > 20 && !/["<]/.test(label) && width <= 340 && height <= 360, name);
    assert.doesNotMatch(draw(), /NaN|undefined|Infinity/, name);
  }
});

await test('What\'s new says nothing about flashcards while students do not have them, and the right number once they do', () => {
  const news = html.slice(html.indexOf('const WHATS_NEW = ['), html.indexOf('\n];', html.indexOf('const WHATS_NEW = [')));
  if (/const CARDS_ON = OWNER_COPY;/.test(html)) assert.doesNotMatch(news, /flashcard/i); else assert.match(news, new RegExp(`There are ${cards.length} of them`));
});

await test('KaTeX: the files the page names are there, and so is every font its style sheet asks for first', () => {
  const dir = path.join(root, path.dirname(katexPath[1]));
  assert.equal(katex.version, katexPath[2]);
  assert.match(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), new RegExp(`version \\*\\*${katex.version.replaceAll('.', '\\.')}\\*\\*`));
  const fonts = [...new Set([...fs.readFileSync(path.join(dir, 'katex.min.css'), 'utf8').matchAll(/fonts\/(KaTeX_[\w-]+)\.woff2/g)].map((m) => m[1]))].sort();
  assert.deepEqual(fs.readdirSync(path.join(dir, 'fonts')).sort(), fonts.map((f) => `${f}.woff2`));
  const listed = /const KATEX_FILES = .*?\[('[^\]]+')\]\.map/.exec(html)[1].split(', ').map((x) => `KaTeX_${x.slice(1, -1)}`);
  assert.deepEqual(listed, fonts, 'the offline list has every font');
});

await test('reading the card list: a mistake is an error, not a missing card', () => {
  assert.throws(() => api.parseFlashcards('? a | front\n= back'), /no topic/);
  assert.throws(() => api.parseFlashcards('# t\n? a | front'), /empty side/);
  assert.throws(() => api.parseFlashcards('# t\nstray'), /outside a card/);
  assert.deepEqual(plain(api.parseFlashcards('# n-x\n? m-a/b | one\n= two')).map((c) => [c.id, c.topic]), [['m-a/b', 'n-x']], 'a card that moved keeps its id');
  assert.deepEqual(plain(api.parseFlashcards('# t\n? a given | one\ntwo\n= three\nfour')), [{ id: 't/a', topic: 't', front: 'one\ntwo', back: 'three\nfour', given: true, kind: '', source: '', lost: false, own: false, others: [] }]);
  const [a, b] = plain(api.parseFlashcards('# t\n? a mistake !2025_P2_Q14b | one\n= two\n? b explain @2019_Q3 | one\n= two'));
  assert.deepEqual([a.kind, a.source, a.lost, b.kind, b.source, b.lost], ['mistake', '2025 Paper 2, Q14(b)', true, 'explain', '2019, Q3', false]);
  assert.throws(() => api.parseFlashcards('# t\n? a mistaek | one\n= two'), /not a kind/);
  assert.deepEqual(plain(api.mathParts('say **why** $x$')), [{ text: 'say ' }, { text: 'why', bold: true }, { text: ' ' }, { math: 'x', block: false }]);
});

await test('a card with several examples shows the next one each time it comes back, and its last line is on all of them', () => {
  const [c] = plain(api.parseFlashcards('# t\n? a check | one\n= 1\n~ !2025_P2_Q14b | two\nmore\n= 2\n~ three\n= 3\n& **Remember:** x'));
  assert.deepEqual([c.front, c.back], ['one', '1\n**Remember:** x']);
  assert.deepEqual(c.others, [{ front: 'two\nmore', back: '2\n**Remember:** x', source: '2025 Paper 2, Q14(b)', lost: true }, { front: 'three', back: '3\n**Remember:** x', source: '', lost: false }]);
  assert.deepEqual([undefined, { n: 0 }, { n: 1 }, { n: 2 }, { n: 3 }].map((e) => api.exampleNumber(c, e)), [0, 0, 1, 2, 0]);
  assert.equal(api.cardShown(c, 1).front, 'two\nmore');
  assert.deepEqual([api.cardShown(c, 1).id, api.cardShown(c, 1).lost, api.cardShown(c, 0).lost], ['t/a', true, false]);
  assert.equal(api.exampleNumber({ front: 'f', back: 'b' }, { n: 7 }), 0, 'a card of one\'s own');
  assert.throws(() => api.parseFlashcards('# t\n? a | one\n= 1\n~ two'), /empty side/);
});
await test('every Maths card about a method or a first step has several examples, and some of what is shown to check is right', () => {
  const maths = cards.filter((c) => c.topic.startsWith('m-'));
  for (const c of maths.filter((x) => x.kind)) assert.ok(c.others.length >= 1, `${c.id} has one example only`);
  for (const c of maths) { const fronts = api.cardExamples(c).map((x) => x.front); assert.equal(new Set(fronts).size, fronts.length, `${c.id} repeats an example`); }
  const right = maths.filter((c) => c.kind === 'check').flatMap((c) => api.cardExamples(c)).filter((x) => /^\*\*Right/.test(x.back)).length;
  assert.ok(right >= 20, `${right} are right`);
});

await test('the same for N5/Higher', () => {
  const basics = cards.filter((c) => c.topic.startsWith('n-'));
  for (const c of basics.filter((x) => ['method', 'first', 'check'].includes(x.kind))) assert.ok(c.others.length >= 1, `${c.id} has one example only`);
  for (const c of basics) { const fronts = api.cardExamples(c).map((x) => x.front); assert.equal(new Set(fronts).size, fronts.length, `${c.id} repeats an example`); }
});

await test('the same for Mechanics, where the cards that ask why have one example', () => {
  const mechanics = cards.filter((c) => c.topic.startsWith('k-') && !c.alsoIn);
  for (const c of mechanics.filter((x) => ['method', 'first', 'check'].includes(x.kind))) assert.ok(c.others.length >= 1, `${c.id} has one example only`);
  for (const c of mechanics) { const fronts = api.cardExamples(c).map((x) => x.front); assert.equal(new Set(fronts).size, fronts.length, `${c.id} repeats an example`); }
  for (const c of mechanics.filter((x) => x.kind === 'check').flatMap((x) => api.cardExamples(x))) assert.match(c.back.replace(/^@@.*\n/, ''), /^\*\*(Right|Wrong)/, c.front);
});

await test('a card that two subjects share: one id, so one answer counts in both, and only the examples that were asked for', () => {
  const list = '# m-a\n? x check !2024_P2_Q6 | one\n= 1\n~ two\n= 2\n~ three\n= 3\n& last\n# k-b\n+ m-a/x 1 3\n? own | f\n= b';
  const [a, b, own] = plain(api.parseFlashcards(list));
  assert.deepEqual([a.id, b.id, a.topic, b.topic, a.alsoIn, b.alsoIn, own.id], ['m-a/x', 'm-a/x', 'm-a', 'k-b', undefined, 'Maths', 'k-b/own']);
  assert.deepEqual([b.kind, b.source, b.lost, b.back, b.others.map((o) => o.front)], ['check', 'Maths 2024 Paper 2, Q6', true, '1\nlast', ['three']]);
  assert.deepEqual([a.source, a.others.length], ['2024 Paper 2, Q6', 2]);
  assert.throws(() => api.parseFlashcards('# k-b\n+ m-a/x'), /not above it/);
  assert.throws(() => api.parseFlashcards(list.replace('1 3', '1 4')), /does not exist/);
});

const grade = (e, g, extra = {}) => plain(api.scheduleCard(e, g, { today: TODAY, now: 5, ...extra }));
await test('scheduling: a new card waits 0, 1, 3 or 7 days; a known one waits longer each time; a miss starts again', () => {
  assert.deepEqual([1, 2, 3, 4].map((g) => grade(undefined, g).i), [0, 1, 3, 7]);
  let e = grade(undefined, 3);
  let last = 0;
  for (let i = 0; i < 4; i++) { assert.ok(e.i > last); last = e.i; e = grade({ ...e, d: TODAY }, 3); }
  const missed = grade({ ...e, d: TODAY }, 1);
  assert.equal(missed.i, 0);
  assert.equal(missed.d, TODAY);
  assert.ok(missed.e < e.e);
  const known = { i: 10, d: TODAY, e: 2.3, n: 3, k: 3, t: 1 };
  const waits = [2, 3, 4].map((g) => grade(known, g).i);
  assert.ok(waits[0] < waits[1] && waits[1] < waits[2], String(waits));
});
await test('scheduling: a card always returns before the exam, and answering it early does not move it', () => {
  const known = { i: 60, d: TODAY, e: 2.5, n: 5, k: 3, t: 1 };
  for (let days = 1; days < 200; days++) for (const g of [2, 3, 4]) { const { i } = grade(known, g, { daysToExam: days }); assert.ok(i >= 1 && (i < days || days === 1), `${days} days left: ${i}`); }
  assert.equal(grade(known, 4, { daysToExam: null }).i, api.CARD_MAX_DAYS);
  assert.equal(grade(known, 4, { daysToExam: -3 }).i, api.CARD_MAX_DAYS);
  const early = { ...known, d: '2027-02-01' };
  assert.equal(grade(early, 4).d, '2027-02-01');
  assert.equal(grade(early, 1).d, TODAY, 'but a miss counts at once');
});
await test('days: adding across months, leap years and the change of clocks', () => {
  assert.equal(api.addDays('2028-02-28', 2), '2028-03-01');
  assert.equal(api.addDays('2027-03-27', 2), '2027-03-29');
  assert.deepEqual([0, 1, 5, 21, 90].map(api.waitText), ['soon', '1 day', '5 days', '3 weeks', '3 months']);
});

await test('changes to the site\'s own cards: one example rewritten or deleted, a whole card deleted, and every example has its own key', () => {
  for (const c of cards) { const keys = api.cardExamples(c).map((x) => api.exampleKey(x.front)); assert.equal(new Set(keys).size, keys.length, c.id); }
  const list = plain(api.parseFlashcards('# m-a\n? x check | one\n= 1\n~ two\n= 2\n~ three\n= 3\n? y | why\n= b\n# k-b\n+ m-a/x 2 3'));
  const [one, two] = ['one', 'two'].map(api.exampleKey);
  const after = (edits) => plain(api.applyCardEdits(list, edits)).map((c) => [c.topic, ...api.cardExamples(c).map((x) => `${x.front}=${x.back}`)]);
  assert.deepEqual(after({ 'm-a/x': { x: { [two]: { front: '2!', back: 'new' } }, t: 1 } }), [['m-a', 'one=1', '2!=new', 'three=3'], ['m-a', 'why=b'], ['k-b', '2!=new', 'three=3']]);
  assert.deepEqual(after({ 'm-a/x': { x: { [one]: { gone: true } }, t: 1 }, 'm-a/y': { x: {}, gone: true, t: 1 } }), [['m-a', 'two=2', 'three=3'], ['k-b', 'two=2', 'three=3']]);
  assert.deepEqual(after({ 'm-a/x': { x: { [two]: { gone: true }, [api.exampleKey('three')]: { gone: true } }, t: 1 } }), [['m-a', 'one=1'], ['m-a', 'why=b']], 'a card with no example left');
  assert.deepEqual(after({ 'm-a/x': { x: { zzz: { front: 'old', back: 'old' } }, t: 1 } }), after({}), 'the site has rewritten that question');
  const [card] = api.applyCardEdits(list, { 'm-a/x': { x: { [one]: { front: '1!', back: 'b' } }, t: 1 } });
  assert.deepEqual([card.id, card.kind, card.edited, api.cardShown(card, 0).key, api.cardShown(card, 1).key], ['m-a/x', 'check', true, one, two]);
});

await test('a session: what is due first, oldest first, then at most 20 new cards in order', () => {
  const list = Array.from({ length: 40 }, (_, i) => ({ id: `t/${i}` }));
  const at = (d) => ({ i: 1, d, e: 2.3, n: 1, k: 3, t: 1 });
  const entries = { 't/5': at('2027-01-09'), 't/6': at('2027-01-01'), 't/7': at('2027-02-01') };
  const ids = plain(api.sessionCards(list, entries, { today: TODAY })).map((c) => c.id);
  assert.deepEqual(ids.slice(0, 4), ['t/6', 't/5', 't/0', 't/1']);
  assert.equal(ids.length, 22);
  assert.ok(!ids.includes('t/7'));
  assert.equal(api.sessionCards(list, entries, { mode: 'all', today: TODAY }).length, 40);
  assert.deepEqual(plain(api.tallyCards(list, entries, TODAY)), { total: 40, known: 3, learning: 0, new: 37, due: 2 });
});

const entry = (t, extra = {}) => ({ i: 3, d: '2027-01-13', e: 2.3, n: 1, k: 3, t, ...extra });
await test('a damaged document loses the damaged pieces only', () => {
  for (const bad of [null, 'x', 7, [], { cards: 3, own: 'x' }]) assert.deepEqual(plain(api.cleanCardDoc(bad)), { v: 1, cards: {}, own: {}, edits: {} });
  const doc = plain(api.cleanCardDoc({ cards: { 't/a': entry(1), 't/b': entry(1, { d: 'soon' }), 't/c': entry(1, { k: 9 }), '../x': entry(1), 't/d': null }, own: { 'own/1': { topic: 't', front: 'f', back: 'b', t: 1 }, 'own/2': { topic: 't', front: ' ', back: 'b' }, 't/a': { topic: 't', front: 'f', back: 'b' } } }));
  assert.deepEqual(Object.keys(doc.cards), ['t/a']);
  assert.deepEqual(Object.keys(doc.own), ['own/1']);
});
await test('joining two devices: the newer answer wins card by card, whichever way round', () => {
  const a = api.cleanCardDoc({ cards: { 't/a': entry(5), 't/b': entry(1) } });
  const b = api.cleanCardDoc({ cards: { 't/a': entry(2, { k: 1 }), 't/b': { n: 0, t: 9 }, 't/c': entry(3) } });
  const m = plain(api.mergeCardDocs(a, b));
  assert.equal(m.cards['t/a'].t, 5);
  assert.deepEqual(m.cards['t/b'], { n: 0, t: 9 });
  assert.ok(m.cards['t/c']);
  assert.equal(api.cardDocText(api.mergeCardDocs(a, b)), api.cardDocText(api.mergeCardDocs(b, a)));
});

function fakeStorage(limit = Infinity) {
  const m = new Map();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (v.length > limit) throw new Error('full'); m.set(k, v); }, removeItem: (k) => m.delete(k) };
}
let clock = 1000;
const now = () => (clock += 1);
const timers = () => { const t = { fn: null, set: (fn) => { t.fn = fn; return 1; }, clear: () => { t.fn = null; } }; return t; };
const when = { today: TODAY };
function fakeAccount() {
  const acc = { doc: null, saves: 0, error: null };
  acc.remote = { load: async () => { if (acc.error) throw acc.error; return api.cleanCardDoc(acc.doc); }, save: async (d) => { if (acc.error) throw acc.error; acc.saves++; acc.doc = plain(d); } };
  return acc;
}

await test('not logged in: kept in this browser, and a browser that keeps nothing says so', () => {
  const storage = fakeStorage();
  const s = api.createCardStore({ storage, now, timers: timers() });
  s.grade('t/a', 3, when);
  assert.equal(s.where(), 'device');
  assert.equal(api.createCardStore({ storage, now }).entries()['t/a'].n, 1);
  assert.equal(api.createCardStore({ storage: null, now }).where(), 'memory');
  const full = api.createCardStore({ storage: fakeStorage(5), now });
  full.grade('t/a', 3, when);
  assert.equal(full.where(), 'memory');
  assert.equal(full.entries()['t/a'].n, 1, 'still works for this visit');
});
await test('undo and starting over, and cards of one\'s own', () => {
  const s = api.createCardStore({ storage: fakeStorage(), now, timers: timers() });
  s.grade('t/a', 3, when);
  const before = { ...s.entries()['t/a'] };
  s.grade('t/a', 1, when);
  s.restore('t/a', before);
  assert.equal(s.entries()['t/a'].k, 3);
  s.reset(['t/a', 't/never']);
  assert.equal(api.cardStage(s.entries()['t/a']), 'new');
  assert.equal(s.saveOwn({ topic: 't', front: '  ', back: 'b' }), '');
  const id = s.saveOwn({ topic: 't', front: 'f', back: 'b' });
  assert.equal(s.saveOwn({ id, topic: 't', front: 'f2', back: 'b' }), id);
  assert.deepEqual(plain(s.ownCards()), [{ id, topic: 't', front: 'f2', back: 'b', given: false, own: true }]);
  s.removeOwn(id);
  assert.equal(s.ownCards().length, 0);
  for (let i = 0; i < api.CARD_LIMITS.own; i++) assert.ok(s.saveOwn({ topic: 't', front: 'f', back: 'b' }));
  assert.equal(s.saveOwn({ topic: 't', front: 'f', back: 'b' }), '', 'a limit on how many');
});
await test('two devices on one account end up the same, including a deleted card and a topic started over', async () => {
  const acc = fakeAccount();
  const make = () => api.createCardStore({ storage: fakeStorage(), userId: 'u', remote: acc.remote, now, timers: timers() });
  const [one, two] = [make(), make()];
  const id = one.saveOwn({ topic: 't', front: 'f', back: 'b' });
  one.grade('t/a', 3, when);
  await one.flush();
  assert.equal(one.where(), 'account');
  two.grade('t/b', 3, when);
  await two.sync();
  assert.equal(two.ownCards().length, 1);
  two.removeOwn(id);
  two.reset(['t/a']);
  await two.flush();
  await one.sync();
  assert.equal(one.ownCards().length, 0);
  assert.equal(api.cardStage(one.entries()['t/a']), 'new');
  assert.equal(api.cardStage(one.entries()['t/b']), 'known');
  const { saves } = acc;
  await one.sync();
  assert.equal(acc.saves, saves, 'nothing is sent when nothing changed');
});
await test('a changed or deleted card reaches the other device, and can be put back', async () => {
  const acc = fakeAccount();
  const make = () => api.createCardStore({ storage: fakeStorage(), userId: 'u', remote: acc.remote, now, timers: timers() });
  const [one, two] = [make(), make()];
  assert.equal(one.saveEdit('t/a', 'k1', { front: ' ', back: 'b' }), false);
  one.saveEdit('t/a', 'k1', { front: ' f ', back: 'b' });
  one.saveEdit('t/a', 'k2', null);
  one.removeCard('t/a');
  await one.flush();
  await two.sync();
  assert.deepEqual(plain(two.edits()['t/a'].x), { k1: { front: 'f', back: 'b' }, k2: { gone: true } });
  assert.equal(two.edits()['t/a'].gone, true);
  const before = two.edits();
  two.putBack('t/a');
  assert.notEqual(two.edits(), before, 'a new object, so the page knows to work the cards out again');
  assert.deepEqual([plain(two.edits()['t/a'].x), two.edits()['t/a'].gone], [{ k1: { front: 'f', back: 'b' } }, undefined]);
  await two.flush();
  await one.sync();
  assert.equal(one.edits()['t/a'].gone, undefined);
  one.originalCard('t/a');
  await one.flush();
  await two.sync();
  assert.deepEqual(plain(two.edits()['t/a'].x), {});
  const { saves } = acc;
  await two.sync();
  assert.equal(acc.saves, saves);
  const bad = plain(api.cleanCardDoc({ edits: { 't/a': { x: { 'BAD KEY': { gone: true }, k1: { front: 'f' }, k2: { front: 'f', back: 'b', extra: 1 } }, t: 3 }, '../x': { x: {} }, 't/b': 7 } }));
  assert.deepEqual(bad.edits, { 't/a': { x: { k2: { front: 'f', back: 'b' } }, t: 3 } });
});
await test('no connection, and an account without the table: kept here, said so, and sent later', async () => {
  const acc = fakeAccount();
  const storage = fakeStorage();
  const s = api.createCardStore({ storage, userId: 'u', remote: acc.remote, now, timers: timers() });
  acc.error = Object.assign(new Error('x'), { status: 0 });
  s.grade('t/a', 3, when);
  await s.flush();
  assert.equal(s.where(), 'waiting');
  s.forgetIfSent();
  assert.ok(storage.getItem(s.key), 'the only copy is never thrown away');
  acc.error = Object.assign(new Error('x'), { status: 404, errorCode: 'PGRST205' });
  await s.sync();
  assert.equal(s.where(), 'notable');
  acc.error = null;
  await s.sync();
  assert.equal(s.where(), 'account');
  assert.equal(acc.doc.cards['t/a'].n, 1);
  s.forgetIfSent();
  assert.equal(storage.getItem(s.key), null, 'after logging out nothing stays on a shared device');
});
await test('an answer given while saving is not lost', async () => {
  const acc = fakeAccount();
  const s = api.createCardStore({ storage: fakeStorage(), userId: 'u', now, timers: timers(), remote: { load: acc.remote.load, save: async (d) => { const copy = plain(d); if (!acc.saves) s.grade('t/b', 3, when); acc.saves++; acc.doc = copy; } } });
  s.grade('t/a', 3, when);
  await s.flush();
  assert.equal(s.where(), 'waiting');
  await s.flush();
  assert.equal(s.where(), 'account');
  assert.ok(acc.doc.cards['t/b']);
});
await test('cards studied before logging in are joined only when the student says so', () => {
  const storage = fakeStorage();
  api.createCardStore({ storage, now }).grade('t/a', 3, when);
  const acc = fakeAccount();
  const s = api.createCardStore({ storage, userId: 'u', remote: acc.remote, now, timers: timers() });
  assert.equal(s.waiting(), 1);
  assert.equal(s.entries()['t/a'], undefined);
  s.adoptDevice();
  assert.equal(s.waiting(), 0);
  assert.equal(s.entries()['t/a'].n, 1);
  assert.equal(storage.getItem(api.CARDS_KEY), null);
});
await test('the calls to the account name the right table and row', async () => {
  const calls = [];
  const r = api.createCardRemote({ userId: 'u1', rest: async (...a) => { calls.push(plain(a)); return { data: [] }; } });
  await r.load();
  await r.save({ v: 1, cards: {}, own: {} });
  assert.deepEqual(calls[0], ['GET', '/rest/v1/user_cards', { query: { select: 'data', user_id: 'eq.u1' } }]);
  assert.equal(calls[1][2].body.user_id, 'u1');
  assert.match(calls[1][2].headers.Prefer, /merge-duplicates/);
});
done();
