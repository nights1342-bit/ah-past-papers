// Shared by the tests that run code straight out of index.html: returns a named `// ---- site/src/<name>.js` section as text, or runs
// several of them together in one sandbox and hands back the names asked for.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

export const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const lines = html.split('\n');

export function section(name) {
  const start = lines.findIndex((l) => l.startsWith(`// ---- site/src/${name}.js`));
  assert.ok(start >= 0, `section ${name} not found in index.html`);
  let end = lines.findIndex((l, i) => i > start && l.startsWith('// ---- site/src/'));
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join('\n');
}

// runSections(['siteConfig'], ['SITE', 'quoteForDay'], { extra globals }) -> { SITE, quoteForDay }
export function runSections(names, exportNames, globals = {}) {
  const ctx = vm.createContext({ console, TextDecoder, TextEncoder, URLSearchParams, Promise, Date, JSON, Math, ...globals });
  vm.runInContext(`${names.map(section).join('\n')}\nglobalThis.api = { ${exportNames.join(', ')} };`, ctx);
  return ctx.api;
}

export function counter() {
  let passed = 0;
  const test = async (name, fn) => { await fn(); passed++; console.log('ok  ', name); };
  return { test, done: () => console.log(`\n${passed} checks passed`) };
}
