// Checks the Tutor without a browser: every topic has a whole lesson, every formula draws, every past question named is a real one, every quiz
// question has one right answer, and every experiment draws at both ends of every slider.
// Run with:  node tests/tutor.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readSiteData } from '../tools/site-data.mjs';
import { root, html, runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const plain = (x) => JSON.parse(JSON.stringify(x)); // values made in the sandbox have its own Object and Array
const read = (f) => fs.readFileSync(path.join(root, 'tutor', f), 'utf8');
const DATA = readSiteData(html);
const api = runSections(['marking', 'tutorText', 'flashcards'], ['parseLessons', 'wholeLesson', 'lessonQuestion', 'mathParts', 'lessonParts', 'matchQuestion', 'tutorTurns', 'ASK_LIMITS']);
const lessons = {};
const twice = [];
for (const s of Object.keys(DATA.topics)) for (const [id, l] of Object.entries(plain(api.parseLessons(read(`${s}.txt`))))) { if (lessons[id]) twice.push(id); lessons[id] = l; }
const topics = Object.entries(DATA.topics).flatMap(([subject, list]) => list.map((t) => ({ ...t, subject, lesson: plain(api.wholeLesson(lessons, t.id)) })));
const { TUTOR_LABS: labs, Scene } = new Function(`${['labs.js', 'labs-mechanics.js', 'labs-maths.js', 'labs-physics.js', 'goals.js'].map(read).join('\n')}\nreturn { TUTOR_LABS, Scene };`)();
const katexPath = /script: '(vendor\/katex-[\d.]+\/katex\.min\.js)'/.exec(html)[1];
const katex = createRequire(import.meta.url)(path.join(root, katexPath));
const isList = (c) => Array.isArray(c[2]);

// Words with maths in them: every dollar closed, every ** closed outside the maths, every formula readable by KaTeX.
function checkWords(where, words) {
  for (const p of api.mathParts(words)) {
    if (p.math === undefined) assert.ok(!/[$\\]|\*\*|—/.test(p.text), `${where}: "${p.text}" in "${words}"`);
    else assert.doesNotThrow(() => katex.renderToString(p.math, { displayMode: p.block, throwOnError: true, strict: 'ignore', macros: { '\\cosec': '\\operatorname{cosec}' } }), `${where}: ${p.math}`);
  }
}

await test('every topic of the three courses has a whole lesson, and no lesson is for a topic that does not exist', () => {
  assert.ok(topics.length >= 60);
  assert.deepEqual(twice, []);
  assert.deepEqual(Object.keys(lessons).sort(), topics.map((t) => t.id).sort());
  for (const { id, lesson } of topics) {
    assert.ok(lesson.idea && lesson.body.length, `${id} explains nothing`);
    for (const [part, least] of [['egs', 1], ['slips', 2], ['asked', 1], ['next', 1], ['quiz', 1]]) assert.ok(lesson[part].length >= least, `${id} has too few ${part}`);
  }
});

await test('every formula draws, and no dollar sign or ** is left over', () => {
  for (const [id, l] of Object.entries(lessons)) {
    const words = [l.idea, ...l.body.flatMap((b) => b.items || (b.text && !/^@@[a-z0-9-]+$/.test(b.text) ? [b.text] : [])), ...l.egs.flatMap((e) => [e.title, e.question, ...e.steps.flatMap((s) => [s.step, s.why])]), ...l.slips.flatMap((s) => [s.wrong, s.right]), ...l.asked.map((a) => a.how), ...l.next.flatMap((n) => [n.ask, n.answer]), ...l.quiz.flatMap((q) => [q.ask, ...q.options.flatMap((o) => [o.words, o.why])])];
    for (const w of words) checkWords(id, w);
  }
});

await test('every sketch named in a lesson is one of the flashcard sketches', () => {
  for (const [id, l] of Object.entries(lessons)) for (const b of l.body) { const m = /^@@([a-z0-9-]+)$/.exec(b.text || ''); if (m) assert.ok(new RegExp(`['"]?${m[1]}['"]?(:| \\()`).test(html), `${id}: ${m[1]}`); }
});

await test('worked examples have steps, slips say what to do instead, and quiz questions have one right answer with a reason for each', () => {
  for (const [id, l] of Object.entries(lessons)) {
    for (const e of l.egs) assert.ok(e.question && e.steps.length >= 2, `${id}: ${e.title}`);
    for (const s of l.slips) { assert.ok(s.right, `${id}: ${s.wrong}`); assert.match(s.source, /^(20\d\d)?$/, `${id}: ${s.source}`); }
    for (const n of l.next) assert.ok(n.answer, `${id}: ${n.ask}`);
    for (const q of l.quiz) { assert.equal(q.options.filter((o) => o.right).length, 1, `${id}: ${q.ask}`); assert.ok(q.options.length >= 2 && q.options.every((o) => o.why), `${id}: ${q.ask}`); }
  }
});

await test('every past question a lesson points to is on the site, and at least one is filed under that topic', () => {
  const tagged = new Set(Object.values(DATA.papers).flat().flatMap((p) => (p.questions || []).flatMap((q) => q.topicIds)));
  for (const { id, subject, lesson } of topics) {
    const found = lesson.asked.flatMap((a) => { assert.ok(a.refs.length, `${id}: ${a.how}`); return a.refs.map((r) => { const q = api.lessonQuestion(DATA.papers, subject, r); assert.ok(q, `${id}: no question ${r}`); return q.paper.questions[q.index].topicIds; }); });
    if (tagged.has(id)) assert.ok(found.some((t) => t.includes(id)), `${id} has questions, but the lesson points to none of them`);
  }
});

await test('every experiment is used, and is set up with sliders and values it has', () => {
  const used = new Set();
  const check = (where, name, set) => {
    const lab = labs[name];
    assert.ok(lab, `${where}: no experiment called ${name}`);
    for (const [k, v] of Object.entries(set)) {
      const c = lab.controls.find((x) => x[0] === k);
      assert.ok(c || lab.toggles.some((x) => x[0] === k), `${where}: ${name} has no ${k}`);
      if (c && isList(c)) assert.ok(c[2].some((o) => String(o[0]) === String(v)), `${where}: ${name} ${k}=${v}`);
      else if (c) { const steps = (v - c[2]) / c[4]; assert.ok(v >= c[2] && v <= c[3] && Math.abs(steps - Math.round(steps)) < 1e-6, `${where}: ${name} ${k}=${v} is not on the slider`); }
    }
  };
  for (const { id, lesson } of topics) for (const b of lesson.body) if (b.kind === 'lab') { used.add(b.name); check(id, b.name, b.set); }
  for (const [name, lab] of Object.entries(labs)) for (const t of lab.tries) { check('try', name, t[1]); checkWords(name, t[0]); checkWords(name, t[2]); }
  assert.deepEqual(Object.keys(labs).filter((n) => !used.has(n)), []);
});

await test('every experiment draws, and has numbers to show, at both ends of every slider', () => {
  const bad = /NaN|undefined|Infinity/;
  for (const [name, lab] of Object.entries(labs)) {
    const base = Object.fromEntries([...lab.controls.map((c) => [c[0], isList(c) ? c[3] : c[5]]), ...lab.toggles.map((t) => [t[0], t[2]])]);
    const sets = [base, ...lab.tries.map((t) => ({ ...base, ...t[1] })), ...lab.controls.flatMap((c) => (isList(c) ? c[2].map((o) => o[0]) : [c[2], c[3]]).map((v) => ({ ...base, [c[0]]: v }))), ...lab.toggles.map((t) => ({ ...base, [t[0]]: !t[2] }))];
    for (const v of sets) {
      const at = `${name} ${JSON.stringify(v)}`;
      const end = lab.time ? lab.time(v) : 0;
      assert.ok(end >= 0 && Number.isFinite(end), at);
      for (const t of lab.time ? [0, end / 3, end] : [0]) {
        const g = new Scene(320, 300);
        lab.draw(g, v, t);
        assert.doesNotMatch(g.svg(), bad, at);
        assert.doesNotMatch(JSON.stringify([lab.now(v, t), lab.bars ? lab.bars(v, t) : 0]), /NaN|undefined|Infinity|null/, at);
      }
      const work = lab.work(v);
      assert.doesNotMatch(JSON.stringify(work), bad, at);
      for (const w of work.flat()) checkWords(at, String(w));
    }
  }
});

await test('every target starts not hit, can be hit on the sliders, and keeps still what it says is kept still', () => {
  const goals = Object.entries(labs).flatMap(([name, lab]) => (lab.goals || []).map((g) => [name, lab, g]));
  assert.ok(goals.length >= 50);
  for (const [name, lab, g] of goals) {
    const at = `${name}: ${g.ask}`;
    const known = new Map(lab.controls.map((c) => [c[0], c]));
    const base = Object.fromEntries([...lab.controls.map((c) => [c[0], isList(c) ? c[3] : c[5]]), ...lab.toggles.map((t) => [t[0], t[2]])]);
    for (const [k, v] of Object.entries({ ...g.from, ...g.one })) {
      const c = known.get(k);
      if (!c) { assert.ok(lab.toggles.some((t) => t[0] === k), `${at}: no ${k}`); continue; }
      if (isList(c)) assert.ok(c[2].some((o) => o[0] === v), `${at}: ${k}`);
      else { const steps = (v - c[2]) / c[4]; assert.ok(v >= c[2] && v <= c[3] && Math.abs(steps - Math.round(steps)) < 1e-6, `${at}: ${k}=${v} is not on the slider`); }
    }
    for (const k of g.hold) { assert.ok(known.has(k), `${at}: no ${k}`); assert.ok(!(k in g.one), `${at}: moves ${k}`); }
    const start = { ...base, ...g.from };
    const end = { ...start, ...g.one };
    assert.equal(g.won(start), false, `${at}: hit at the start`);
    assert.equal(g.won(end), true, `${at}: the way shown does not hit it`);
    for (const w of [g.ask, g.why, g.far(start)]) { assert.ok(w, at); assert.doesNotMatch(w, /NaN|undefined|Infinity/, at); checkWords(at, w); }
    const s = new Scene(320, 300);
    lab.draw(s, { ...start, ...g.show }, 0);
    assert.doesNotMatch(s.svg(), /NaN|undefined|Infinity/, at);
  }
});

await test('a question leads to the part of the lesson that explains it', () => {
  const find = (paperId, n, topic) => {
    const { subject, lesson } = topics.find((t) => t.id === topic);
    const paper = DATA.papers.find((p) => p.id === paperId);
    return api.matchQuestion(lesson, paperId, subject, paper.questions.find((q) => String(q.n) === n));
  };
  assert.equal(find('maths-2026-p1', '3', 'm-complex-polar').section.title, "De Moivre's theorem");
  assert.equal(find('physics-2023', '12', 'p-polarisation').section.title, "Brewster's angle");
  assert.equal(find('mechanics-2022', '10', 'k-circular').section.title, 'Vertical circles');
  // Most questions find a part, and every part is one the page has.
  let [all, found] = [0, 0];
  for (const { id, subject, lesson } of topics) {
    const parts = new Set(api.lessonParts(lesson).map((x) => x.id));
    for (const p of DATA.papers) if (p.subject === subject) for (const q of p.questions || []) if (q.topicIds.includes(id)) {
      const m = api.matchQuestion(lesson, p.id, subject, q);
      all += 1;
      if (m.section) found += 1;
      for (const x of Object.values(m)) if (x) assert.ok(parts.has(x.id), `${id}: ${x.id}`);
    }
  }
  assert.ok(found / all > 0.7, `${found} of ${all}`);
});

await test('a question to the tutor carries the lesson once, the last few answers, and fits what the service takes', () => {
  for (const { id, name, lesson } of topics) {
    const talk = Array.from({ length: 9 }, (_, i) => ({ ask: `q${i}`, answer: 'x'.repeat(9000) }));
    const turns = plain(api.tutorTurns({ course: 'Advanced Higher', name, lesson, labs: ['"A" is set to 1'], talk, ask: 'Why?' }));
    assert.equal(turns.length, 11, id);
    turns.forEach((t, i) => { assert.equal(t.role, i % 2 ? 'assistant' : 'user'); assert.ok(t.content && t.content.length <= 40000, id); });
    assert.equal(turns.filter((t) => t.content.includes('<<<')).length, 1);
    assert.ok(turns[0].content.includes(lesson.idea) && turns[0].content.endsWith('q4'), id);
    assert.match(turns[10].content, /^Why\?[\s\S]+is set to 1$/);
  }
});

await test('the Tutor is only in the owner copy', () => {
  assert.match(html, /const TUTOR_ON = OWNER_COPY;/);
});

done();
