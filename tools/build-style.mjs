// Makes the pictures of the Past Paper Style Questions book from the text files in tools/style/ (tools/style/README.md says how they are written).
//
//   node tools/build-style.mjs                    draw every picture and write STYLE_QUESTIONS in index.html
//   node tools/build-style.mjs m-vectors k-shm    only these topics
//   node tools/build-style.mjs --check            exit with an error if index.html or the pictures do not match the text (no browser needed)
//
// Each topic gets two pictures in style/: <topic>.webp has its questions one under another and <topic>-answers.webp their mark schemes.
// STYLE_QUESTIONS says where each question starts and how tall it is, so the page can cut one out. Needs Playwright with Chromium, and the
// font Carlito (or Calibri). After it has run, run node tools/build-owner.mjs.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(ROOT, 'index.html');
export const SUBJECT_FILES = ['maths', 'physics', 'mechanics'];
export const OUT = path.join(ROOT, 'style');
const WIDTH = 1000;
const MAX_STRIP = 16383; // the tallest WebP there is
const DATA_BLOCK = /^const STYLE_QUESTIONS = \{\n[\s\S]*?\n\};$/m;

/* ---------- reading the text ---------- */

// [{ id, subject, questions: [{ summary, stem: [line], table, fig, answers: [{ part, does, shows }], plot, marks }] }]
export function readTopics() {
  const topics = [];
  for (const subject of SUBJECT_FILES) {
    let topic = null;
    let q = null;
    let inAnswer = false;
    fs.readFileSync(path.join(ROOT, 'tools', 'style', `${subject}.txt`), 'utf8').split('\n').forEach((line, i) => {
      const bad = (why) => { throw new Error(`tools/style/${subject}.txt line ${i + 1}: ${why}: ${line}`); };
      if (line.startsWith('== ')) { topic = { id: line.slice(3).trim(), subject, questions: [] }; topics.push(topic); q = null; return; }
      if (line.startsWith('Q ')) { q = { summary: line.slice(2).trim(), stem: [], table: [], fig: '', answers: [], plot: '' }; inAnswer = false; topic.questions.push(q); return; }
      if (!q) { if (line.trim()) bad('text before the first question'); return; }
      if (line === 'A') { inAnswer = true; return; }
      if (line.startsWith('C ')) return; // a check for check.py
      if (line.startsWith('T ')) { q.table.push(line.slice(2).split(';;').map((x) => x.trim())); return; }
      if (line.startsWith('FIG ')) { q.fig = line.slice(4); return; }
      if (line.startsWith('PLOT ')) { q.plot = line.slice(5); return; }
      if (!inAnswer) { if (line.trim()) q.stem.push(line); return; }
      const m = /^([a-z]?)> (.*)$/.exec(line);
      if (m) {
        const cut = m[2].split(' ;; ');
        if (cut.length !== 2) bad('a mark needs exactly one ;;');
        q.answers.push({ part: m[1], does: cut[0], shows: cut[1] });
      } else if (line.trim()) {
        if (!q.answers.length) bad('not a mark');
        q.answers[q.answers.length - 1].shows += `\n${line}`;
      }
    });
  }
  for (const t of topics) for (const q of t.questions) {
    q.marks = q.answers.length;
    const parts = new Set(stemParts(q.stem).filter((x) => x.part).map((x) => x.part));
    const answered = new Set(q.answers.map((a) => a.part).filter(Boolean));
    const same = parts.size === answered.size && [...parts].every((x) => answered.has(x));
    if (!q.marks || !same || (parts.size && q.answers.some((a) => !a.part))) throw new Error(`${t.id}, "${q.summary}": the parts of the question and of the mark scheme differ`);
  }
  return topics;
}

// The stem as blocks: { part: 'a', text } for a part, { part: '', text } for anything else. Displayed maths can span several lines.
function stemParts(stem) {
  const out = [];
  let open = false; // inside $$ ... $$
  for (const line of stem) {
    const m = open ? null : /^\(([a-z])\) (.*)$/.exec(line);
    if (open) out[out.length - 1].text += `\n${line}`;
    else out.push(m ? { part: m[1], text: m[2] } : { part: '', text: line });
    if ((line.match(/\$\$/g) || []).length % 2) open = !open;
  }
  return out;
}

/* ---------- drawing ---------- */

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let katex = null;
export function maths(text) {
  katex = katex || createRequire(import.meta.url)('../vendor/katex-0.16.47/katex.min.js');
  return text.split(/(\$\$[\s\S]+?\$\$|\$[^$]+\$)/).map((bit) => {
    if (bit.startsWith('$$')) return `<div class="show">${katex.renderToString(bit.slice(2, -2), { throwOnError: true, displayMode: true, strict: 'error', output: 'html' })}</div>`;
    if (bit.startsWith('$')) {
      const html = katex.renderToString(bit.slice(1, -1), { throwOnError: true, strict: 'error', output: 'html' });
      return bit.length > 24 ? html : `<span class="keep">${html}</span>`; // a short formula such as n = 1 stays on one line
    }
    if (bit.includes('$')) throw new Error(`unmatched $ in: ${text}`);
    return esc(bit).replace(/'/g, '\u2019').replace(/(^|\s)"/g, '$1\u201c').replace(/"/g, '\u201d').replace(/\n/g, '<br>');
  }).join('');
}

const ARROW = '<defs><marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z"/></marker></defs>';
function figure(spec) {
  const [head, ...rest] = spec.split(';;').map((x) => x.trim());
  const [kind, size] = head.split(' ');
  if (kind === 'beam') {
    const x = (at) => 60 + (Number(at) / Number(size)) * 480;
    const arrows = rest.map((r) => {
      const [, way, at, label] = /^(up|down) ([\d.]+) (.+)$/.exec(r);
      return way === 'up' ? `<line x1="${x(at)}" y1="122" x2="${x(at)}" y2="78" marker-end="url(#tip)"/><text x="${x(at)}" y="144">${esc(label)}</text>`
        : `<line x1="${x(at)}" y1="28" x2="${x(at)}" y2="66" marker-end="url(#tip)"/><text x="${x(at)}" y="20">${esc(label)}</text>`;
    }).join('');
    return `<svg class="fig" width="600" height="152" viewBox="0 0 600 152">${ARROW}<rect x="60" y="67" width="480" height="10" fill="#ddd"/>${arrows}</svg>`;
  }
  if (kind === 'incline') {
    const a = (Number(size) * Math.PI) / 180;
    const far = [400, 180 - 360 * Math.tan(a)];
    const mid = [40 + 210, 180 - 210 * Math.tan(a)];
    const top = Math.floor(Math.min(0, far[1] - 30));
    return `<svg class="fig" width="440" height="${200 - top}" viewBox="0 ${top} 440 ${200 - top}">
      <path d="M40 180H400V${far[1]}Z" fill="none"/><g transform="translate(${mid}) rotate(${-size})"><rect x="-32" y="-38" width="64" height="38" fill="#ddd"/></g>
      <path d="M95 180A55 55 0 0 0 ${40 + 55 * Math.cos(a)} ${180 - 55 * Math.sin(a)}" fill="none"/><text x="122" y="172">${size}°</text></svg>`;
  }
  throw new Error(`unknown figure: ${spec}`);
}

function plot(spec) {
  const [range, body, ...extra] = spec.split(';;').map((x) => x.trim());
  const [x0, x1, y0, y1] = range.split(' ').map(Number);
  const W = 420;
  const H = Math.round((W * (y1 - y0)) / (x1 - x0));
  const X = (x) => ((x - x0) / (x1 - x0)) * W;
  const Y = (y) => ((y1 - y) / (y1 - y0)) * H;
  const f = new Function('x', `return ${body};`); // the text files are written by hand in this repository
  let d = '';
  let pen = false;
  for (let i = 0; i <= 1200; i++) {
    const x = x0 + ((x1 - x0) * i) / 1200;
    const y = f(x);
    if (!Number.isFinite(y) || y < y0 || y > y1) { pen = false; continue; }
    d += `${pen ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(y).toFixed(1)}`;
    pen = true;
  }
  const more = extra.map((e) => {
    const [k, a, b] = e.split(' ');
    if (k === 'v') return `<line class="dash" x1="${X(+a)}" x2="${X(+a)}" y1="0" y2="${H}"/>`;
    if (k === 'l') return `<line class="dash" x1="${X(x0)}" y1="${Y(a * x0 + +b)}" x2="${X(x1)}" y2="${Y(a * x1 + +b)}"/>`;
    if (k === 'pt') return `<circle cx="${X(+a)}" cy="${Y(+b)}" r="4" fill="#000"/><text class="left" x="${X(+a) + 8}" y="${Y(+b) + 22}">(${a.replace('-', '−')}, ${b.replace('-', '−')})</text>`;
    throw new Error(`unknown part of a plot: ${e}`);
  }).join('');
  return `<svg class="fig" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${ARROW}<line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" marker-end="url(#tip)"/><line y1="${H}" y2="0" x1="${X(0)}" x2="${X(0)}" marker-end="url(#tip)"/><path d="${d}" fill="none" stroke-width="2.4"/>${more}</svg>`;
}

function questionHtml(q, n) {
  const parts = stemParts(q.stem);
  const has = parts.some((p) => p.part);
  const table = q.table.length ? `<div class="row"><b></b><div><table class="data">${q.table.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${maths(c)}</td>` : `<th>${maths(c)}</th>`)).join('')}</tr>`).join('')}</table></div><i></i></div>` : '';
  const fig = q.fig ? `<div class="row"><b></b><div>${figure(q.fig)}</div><i></i></div>` : '';
  // The table and the figure follow the opening text, before the first part.
  const lead = parts.findIndex((p) => p.part);
  const at = lead < 0 ? parts.length : lead;
  const rows = parts.map((p, i) => {
    const count = p.part ? q.answers.filter((a) => a.part === p.part).length : !has && i === parts.length - 1 ? q.marks : '';
    return `<div class="row${p.part ? ' part' : ''}"><b>${i === 0 ? `${n}.` : ''}</b>${p.part ? `<u>(${p.part})</u>` : ''}<div>${maths(p.text)}</div><i>${count}</i></div>`;
  });
  return `<section class="q">${[...rows.slice(0, at), fig, table, ...rows.slice(at)].join('')}</section>`;
}

function answerHtml(q, n) {
  const groups = [];
  q.answers.forEach((a, i) => {
    if (!groups.length || groups[groups.length - 1].part !== a.part) groups.push({ part: a.part, rows: [] });
    groups[groups.length - 1].rows.push({ ...a, i: i + 1 });
  });
  const body = groups.map((g, gi) => g.rows.map((r, i) => `<tr class="${i ? '' : 'first'}"><td class="n">${gi || i ? '' : `${n}.`}</td><td class="p">${i || !g.part ? '' : `(${g.part})`}</td>
    <td><div class="mark"><span>•<sup>${r.i}</sup></span><div>${maths(r.does)}</div></div></td><td><div class="mark"><span>•<sup>${r.i}</sup></span><div>${maths(r.shows)}</div></div></td><td class="m">${i ? '' : g.rows.length}</td></tr>`).join('')).join('');
  return `<section class="a"><table><colgroup><col style="width:48px"><col style="width:46px"><col style="width:352px"><col><col style="width:72px"></colgroup>
    <tr class="head"><th colspan="2">Question</th><th>What earns the mark</th><th>Working</th><th>Marks</th></tr>${body}</table>${q.plot ? plot(q.plot) : ''}</section>`;
}

export const CSS = `
  * { box-sizing: border-box; }
  body { margin: 0; width: ${WIDTH}px; background: #fff; color: #000; font: 25px/1.38 Carlito, Calibri, sans-serif; }
  .katex { font-size: 1.04em; }
  .katex .base { padding: 3px 0; }
  .keep { white-space: nowrap; }
  .show { margin: 14px 0; } .show .katex-display { margin: 0; text-align: left; } .show .katex-display > .katex { text-align: left; padding-left: 60px; }
  section { overflow: hidden; }
  .q { padding: 14px 30px 26px 26px; }
  .row { display: flex; align-items: baseline; margin-top: 12px; }
  .row:first-child { margin-top: 0; }
  .row > b { flex: 0 0 48px; } .row > u { flex: 0 0 46px; text-decoration: none; }
  .row > div { flex: 1; min-width: 0; padding-right: 30px; } .row > i { flex: 0 0 24px; font-style: normal; font-weight: bold; text-align: right; align-self: flex-end; }
  .part { margin-top: 18px; }
  table { border-collapse: collapse; }
  .data { margin: 8px 0; } .data td, .data th { border: 1.5px solid #000; padding: 6px 16px; text-align: center; font-weight: normal; } .data th { text-align: left; }
  .fig { display: block; margin: 8px 0 8px 40px; overflow: visible; }
  svg line, svg path, svg rect { stroke: #000; stroke-width: 1.8; } svg marker path { stroke: none; }
  svg text { font: 22px Carlito, Calibri, sans-serif; text-anchor: middle; stroke: none; } svg .left { text-anchor: start; paint-order: stroke; stroke: #fff; stroke-width: 7; } svg .dash { stroke-dasharray: 7 6; stroke-width: 1.4; }
  .a { padding: 2px 6px 22px; font-size: 23px; }
  .a table { width: 100%; table-layout: fixed; }
  .a > .fig { margin: 24px 0 0 280px; }
  .a th { border: 1.6px solid #000; background: #dcdcdc; padding: 9px 4px; }
  .a td { border-left: 1.6px solid #000; border-right: 1.6px solid #000; padding: 8px 10px; vertical-align: baseline; }
  .a tr.first td { border-top: 1.6px solid #000; padding-top: 12px; } .a tr:last-child td { border-bottom: 1.6px solid #000; padding-bottom: 14px; }
  .mark { display: flex; align-items: baseline; } .mark > span { flex: 0 0 30px; } .mark > div { flex: 1; min-width: 0; } .a sup { font-size: 0.62em; line-height: 0; }
  .a .n, .a .m { font-weight: bold; text-align: center; padding: 8px 2px; } .a .p { text-align: center; padding: 8px 2px; }
  .a .show .katex-display > .katex { padding-left: 0; }`;

const file = (id, answers) => path.join(OUT, `${id}${answers ? '-answers' : ''}.webp`);

// Draws one strip and returns [top, height] of every section on it.
export async function drawStrip(page, sections, out, css = CSS) {
  await page.setContent(`<!doctype html><base href="${pathToFileURL(ROOT).href}/"><link rel="stylesheet" href="${pathToFileURL(path.join(ROOT, 'vendor/katex-0.16.47/katex.min.css')).href}"><style>${css}</style>${sections.join('')}`, { waitUntil: 'load' });
  const spots = await page.evaluate(async () => {
    await document.fonts.ready;
    // Working that is wider than its column is made smaller until it fits.
    for (const box of document.querySelectorAll('.row > div, .mark > div')) {
      const edge = () => box.getBoundingClientRect().right - parseFloat(getComputedStyle(box).paddingRight) + 0.5;
      const right = () => Math.max(0, ...[...box.querySelectorAll('.katex .base, .data')].map((e) => e.getBoundingClientRect().right));
      let size = 100;
      while (right() > edge() && size > 60) { size -= 4; box.style.fontSize = `${size}%`; }
      if (right() > edge()) throw new Error(`too wide: ${box.textContent}`);
      if (size < 80) box.dataset.small = String(size);
    }
    // Whole pixels, so that a cut never goes through the next question.
    for (const s of document.querySelectorAll('section')) s.style.height = `${Math.ceil(s.getBoundingClientRect().height)}px`;
    return { spots: [...document.querySelectorAll('section')].map((s) => { const r = s.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }), small: [...document.querySelectorAll('[data-small]')].map((e) => `${e.dataset.small}% ${e.textContent.slice(0, 60)}`) };
  });
  spots.small.forEach((s) => console.log(`  small print in ${path.basename(out)}: ${s}`));
  const last = spots.spots[spots.spots.length - 1];
  const height = last[0] + last[1];
  if (height > MAX_STRIP) throw new Error(`${path.basename(out)} would be ${height} pixels tall`);
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: WIDTH, height }, fullPage: true });
  // Grey, then WebP without loss (quality 1), which is smaller than PNG and keeps small print sharp.
  const webp = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    for (let i = 0; i < d.data.length; i += 4) { const g = Math.round((d.data[i] + d.data[i + 1] + d.data[i + 2]) / 51) * 17; d.data[i] = g; d.data[i + 1] = g; d.data[i + 2] = g; }
    x.putImageData(d, 0, 0);
    return c.toDataURL('image/webp', 1);
  }, `data:image/png;base64,${png.toString('base64')}`);
  fs.writeFileSync(out, Buffer.from(webp.split(',')[1], 'base64'));
  return spots.spots;
}

/* ---------- the data in index.html ---------- */

// A short print of a topic's text, kept beside its pictures: --check fails when the text has changed since they were drawn.
export const textPrint = (topic) => crypto.createHash('sha256').update(JSON.stringify(topic.questions)).digest('hex').slice(0, 10);
export function readStyleData(html = fs.readFileSync(INDEX, 'utf8')) {
  const m = DATA_BLOCK.exec(html);
  if (!m) throw new Error('index.html has no const STYLE_QUESTIONS block');
  return JSON.parse(m[0].slice('const STYLE_QUESTIONS = '.length, -1));
}
const formatStyleData = (data) => `const STYLE_QUESTIONS = {\n${Object.entries(data).map(([id, v]) => `${JSON.stringify(id)}:${JSON.stringify(v)}`).join(',\n')}\n};`;

export function problems() {
  const data = readStyleData();
  const topics = readTopics();
  const out = [];
  if (Object.keys(data).join() !== topics.map((t) => t.id).join()) out.push('the topics in index.html are not the topics in tools/style');
  for (const t of topics) {
    const d = data[t.id];
    if (!d || d.print !== textPrint(t)) out.push(`${t.id}: the pictures were not drawn from the text as it is now`);
    for (const answers of [false, true]) if (!fs.existsSync(file(t.id, answers))) out.push(`${t.id}: a picture is missing`);
  }
  return out;
}

async function build(only) {
  const topics = readTopics();
  const unknown = only.filter((id) => !topics.some((t) => t.id === id));
  if (unknown.length) throw new Error(`no such topic: ${unknown.join(', ')}`);
  const html = fs.readFileSync(INDEX, 'utf8');
  const old = readStyleData(html);
  const data = {};
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ args: ['--disable-lcd-text', '--allow-file-access-from-files'] });
  // Drawn from a file, so that the fonts next to it may be read.
  const blank = path.join(OUT, '.blank.html');
  fs.writeFileSync(blank, '');
  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: 1200 } });
    await page.goto(pathToFileURL(blank).href);
    for (const t of topics) {
      if (only.length && !only.includes(t.id)) { if (old[t.id]) data[t.id] = old[t.id]; continue; }
      const q = await drawStrip(page, t.questions.map((x, i) => questionHtml(x, i + 1)), file(t.id, false));
      const a = await drawStrip(page, t.questions.map((x, i) => answerHtml(x, i + 1)), file(t.id, true));
      data[t.id] = { print: textPrint(t), q: t.questions.map((x, i) => [x.summary, x.marks, ...q[i], ...a[i]]) };
      console.log(`${t.id}: ${t.questions.length} questions`);
    }
  } finally {
    fs.rmSync(blank, { force: true });
    await browser.close();
  }
  fs.writeFileSync(INDEX, html.replace(DATA_BLOCK, () => formatStyleData(data)));
  console.log('STYLE_QUESTIONS written. Now run node tools/build-owner.mjs.');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  if (process.argv.includes('--check')) {
    const list = problems();
    if (list.length) { console.error(list.join('\n')); process.exit(1); }
    console.log('The pictures match the text.');
  } else await build(process.argv.slice(2));
}
