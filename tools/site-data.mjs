// Reads and writes the DATA object in index.html (topics, papers, course reports, grade boundaries, accounts).
//
//   node tools/site-data.mjs            write DATA again in its standard layout (use it after resolving a merge conflict)
//   node tools/site-data.mjs --check    exit with an error if DATA is not in that layout (tests/data.test.mjs runs the same check)
//
// The layout is one line for each paper and one for every other part, so that two pull requests which change different papers do not
// conflict, and a diff shows which paper changed. It is still plain JSON between "const DATA = " and ";".
// After changing index.html, run node tools/build-owner.mjs: owner.html is made from it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const INDEX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'index.html');
// Either the whole object on one line, or an object that is closed by a line holding only "};".
const DATA_BLOCK = /^const DATA = (\{.+\}|\{\n[\s\S]*?\n\});$/m;

export function readSiteData(html) {
  const m = DATA_BLOCK.exec(html);
  if (!m) throw new Error('index.html has no const DATA block');
  return JSON.parse(m[1]);
}

export function formatSiteData(data) {
  const parts = Object.entries(data).map(([key, value]) => {
    const text = key === 'papers' ? `[\n${value.map((p) => JSON.stringify(p)).join(',\n')}\n]` : JSON.stringify(value);
    return `${JSON.stringify(key)}:${text}`;
  });
  return `const DATA = {\n${parts.join(',\n')}\n};`;
}

export function withSiteData(html, data) {
  if (!DATA_BLOCK.test(html)) throw new Error('index.html has no const DATA block');
  return html.replace(DATA_BLOCK, () => formatSiteData(data));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const html = fs.readFileSync(INDEX, 'utf8');
  const next = withSiteData(html, readSiteData(html));
  if (process.argv.includes('--check')) {
    if (next !== html) { console.error('DATA in index.html is not in the standard layout: run node tools/site-data.mjs'); process.exit(1); }
    console.log('DATA is in the standard layout.');
  } else {
    fs.writeFileSync(INDEX, next);
    console.log(next === html ? 'Nothing to change.' : 'DATA rewritten. Now run node tools/build-owner.mjs.');
  }
}
