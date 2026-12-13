// Checks the site name (one constant, written everywhere by tools/site-config.mjs), the favicon and icon files, and the daily quote list.
// Run with:  node tests/site.test.mjs
// It runs the siteConfig.js section straight out of index.html, so it tests the code the page really runs.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { root, html, runSections, counter } from './_sections.mjs';
import { evaluateSite, syncProblems, withSite, withHead, withManifest } from '../tools/site-config.mjs';

const { test, done } = counter();
const api = runSections(['siteConfig'], ['SITE', 'siteBrand', 'siteLabel', 'siteShortLabel', 'pageTitle', 'DAILY_QUOTES', 'calendarDay', 'parseQuote', 'quoteForDay', 'msUntilNextDay']);
const manifestText = fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8');

// ---------- the name ----------
await test('every place the name is written agrees with SITE (the title, the home screen label, the link preview, the manifest)', () => {
  assert.deepEqual(syncProblems(html, manifestText), []);
});

await test('with a name set, the tab, the manifest and the home screen all use it; the descriptor says what the site is', () => {
  const site = { name: 'Study Hub', shortName: 'Hub', descriptor: 'Advanced Higher Past Papers' };
  assert.equal(api.siteBrand(site), 'Study Hub');
  assert.equal(api.siteLabel(site), 'Study Hub');
  assert.equal(api.siteShortLabel(site), 'Hub');
  assert.equal(api.pageTitle('', site), 'Study Hub · Advanced Higher Past Papers');
  assert.equal(api.pageTitle('Maths · Past Papers', site), 'Maths · Past Papers · Study Hub');
});

await test('a blank name switches the brand off: the descriptor stands in everywhere, and the old home screen label is kept', () => {
  const site = { name: '  ', shortName: '', descriptor: 'Advanced Higher Past Papers' };
  assert.equal(api.siteBrand(site), '');
  assert.equal(api.siteLabel(site), 'Advanced Higher Past Papers');
  assert.equal(api.siteShortLabel(site), 'Past Papers');
  assert.equal(api.pageTitle('', site), 'Advanced Higher Past Papers');
  assert.equal(api.pageTitle('Notes', site), 'Notes · Advanced Higher Past Papers');
});

await test('the short name falls back to the name, and the name alone is enough', () => {
  assert.equal(api.siteShortLabel({ name: 'Study Hub', shortName: '', descriptor: 'x' }), 'Study Hub');
});

await test('the tool rewrites SITE, the head and the manifest together, and a second run changes nothing', () => {
  const next = { name: 'Quote\'s & "Marks" <b>', shortName: 'Q&M', descriptor: 'Advanced Higher Past Papers' };
  let h2 = withSite(html, next);
  const derived = evaluateSite(h2);
  assert.deepEqual(derived.site, next, 'the constant survives quotes, ampersands and angle brackets');
  h2 = withHead(h2, derived);
  const m2 = withManifest(manifestText, derived);
  assert.deepEqual(syncProblems(h2, m2), []);
  assert.equal(JSON.parse(m2).name, next.name);
  assert.equal(JSON.parse(m2).short_name, 'Q&M');
  assert.ok(h2.includes('<title>Quote\'s &amp; &quot;Marks&quot; &lt;b&gt; · Advanced Higher Past Papers</title>'));
  assert.equal(withHead(h2, derived), h2);
  assert.equal(withManifest(m2, derived), m2);
  assert.ok(!/<b>/.test(h2.slice(0, h2.indexOf('<style>'))), 'a name cannot add markup to the head');
  // and the manifest keeps the rest of its text exactly as it was
  assert.equal(m2.replace(/"name": "[^\n]*",/, '').replace(/"short_name": "[^\n]*",/, ''), manifestText.replace(/"name": "[^\n]*",/, '').replace(/"short_name": "[^\n]*",/, ''));
});

await test('--blank leaves a manifest that still has the old names and an index.html with no brand text in the head', () => {
  const h2 = withHead(withSite(html, { name: '', shortName: '', descriptor: 'Advanced Higher Past Papers' }), evaluateSite(withSite(html, { name: '', shortName: '', descriptor: 'Advanced Higher Past Papers' })));
  assert.ok(h2.includes('<title>Advanced Higher Past Papers</title>'));
  assert.ok(h2.includes('<meta name="apple-mobile-web-app-title" content="Past Papers">'));
  const m2 = withManifest(manifestText, evaluateSite(withSite(html, { name: '', shortName: '', descriptor: 'Advanced Higher Past Papers' })));
  assert.equal(JSON.parse(m2).name, 'Advanced Higher Past Papers');
  assert.equal(JSON.parse(m2).short_name, 'Past Papers');
});

await test('nothing in the page, the service worker or the manifest hard-codes the folder the site is served from', () => {
  for (const file of ['index.html', 'sw.js', 'manifest.webmanifest']) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(!/github\.io\/[A-Za-z0-9_-]|\/ah-past-papers/.test(text), `${file} names the site's folder`);
  }
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  for (const icon of manifest.icons) assert.ok(!icon.src.startsWith('/'), `${icon.src} must be relative`);
  assert.match(html, /<link rel="icon" href="icons\/favicon\.ico"/);
  assert.match(html, /register\('sw\.js', \{ scope: '\.\/' \}\)/);
});

// ---------- the icons ----------
function pngSize(file) {
  const b = fs.readFileSync(path.join(root, file));
  assert.equal(b.subarray(1, 4).toString('latin1'), 'PNG', `${file} is not a PNG`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
await test('the icon source and every size made from it exist with the sizes the page and manifest claim', () => {
  assert.deepEqual(pngSize('icons/icon-source.png'), [1024, 1024]);
  assert.deepEqual(pngSize('icons/icon-512.png'), [512, 512]);
  assert.deepEqual(pngSize('icons/icon-192.png'), [192, 192]);
  assert.deepEqual(pngSize('icons/icon-maskable-512.png'), [512, 512]);
  assert.deepEqual(pngSize('icons/apple-touch-icon.png'), [180, 180]);
  assert.deepEqual(pngSize('icons/favicon-32.png'), [32, 32]);
  assert.deepEqual(pngSize('icons/favicon-16.png'), [16, 16]);
  const ico = fs.readFileSync(path.join(root, 'icons/favicon.ico'));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.ok(ico.readUInt16LE(4) >= 1, 'the .ico holds at least one image');
  for (const f of ['icons/favicon.ico', 'icons/favicon-32.png', 'icons/favicon-16.png']) assert.ok(html.includes(f), `the page links ${f}`);
});

await test('the service worker keeps the favicon and header icon for offline use', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  for (const f of ['icons/favicon-32.png', 'icons/icon-192.png']) assert.ok(sw.includes(`'${f}'`), `${f} is in SHELL_FILES`);
});

// ---------- the daily quote ----------
await test('calendarDay: the same number all through one local date, the next number at midnight, no jumps over month ends or daylight saving', () => {
  const morning = new Date(2026, 11, 12, 0, 0, 1);
  const night = new Date(2026, 11, 12, 23, 59, 59);
  assert.equal(api.calendarDay(morning), api.calendarDay(night));
  assert.equal(api.calendarDay(new Date(2026, 11, 13, 0, 0, 0)), api.calendarDay(night) + 1);
  assert.equal(api.calendarDay(new Date(2027, 0, 1)), api.calendarDay(new Date(2026, 11, 31)) + 1);
  assert.equal(api.calendarDay(new Date(2028, 2, 1)), api.calendarDay(new Date(2028, 1, 29)) + 1, 'leap day');
  for (let d = 0; d < 400; d++) {
    const a = new Date(2026, 0, 1 + d);
    const b = new Date(2026, 0, 2 + d);
    assert.equal(api.calendarDay(b) - api.calendarDay(a), 1, `${a.toDateString()} to ${b.toDateString()}`);
  }
});

await test('quoteForDay: one entry per day, walked in order, starting again at the top when the list ends', () => {
  const list = ['a', 'b', 'c'];
  const day = (n) => new Date(2026, 5, 1 + n);
  const seq = [0, 1, 2, 3, 4, 5, 6].map((n) => api.quoteForDay(list, day(n)).plain);
  const first = list.indexOf(seq[0]);
  assert.deepEqual(seq, [0, 1, 2, 3, 4, 5, 6].map((n) => list[(first + n) % 3]));
  assert.equal(api.quoteForDay(list, new Date(2026, 5, 1, 0, 0, 1)).plain, api.quoteForDay(list, new Date(2026, 5, 1, 23, 59, 59)).plain);
});

await test('quoteForDay: a bad entry, an empty list or a list that is not a list cannot break the page', () => {
  assert.equal(api.quoteForDay([], new Date()), null);
  assert.equal(api.quoteForDay(null, new Date()), null);
  assert.equal(api.quoteForDay(['', '   ', null, 42, {}, { text: 7 }], new Date()), null);
  assert.equal(api.quoteForDay(['', 'only one'], new Date(2030, 1, 1)).plain, 'only one');
});

await test('parseQuote: *stars* mark the underlined words, a plain entry has none, and an author is carried along', () => {
  const q = api.parseQuote({ text: 'The *only way* to learn is to *do it*.', by: ' Someone ' });
  assert.deepEqual(JSON.parse(JSON.stringify(q.parts)), [
    { text: 'The ', mark: false }, { text: 'only way', mark: true }, { text: ' to learn is to ', mark: false }, { text: 'do it', mark: true }, { text: '.', mark: false }]);
  assert.equal(q.plain, 'The only way to learn is to do it.');
  assert.equal(q.by, 'Someone');
  const plain = api.parseQuote('No marks here.');
  assert.equal(plain.parts.length, 1);
  assert.equal(plain.parts[0].mark, false);
  assert.equal(plain.by, '');
  assert.equal(api.parseQuote('*Starts with marks* then not').parts[0].mark, true);
  assert.equal(api.parseQuote('lone * star').plain, 'lone * star');
});

await test('msUntilNextDay: lands just after the next local midnight', () => {
  const noon = new Date(2026, 5, 10, 12, 0, 0);
  const ms = api.msUntilNextDay(noon);
  const landing = new Date(noon.getTime() + ms);
  assert.equal(landing.getDate(), 11);
  assert.equal(landing.getHours(), 0);
  assert.ok(ms >= 12 * 3600 * 1000 && ms < 12 * 3600 * 1000 + 2000);
  assert.ok(api.msUntilNextDay(new Date(2026, 5, 10, 23, 59, 59, 999)) >= 1000);
});

// The nine lines the owner chose, with their spelling and punctuation corrected: full stops added, "then" is "than" in the sixth, curly apostrophes like the rest of the site.
const OWNER_QUOTES = [
  'Lower your ego. Don\u2019t ever be blind to your competition.',
  'The worst thing in this world is wasted potential.',
  'You can be the best.',
  'It\u2019s never too late to start.',
  'Don\u2019t wish for it, work for it.',
  'It\u2019s better to shoot and miss than to let time run out and wonder what if.',
  'Did you wake up today with a desire to be average?',
  'A calm sea never made a skilled sailor.',
  'A mistake that makes you humble is better than an achievement that makes you arrogant.',
];

await test('the shipped quote list starts with the nine lines the owner chose, spelled and punctuated properly', () => {
  const parsed = api.DAILY_QUOTES.map((e) => api.parseQuote(e));
  assert.deepEqual(Array.from(parsed.slice(0, OWNER_QUOTES.length), (q) => q && q.plain), OWNER_QUOTES); // Array.from: the list was made inside the page's sandbox
  assert.ok(parsed.slice(0, OWNER_QUOTES.length).every((q) => q.parts.some((p) => p.mark)), 'each of them has words with the coloured underline');
});

await test('the shipped quote list: enough entries for a month, none empty, none too long for the big heading, no repeats, no old study tips, nobody is credited', () => {
  const list = api.DAILY_QUOTES;
  assert.ok(list.length >= 28, `${list.length} quotes will repeat within a month`);
  const parsed = list.map((e) => api.parseQuote(e));
  parsed.forEach((q, i) => assert.ok(q, `entry ${i} is usable`));
  parsed.forEach((q, i) => assert.ok(q.plain.length <= 90, `entry ${i} is ${q.plain.length} characters: ${q.plain}`));
  assert.equal(new Set(parsed.map((q) => q.plain.toLowerCase())).size, parsed.length, 'no two entries are the same');
  assert.equal(parsed.filter((q) => q.by).length, 0, 'none is signed: a wrong name under a line is worse than none (add one only when sure, and edit this number)');
  for (const [i, q] of parsed.entries()) {
    assert.match(q.plain, /^[A-Z]/, `entry ${i} starts with a capital letter: ${q.plain}`);
    assert.match(q.plain, /[.?!]$/, `entry ${i} ends with a full stop, question mark or exclamation mark: ${q.plain}`);
    assert.ok(!/ {2}|\s[,.?!]|[,;:][^ ]/.test(q.plain), `entry ${i} has odd spacing: ${q.plain}`);
    assert.ok(!/['"]/.test(q.plain), `entry ${i} uses a straight quote mark where a curly apostrophe belongs: ${q.plain}`);
    assert.ok(!/\b(\w+) \1\b/i.test(q.plain), `entry ${i} repeats a word: ${q.plain}`);
  }
  assert.ok(!parsed.some((q) => q.plain.startsWith('Hard work beats talent')), 'the old study tips are gone');
  const seen = new Set();
  for (let d = 0; d < list.length; d++) seen.add(api.quoteForDay(list, new Date(2026, 6, 1 + d)).plain);
  assert.equal(seen.size, list.length, 'a full run of days shows every quote once');
});

done();
