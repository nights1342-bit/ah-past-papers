// Makes the pictures of the flashcards for the question book (owner copy only), from the cards in index.html.
//
//   node tools/build-cards.mjs            draw every topic whose cards have changed and write CARD_QUESTIONS in index.html
//   node tools/build-cards.mjs --all      draw every topic again
//   node tools/build-cards.mjs --check    exit with an error if the pictures do not match the cards (no browser needed)
//
// Each topic gets two pictures in card/: <topic>.webp has the fronts of its cards one under another and <topic>-answers.webp the backs.
// A card with more than one example is one question for each example. A card that is repeated from another subject is left out.
// After it has run, run node tools/build-owner.mjs. Needs what tools/build-style.mjs needs.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CSS, drawStrip } from './build-style.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = path.join(ROOT, 'index.html');
const OUT = path.join(ROOT, 'card');
const DATA_BLOCK = /^const CARD_QUESTIONS = \{\n[\s\S]*?\n?\};$/m;
const file = (id, answers) => path.join(OUT, `${id}${answers ? '-answers' : ''}.webp`);

// { topics: [{ id, cards: [{ front, back, source }] }], art } from the site's own code.
function readCards(html) {
  const section = (name) => { const a = html.indexOf(`// ---- site/src/${name}.js`); return html.slice(a, html.indexOf('// ---- site/src/', a + 10)); };
  const code = `${section('flashcardData')}${section('flashcards')}${section('flashcardArt')}
    ({ cards: parseFlashcards(FLASHCARD_TEXT).filter((c) => !c.alsoIn).flatMap((c) => cardExamples(c).map((x) => ({ topic: c.topic, front: x.front, back: x.back, source: x.source }))),
      art: Object.fromEntries(Object.entries(CARD_ART).map(([name, [, width, height, draw]]) => [name, { width, height, svg: draw() }])) })`;
  const { cards, art } = vm.runInNewContext(code, {});
  const topics = [];
  for (const { topic, ...card } of cards) {
    let t = topics.find((x) => x.id === topic);
    if (!t) topics.push(t = { id: topic, cards: [] });
    t.cards.push(card);
  }
  return { topics, art };
}
const print = (topic, art) => crypto.createHash('sha256').update(JSON.stringify([topic.cards, [...JSON.stringify(topic.cards).matchAll(/@@([a-z0-9-]+)/g)].map((m) => art[m[1]] && art[m[1]].svg)])).digest('hex').slice(0, 10);

const katex = createRequire(import.meta.url)('../vendor/katex-0.16.47/katex.min.js');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
const tex = (s, displayMode) => katex.renderToString(s, { displayMode, throwOnError: true, strict: false, output: 'html', maxSize: 20, macros: { '\\cosec': '\\operatorname{cosec}' } });
const lineHtml = (line, art) => {
  const sketch = /^@@([a-z0-9-]+)$/.exec(line.trim());
  if (sketch && art[sketch[1]]) { const { width, height, svg } = art[sketch[1]]; return `<svg class="art" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" stroke="currentColor">${svg}</svg>`; }
  return `<div class="line">${line.split(/(\$\$.+?\$\$|\$[^$]+\$)/).map((bit) => (bit.startsWith('$$') ? `<div class="show">${tex(bit.slice(2, -2), true)}</div>` : bit.startsWith('$') ? tex(bit.slice(1, -1), false) : esc(bit))).join('')}</div>`;
};
const cardHtml = (text, art, n, source) => `<section class="q"><div class="row"><b>${n}</b><div>${text.split('\n').filter((l) => l.trim()).map((l) => lineHtml(l, art)).join('')}${source ? `<div class="from">From ${esc(source)}</div>` : ''}</div></div></section>`;
// The sketches use light colours made for the site's dark cards, so on white paper they are drawn darker.
const CARD_CSS = `${CSS}
  .row > b { flex-basis: 60px; } .line + .line { margin-top: 8px; } .from { margin-top: 8px; font-size: 19px; color: #555; }
  .art { display: block; margin: 10px 0; overflow: visible; } .art [stroke="#7dd3fc"], .art [stroke="#ff8496"], .art [stroke="#ffdc7a"], .art [stroke="#5eeaa0"] { stroke: #333; }
  .art line, .art path, .art rect, .art circle { stroke-width: inherit; } .art line, .art path:not([stroke]), .art rect:not([stroke]) { stroke: inherit; }
  .art text { font: 15px Carlito, Calibri, sans-serif; text-anchor: inherit; fill: #000; stroke: #fff; stroke-width: 5; paint-order: stroke; }
  .row:has(> div > .art:first-child) { align-items: flex-start; }`;

export function readCardData(html) {
  const m = DATA_BLOCK.exec(html);
  if (!m) throw new Error('index.html has no const CARD_QUESTIONS block');
  return JSON.parse(m[0].slice('const CARD_QUESTIONS = '.length, -1));
}
export function problems(html = fs.readFileSync(INDEX, 'utf8')) {
  const data = readCardData(html);
  const { topics, art } = readCards(html);
  const out = [];
  if (Object.keys(data).join() !== topics.map((t) => t.id).join()) out.push('the topics in CARD_QUESTIONS are not the topics of the flashcards');
  for (const t of topics) {
    if (!data[t.id] || data[t.id].print !== print(t, art) || data[t.id].q.length !== t.cards.length) out.push(`${t.id}: the pictures were not drawn from the cards as they are now`);
    for (const answers of [false, true]) if (!fs.existsSync(file(t.id, answers))) out.push(`${t.id}: a picture is missing`);
  }
  return out;
}

async function build(all) {
  const html = fs.readFileSync(INDEX, 'utf8');
  const { topics, art } = readCards(html);
  const old = readCardData(html);
  const data = {};
  fs.mkdirSync(OUT, { recursive: true });
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ args: ['--disable-lcd-text', '--allow-file-access-from-files'] });
  const blank = path.join(OUT, '.blank.html'); // drawn from a file, so that the fonts next to it may be read
  fs.writeFileSync(blank, '');
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1200 } });
    await page.goto(pathToFileURL(blank).href);
    for (const t of topics) {
      if (!all && old[t.id] && old[t.id].print === print(t, art) && fs.existsSync(file(t.id, true))) { data[t.id] = old[t.id]; continue; }
      const q = await drawStrip(page, t.cards.map((c, i) => cardHtml(c.front, art, i + 1, c.source)), file(t.id, false), CARD_CSS);
      const a = await drawStrip(page, t.cards.map((c, i) => cardHtml(c.back, art, i + 1, '')), file(t.id, true), CARD_CSS);
      data[t.id] = { print: print(t, art), q: q.map((spot, i) => [...spot, ...a[i]]) };
      console.log(`${t.id}: ${t.cards.length} cards`);
    }
  } finally {
    fs.rmSync(blank, { force: true });
    await browser.close();
  }
  fs.writeFileSync(INDEX, html.replace(DATA_BLOCK, () => `const CARD_QUESTIONS = {\n${Object.entries(data).map(([id, v]) => `${JSON.stringify(id)}:${JSON.stringify(v)}`).join(',\n')}\n};`));
  console.log('CARD_QUESTIONS written. Now run node tools/build-owner.mjs.');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  if (process.argv.includes('--check')) {
    const list = problems();
    if (list.length) { console.error(list.join('\n')); process.exit(1); }
    console.log('The pictures match the cards.');
  } else await build(process.argv.includes('--all'));
}
