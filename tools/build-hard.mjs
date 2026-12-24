// Makes the pictures and the printable papers of the Grade A Challenge questions from the text files in tools/hard/ (tools/hard/README.md says how
// they are written). The drawing itself is done by tools/build-style.mjs.
//
//   node tools/build-hard.mjs                    draw every picture and write HARD_QUESTIONS in index.html
//   node tools/build-hard.mjs m-diffeq k-shm     only these topics
//   node tools/build-hard.mjs --pdf <folder>     write the papers and marking instructions of all three subjects as PDF files
//   node tools/build-hard.mjs --check            exit with an error if index.html or the pictures do not match the text (no browser needed)
//
// Each topic gets two pictures in hard/: <topic>.webp and <topic>-answers.webp. After it has run, run node tools/build-owner.mjs.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CSS as STYLE_CSS, SUBJECT_FILES, drawStrip, maths } from './build-style.mjs';
import { FIGURES } from './hard/figures.mjs';
import { readSiteData } from './site-data.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(ROOT, 'index.html');
export const OUT = path.join(ROOT, 'hard');
const DATA_BLOCK = /^const HARD_QUESTIONS = \{\n[\s\S]*?\n\};$/m;

/* ---------- reading the text ---------- */

// [{ id, subject, questions: [{ summary, paper, crossover, why, stem: [block], answers: [{ part, does, shows }], figs: [name], marks }] }]
// A block is { text, a, i } (a and i are '' for text that belongs to no part), { table: [[cell]] } or { fig, cap }.
export function readTopics() {
  const topics = [];
  for (const subject of SUBJECT_FILES) {
    let topic = null;
    let q = null;
    let inAnswer = false;
    let open = false; // inside $$ ... $$
    fs.readFileSync(path.join(ROOT, 'tools', 'hard', `${subject}.txt`), 'utf8').split('\n').forEach((line, i) => {
      const bad = (why) => { throw new Error(`tools/hard/${subject}.txt line ${i + 1}: ${why}: ${line}`); };
      const last = q && q.stem[q.stem.length - 1];
      if (line.startsWith('== ')) { topic = { id: line.slice(3).trim(), subject, questions: [] }; topics.push(topic); q = null; return; }
      if (line.startsWith('Q ')) { q = { summary: line.slice(2).trim(), paper: '', crossover: '', why: '', stem: [], answers: [], figs: [], marks: 0 }; inAnswer = false; topic.questions.push(q); return; }
      if (!line.trim()) return;
      if (!q) bad('text before the first question');
      if (open) { last.text += `\n${line}`; if (line.includes('$$')) open = false; return; }
      if (line === 'A') { inAnswer = true; return; }
      if (line.startsWith('C ')) return; // a check for check.py
      if (inAnswer) {
        if (line.startsWith('AFIG ')) { q.figs.push(line.slice(5).trim()); return; }
        const m = /^((?:[a-z](?:\.[ivx]+)?)?)> (.*)$/.exec(line);
        const cut = m && m[2].split(' ;; ');
        if (!m || cut.length !== 2) bad('a mark is written "a> what earns it ;; working"');
        q.answers.push({ part: m[1], does: cut[0], shows: cut[1] });
        return;
      }
      if (line.startsWith('P ')) { q.paper = line.slice(2).trim(); return; }
      if (line.startsWith('X ')) { q.crossover = line.slice(2).trim(); return; }
      if (line.startsWith('W ')) { q.why = line.slice(2).trim(); return; }
      if (line.startsWith('FIG ')) { q.stem.push({ fig: line.slice(4).trim(), cap: '' }); return; }
      if (line.startsWith('CAP ')) { if (!last || !last.fig) bad('no figure before it'); last.cap = line.slice(4).trim(); return; }
      if (line.startsWith('T ')) { const row = line.slice(2).split(';;').map((x) => x.trim()); if (last && last.table) last.table.push(row); else q.stem.push({ table: [row] }); return; }
      const m = /^\(([a-z])\) (?:\(([ivx]+)\) )?(.*)$/.exec(line);
      // Displayed maths straight after a part, and a line that starts with "& ", still belong to that part.
      const more = !m && (line.startsWith('& ') || (line.startsWith('$$') && last && last.a));
      const part = more && [...q.stem].reverse().find((b) => b.a);
      if (more && !part) bad('no part before it');
      q.stem.push(m ? { a: m[1], i: m[2] || '', text: m[3] } : more ? { a: part.a, i: part.i, more: true, text: line.replace(/^& /, '') } : { a: '', i: '', text: line });
      if ((line.match(/\$\$/g) || []).length % 2) open = true;
    });
  }
  for (const t of topics) for (const q of t.questions) {
    q.marks = q.answers.length;
    const asked = q.stem.filter((b) => b.a && !b.more).map((b) => (b.i ? `${b.a}.${b.i}` : b.a));
    const leaves = asked.filter((p) => !asked.some((x) => x.startsWith(`${p}.`)));
    const order = [...new Set(q.answers.map((a) => a.part))];
    if (leaves.join() !== order.join()) throw new Error(`${t.id}, "${q.summary}": the parts of the question (${leaves}) and of the marking instructions (${order}) differ`);
    for (const name of [...q.stem.filter((b) => b.fig).map((b) => b.fig), ...q.figs]) if (!FIGURES[name]) throw new Error(`${t.id}, "${q.summary}": there is no figure ${name}`);
    if (!q.why || !q.crossover) throw new Error(`${t.id}, "${q.summary}": W or X is missing`);
  }
  return topics;
}

/* ---------- drawing ---------- */

// Text with its formulas. A line never ends inside a number such as 1.2 × 10⁶, or between a number and its unit.
const SYMBOL = '(?:kg|km|cm|mm|nm|kV|mW|Hz|rad|µF|m|s|h|g|N|J|W|V|A|T|K|H|F|C)';
const POWER = '\\$\\^(?:\\d|\\{[-\\d/]+\\})\\$';
const UNIT = `${SYMBOL}(?:${POWER})?(?: ${SYMBOL}(?:${POWER})?)*(?![a-zA-Z])`;
const WITH_UNIT = new RegExp(`\\$([^$]+)\\$ (${UNIT})`, 'g');
const ALONE = new RegExp(`((?<![a-zA-Z])${SYMBOL}(?:${POWER})?(?: ${SYMBOL}(?:${POWER})?)* ${SYMBOL}${POWER})`, 'g');
const TENS = /(\d[\d.]*\\times ?10\^(?:\{[^{}]*\}|\d))/g;

// Where the last side of an equation starts: after the last = that is not inside brackets.
function lastSide(tex) {
  let depth = 0;
  let at = 0;
  for (let i = 0; i < tex.length; i++) {
    const rest = tex.slice(i);
    if (tex[i] === '{' || /^\\left(?![a-z])/.test(rest)) depth += 1;
    else if (tex[i] === '}' || /^\\right(?![a-z])/.test(rest)) depth -= 1;
    else if (tex[i] === '=' && depth === 0) at = i + 1;
  }
  return at;
}

const words = (text) => {
  const parts = text.replace(TENS, '{$1}').split(WITH_UNIT); // [text, formula, unit, text, formula, unit, ..., text]
  return parts.map((bit, i) => {
    if (i % 3 === 0) return bit.split(ALONE).map((x, k) => (k % 2 ? `<span class="keep">${maths(x)}</span>` : maths(x))).join('');
    if (i % 3 === 2) return '';
    const cut = lastSide(bit);
    return `${cut ? maths(`$${bit.slice(0, cut)}{}$`) : ''}<span class="keep">${maths(`${cut < bit.length ? `$${bit.slice(cut)}$ ` : ''}${parts[i + 1]}`)}</span>`;
  }).join('');
};

function questionHtml(q, n) {
  let seen = '';
  const rows = q.stem.map((b, at) => {
    const num = at ? '' : `${n}.`;
    if (b.fig) return `<div class="row figure"><b>${num}</b><div>${FIGURES[b.fig]()}${b.cap ? `<p>Figure ${n}${b.cap}</p>` : ''}</div><i></i></div>`;
    if (b.table) return `<div class="row"><b>${num}</b><div><table class="data">${b.table.map((r) => `<tr>${r.map((c, j) => (j ? `<td>${maths(c)}</td>` : `<th>${maths(c)}</th>`)).join('')}</tr>`).join('')}</table></div><i></i></div>`;
    const key = b.i ? `${b.a}.${b.i}` : b.a;
    const ends = !q.stem.slice(at + 1).some((x) => x.more && x.a === b.a && x.i === b.i); // the marks stand at the end of the part
    const count = b.a && ends ? q.answers.filter((x) => x.part === key).length || '' : '';
    const letter = b.a && b.a !== seen ? `(${b.a})` : '';
    if (b.a) seen = b.a;
    return `<div class="row${b.a ? ' part' : ''}${b.i && !letter ? ' sub' : ''}${b.more ? ' more' : ''}"><b>${num}</b>${b.a ? `<u>${letter}</u>` : ''}${b.i ? `<u>${b.more ? '' : `(${b.i})`}</u>` : ''}<div>${words(b.text)}</div><i>${count}</i></div>`;
  });
  return `<section class="q${q.stem.filter((b) => b.fig || b.table).length > 1 ? ' full' : ''}">${q.paper === '1' ? '<p class="calc">Do not use a calculator.</p>' : ''}${rows.join('')}</section>`;
}

function answerHtml(q, n) {
  const groups = [];
  q.answers.forEach((a, i) => {
    if (!groups.length || groups[groups.length - 1].part !== a.part) groups.push({ part: a.part, rows: [] });
    groups[groups.length - 1].rows.push({ ...a, i: i + 1 });
  });
  let seen = '';
  const body = groups.map((g, gi) => {
    const [a, i] = g.part.split('.');
    const label = `${a && a !== seen ? `(${a})` : ''}${i ? `${a !== seen ? ' ' : ''}(${i})` : ''}`;
    seen = a;
    return g.rows.map((r, k) => `<tr class="${k ? '' : 'first'}"><td class="n">${gi || k ? '' : `${n}.`}</td><td class="p">${k ? '' : label}</td>
      <td><div class="mark"><span>•<sup>${r.i}</sup></span><div>${words(r.does)}</div></div></td><td><div class="mark"><span>•<sup>${r.i}</sup></span><div>${words(r.shows)}</div></div></td><td class="m">${k ? '' : g.rows.length}</td></tr>`).join('');
  }).join('');
  return `<section class="a"><table><colgroup><col style="width:48px"><col style="width:72px"><col style="width:338px"><col><col style="width:72px"></colgroup>
    <tr class="head"><th colspan="2">Question</th><th>What earns the mark</th><th>Working</th><th>Marks</th></tr>${body}</table>${q.figs.map((f) => FIGURES[f]()).join('')}
    <div class="note"><p><b>Why this is hard.</b> ${maths(q.why)}</p><p><b>Also uses:</b> ${maths(q.crossover)}.</p></div></section>`;
}

const CSS = `${STYLE_CSS}
  svg circle, svg ellipse { stroke: #000; stroke-width: 1.8; } svg .thin { stroke-width: 1.3; } svg .g1 { stroke: #dedede; stroke-width: 1; } svg .g2 { stroke: #aaa; stroke-width: 1; }
  .q .katex { white-space: nowrap; }
  .calc { margin: 0 0 12px 48px; font-style: italic; }
  .figure { margin: 18px 0; } .figure .fig { margin: 8px auto; } .figure p { margin: 10px 0 0; text-align: center; font-weight: bold; }
  .sub, .more { margin-top: 12px; } .sub > u:first-of-type { visibility: hidden; }
  .data { margin: 12px 0; }
  .a .p { white-space: nowrap; }
  .note { margin: 16px 2px 0; border-left: 5px solid #999; padding: 2px 0 2px 16px; } .note p { margin: 6px 0; }`;

const file = (id, answers) => path.join(OUT, `${id}${answers ? '-answers' : ''}.webp`);

/* ---------- the data in index.html ---------- */

export const textPrint = (topic) => crypto.createHash('sha256').update(JSON.stringify([topic.questions, topic.questions.flatMap((q) => [...q.stem.map((b) => b.fig).filter(Boolean), ...q.figs]).map((f) => FIGURES[f]())])).digest('hex').slice(0, 10);
export function readHardData(html = fs.readFileSync(INDEX, 'utf8')) {
  const m = DATA_BLOCK.exec(html);
  if (!m) throw new Error('index.html has no const HARD_QUESTIONS block');
  return JSON.parse(m[0].slice('const HARD_QUESTIONS = '.length, -1));
}
const formatData = (data) => `const HARD_QUESTIONS = {\n${Object.entries(data).map(([id, v]) => `${JSON.stringify(id)}:${JSON.stringify(v)}`).join(',\n')}\n};`;

export function problems() {
  const data = readHardData();
  const topics = readTopics();
  const out = [];
  if (Object.keys(data).join() !== topics.map((t) => t.id).join()) out.push('the topics in index.html are not the topics in tools/hard');
  for (const t of topics) {
    if (!data[t.id] || data[t.id].print !== textPrint(t)) out.push(`${t.id}: the pictures were not drawn from the text as it is now`);
    for (const answers of [false, true]) if (!fs.existsSync(file(t.id, answers))) out.push(`${t.id}: a picture is missing`);
  }
  return out;
}

// Opens a page that may read the fonts next to it, and closes the browser afterwards.
async function withPage(work) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ args: ['--disable-lcd-text', '--allow-file-access-from-files'] });
  fs.mkdirSync(OUT, { recursive: true });
  const blank = path.join(OUT, '.blank.html');
  fs.writeFileSync(blank, '');
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1200 } });
    await page.goto(pathToFileURL(blank).href);
    await work(page);
  } finally {
    fs.rmSync(blank, { force: true });
    await browser.close();
  }
}

async function build(only) {
  const topics = readTopics();
  const unknown = only.filter((id) => !topics.some((t) => t.id === id));
  if (unknown.length) throw new Error(`no such topic: ${unknown.join(', ')}`);
  const html = fs.readFileSync(INDEX, 'utf8');
  const old = readHardData(html);
  const data = {};
  await withPage(async (page) => {
    for (const t of topics) {
      if (only.length && !only.includes(t.id)) { if (old[t.id]) data[t.id] = old[t.id]; continue; }
      const q = await drawStrip(page, t.questions.map((x, i) => questionHtml(x, i + 1)), file(t.id, false), CSS);
      const a = await drawStrip(page, t.questions.map((x, i) => answerHtml(x, i + 1)), file(t.id, true), CSS);
      data[t.id] = { print: textPrint(t), q: t.questions.map((x, i) => [x.summary, x.marks, ...q[i], ...a[i]]) };
      console.log(`${t.id}: ${t.questions.length} questions`);
    }
  });
  fs.writeFileSync(INDEX, html.replace(DATA_BLOCK, () => formatData(data)));
  console.log('HARD_QUESTIONS written. Now run node tools/build-owner.mjs.');
}

/* ---------- the printable papers ---------- */

const PDF_CSS = `${CSS}
  @page { size: A4; margin: 16mm 14mm 18mm; }
  body { width: auto; font-size: 11.5pt; }
  .q { padding: 4mm 0 9mm; overflow: visible; } .row > b { flex-basis: 10mm; } .row > u { flex-basis: 9mm; } .row > div { padding-right: 9mm; } .row > i { flex-basis: 6mm; }
  .calc { margin: 0 0 3mm 10mm; }
  .fig { zoom: 0.72; } .full .fig { zoom: 0.5; margin: 4px auto; } .q, .a, .row, .a tr, .fig, .note, table.data { break-inside: avoid; } /* a question that fits on one page is not split */
  .topic { font-size: 12.5pt; font-weight: bold; border-bottom: 1pt solid #000; margin: 5mm 0 2mm; padding-bottom: 1mm; display: flex; justify-content: space-between; break-after: avoid; }
  .a { padding: 0 0 8mm; font-size: 10pt; overflow: visible; } .a > .fig { margin: 5mm auto 0; }
  .a col:nth-child(1) { width: 9mm !important; } .a col:nth-child(2) { width: 15mm !important; } .a col:nth-child(3) { width: 62mm !important; } .a col:nth-child(5) { width: 14mm !important; }
  .a td { padding: 1.6mm 2mm; } .a th { padding: 1.6mm 1mm; } .mark > span { flex-basis: 6mm; }
  .a tr.head { break-after: avoid; }
  .cover { height: 250mm; display: flex; flex-direction: column; break-after: page; } .cover h1 { font-size: 30pt; margin: 34mm 0 2mm; } .cover h2 { font-size: 18pt; font-weight: normal; margin: 0 0 14mm; }
  .cover p, .cover li { font-size: 12.5pt; margin: 2.5mm 0; } .cover .total { font-weight: bold; margin-top: 8mm; } .cover .foot { margin-top: auto; font-size: 10pt; color: #333; }
  .end { text-align: center; font-weight: bold; margin: 8mm 0; }`;

function paperHtml(subject, site, topics, answers) {
  const label = { maths: 'Mathematics', physics: 'Physics', mechanics: 'Mathematics of Mechanics' }[subject];
  const all = topics.flatMap((t) => t.questions);
  const total = all.reduce((s, q) => s + q.marks, 0);
  let n = 0;
  const notes = {
    maths: ['Questions marked “Do not use a calculator” are in the style of Paper 1. The others are in the style of Paper 2.', 'Full credit needs appropriate working. State the units for your answer where appropriate.'],
    physics: ['Use the data sheet and relationships sheet of the exam.', 'Show your working and give final answers to an appropriate number of significant figures.', 'Diagrams are not to scale.'],
    mechanics: ['Take the magnitude of the acceleration due to gravity, g, to be 9.8 m s⁻² where appropriate.', 'Full credit needs appropriate working. State the units for your answer where appropriate.', 'Diagrams are not to scale.'],
  }[subject];
  const cover = `<div class="cover"><h1>${label}</h1><h2>Advanced Higher: Grade A Challenge ${answers ? 'Marking Instructions' : 'Questions'}</h2>
    <p class="total">Total marks: ${total}, in ${all.length} questions (two for each of the ${topics.length} topics)</p>
    ${answers ? '<p>Each bullet is worth one mark. Other correct methods earn the same marks.</p><p>After each question there is a note on why it is hard. Notes that name a year refer to what the SQA course report for that year says about candidates’ answers.</p>'
    : `<ul>${notes.map((x) => `<li>${x}</li>`).join('')}<li>This is a bank of questions, not one exam. Allow about ${{ maths: '1.8', mechanics: '1.8', physics: '1.2' }[subject]} minutes for each mark.</li></ul>`}
    <p class="foot">Written with AI for the Summit past paper site, in the style of an Advanced Higher exam. Not an SQA publication, and not taken from any past paper.</p></div>`;
  const body = topics.map((t) => {
    const name = site.topics[subject].find((x) => x.id === t.id).name;
    return `<div class="topic"><span>${maths(name)}</span>${answers ? '' : '<span>MARKS</span>'}</div>${t.questions.map((q) => { n += 1; return answers ? answerHtml(q, n) : questionHtml(q, n); }).join('')}`;
  }).join('');
  return `${cover}${body}<p class="end">[END OF ${answers ? 'MARKING INSTRUCTIONS' : 'QUESTIONS'}]</p>`;
}

async function pdf(folder) {
  const topics = readTopics();
  const site = readSiteData(fs.readFileSync(INDEX, 'utf8'));
  fs.mkdirSync(folder, { recursive: true });
  await withPage(async (page) => {
    for (const subject of SUBJECT_FILES) for (const answers of [false, true]) {
      const order = site.topics[subject].map((x) => topics.find((t) => t.id === x.id));
      const link = pathToFileURL(path.join(ROOT, 'vendor/katex-0.16.47/katex.min.css')).href;
      await page.setContent(`<!doctype html><link rel="stylesheet" href="${link}"><style>${PDF_CSS}</style>${paperHtml(subject, site, order, answers)}`, { waitUntil: 'load' });
      await page.evaluate(async () => {
        await document.fonts.ready;
        for (const box of document.querySelectorAll('.mark > div')) for (let size = 100; size > 60 && [...box.querySelectorAll('.katex .base')].some((e) => e.getBoundingClientRect().right > box.getBoundingClientRect().right + 1); size -= 4) box.style.fontSize = `${size - 4}%`;
      });
      const out = path.join(folder, `${{ maths: 'Maths', physics: 'Physics', mechanics: 'Mechanics' }[subject]} Grade A Challenge - ${answers ? 'marking instructions' : 'questions'}.pdf`);
      await page.pdf({ path: out, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font:9px Carlito,sans-serif;width:100%;text-align:center">page <span class="pageNumber"></span></div>' });
      console.log(out);
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2);
  if (args[0] === '--check') {
    const list = problems();
    if (list.length) { console.error(list.join('\n')); process.exit(1); }
    console.log('The pictures match the text.');
  } else if (args[0] === '--pdf') await pdf(path.resolve(args[1] || '.'));
  else await build(args);
}
