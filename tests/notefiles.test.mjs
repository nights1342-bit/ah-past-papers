// Checks the Markdown reader and the import helpers without a browser: what a note's text turns into, that nothing in it can become HTML or
// a script, what the formatting buttons do, and which files can be imported and how. Run with:  node tests/notefiles.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['notes', 'noteFiles'], ['NOTE_LIMITS', 'parseInline', 'parseMarkdown', 'applyMarkdownEdit', 'IMPORT_LIMITS', 'IMPORT_ACCEPT', 'IMPORT_REASONS', 'fileExtension', 'importKind', 'titleFromFileName', 'decodeTextBytes', 'noteFromText', 'splitLongText', 'notesFromText', 'looksLikePdf', 'planImage', 'IMAGE_ATTEMPTS', 'tooBigText', 'OWNER_FILE_LIMITS']);
const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const same = (a, b, m) => assert.deepEqual(plain(a), plain(b), m);
const enc = (s) => new TextEncoder().encode(s);
const text = (s) => ({ t: 'text', s });

await test('inline: bold, italic, code and links become nodes; everything else stays text exactly as typed', () => {
  same(api.parseInline('plain'), [text('plain')]);
  same(api.parseInline('a **bold** b'), [text('a '), { t: 'b', kids: [text('bold')] }, text(' b')]);
  same(api.parseInline('an *italic* word'), [text('an '), { t: 'i', kids: [text('italic')] }, text(' word')]);
  same(api.parseInline('`x^2 + 1`'), [{ t: 'code', s: 'x^2 + 1' }]);
  same(api.parseInline('see [the spec](https://example.org/a?b=c)'), [text('see '), { t: 'a', href: 'https://example.org/a?b=c', kids: [text('the spec')] }]);
  same(api.parseInline('**bold and *italic***'), [{ t: 'b', kids: [text('bold and '), { t: 'i', kids: [text('italic')] }] }]);
});

await test('inline: things that only look like marks are left alone (a times b, snake_case, one star, stray brackets, an escaped star)', () => {
  same(api.parseInline('2 * 3 * 4'), [text('2 * 3 * 4')]);
  same(api.parseInline('snake_case_name and more_here'), [text('snake_case_name and more_here')]);
  same(api.parseInline('a * b'), [text('a * b')]);
  same(api.parseInline('[not a link] (nor this)'), [text('[not a link] (nor this)')]);
  same(api.parseInline('\\*not italic\\*'), [text('*not italic*')]);
  same(api.parseInline('unclosed **bold'), [text('unclosed **bold')]);
  same(api.parseInline('``'), [text('``')]);
  same(api.parseInline('_under_ and __double__'), [{ t: 'i', kids: [text('under')] }, text(' and '), { t: 'b', kids: [text('double')] }]);
});

await test('inline: only web addresses become links; script, data and file addresses stay as the text they were; nothing becomes HTML', () => {
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'HTTP-ish://x', 'vbscript:x']) {
    const out = api.parseInline(`[click](${bad})`);
    assert.equal(out.every((n) => n.t === 'text'), true, bad);
    assert.equal(out.map((n) => n.s).join(''), `[click](${bad})`);
  }
  const html = '<img src=x onerror=alert(1)> <script>alert(1)</script>';
  same(api.parseInline(html), [text(html)], 'tags are just characters');
  const out = api.parseInline(`[x](https://a.example/${'b'.repeat(600)})`);
  assert.equal(out.every((n) => n.t === 'text'), true, 'a very long address is left as text');
  let deep = 'x';
  for (let i = 0; i < 30; i++) deep = `**${deep}**`;
  assert.doesNotThrow(() => api.parseInline(deep));
  assert.doesNotThrow(() => api.parseInline('*'.repeat(5000)));
  assert.doesNotThrow(() => api.parseInline('['.repeat(5000)));
});

await test('blocks: headings, paragraphs with their line breaks, lists, quotes, rules and fenced code', () => {
  const md = '# Title\nsome *text*\nnext line\n\n- one\n- two\n\n1. first\n2) second\n\n> quoted\n\n---\n\n```\ncode **not bold**\n\nstill code\n```\n### Small';
  const b = api.parseMarkdown(md);
  same(b.map((x) => x.t), ['h', 'p', 'ul', 'ol', 'quote', 'hr', 'code', 'h']);
  assert.equal(b[0].level, 1);
  same(b[1].kids, [text('some '), { t: 'i', kids: [text('text')] }, { t: 'br' }, text('next line')]);
  same(b[2].items, [[text('one')], [text('two')]]);
  same(b[3].items, [[text('first')], [text('second')]]);
  same(b[4].kids, [text('quoted')]);
  assert.equal(b[6].s, 'code **not bold**\n\nstill code');
  assert.equal(b[7].level, 3);
  same(api.parseMarkdown(''), []);
  same(api.parseMarkdown('\n\n  \n'), []);
  same(api.parseMarkdown('####### seven'), [{ t: 'p', kids: [text('####### seven')] }], 'only three levels of heading');
  same(api.parseMarkdown('a\r\nb'), [{ t: 'p', kids: [text('a'), { t: 'br' }, text('b')] }], 'Windows line ends');
  same(api.parseMarkdown('```\nnever closed'), [{ t: 'code', s: 'never closed' }]);
  same(api.parseMarkdown('x  \n- a\ny'), [{ t: 'p', kids: [text('x')] }, { t: 'ul', items: [[text('a')]] }, { t: 'p', kids: [text('y')] }], 'a list ends a paragraph');
  assert.ok(api.parseMarkdown('x\n\n'.repeat(10000)).length <= 3000, 'a huge note cannot make an endless page');
});

await test('formatting buttons: wrap a selection, or write the example word selected; lines get their mark, or lose it when they all have it', () => {
  const e = api.applyMarkdownEdit;
  same(e('say hello now', 4, 9, 'bold'), { value: 'say **hello** now', start: 6, end: 11 });
  same(e('say  now', 4, 4, 'bold'), { value: 'say **bold text** now', start: 6, end: 15 });
  same(e('say **hello** now', 4, 13, 'bold'), { value: 'say hello now', start: 4, end: 9 }, 'pressing it again takes it off');
  same(e('x', 0, 1, 'italic'), { value: '*x*', start: 1, end: 2 });
  same(e('x', 0, 1, 'code'), { value: '`x`', start: 1, end: 2 });
  same(e('one\ntwo\nthree', 0, 0, 'bullet'), { value: '- one\ntwo\nthree', start: 0, end: 5 }, 'no selection: the line the cursor is on');
  same(e('one\ntwo\nthree', 0, 9, 'bullet').value, '- one\n- two\n- three', 'a selection that ends inside line three marks that line too');
  same(e('one\ntwo\nthree', 2, 12, 'number').value, '1. one\n2. two\n3. three');
  same(e('- one\n- two', 0, 11, 'bullet').value, 'one\ntwo', 'all lines have it: it comes off');
  same(e('- one\ntwo', 0, 9, 'bullet').value, '- one\n- two', 'some lines have it: all get it');
  same(e('1. a\n2. b', 0, 9, 'bullet').value, '- a\n- b', 'a different list mark is replaced');
  same(e('a heading', 3, 3, 'h2').value, '## a heading');
  same(e('## a heading', 3, 3, 'h2').value, 'a heading');
  same(e('quote me', 0, 0, 'quote').value, '> quote me');
  same(e('abc', 1, 2, 'unknown'), { value: 'abc', start: 1, end: 2 });
  same(e('abc', 99, 5, 'bold').value, 'abc**bold text**', 'a selection outside the text is pulled back inside');
});

await test('import: what kind of file it is from its name or its type, and why the others are refused', () => {
  const k = (n, t = '') => plain(api.importKind(n, t));
  same(k('notes.txt'), { kind: 'text' });
  same(k('README.MD'), { kind: 'text' });
  same(k('x.markdown'), { kind: 'text' });
  same(k('noext', 'text/plain'), { kind: 'text' });
  same(k('photo.JPG'), { kind: 'image' });
  same(k('scan.jpeg'), { kind: 'image' });
  same(k('a.webp'), { kind: 'image' });
  same(k('blob', 'image/png'), { kind: 'image' });
  same(k('paper.pdf'), { kind: 'pdf' });
  same(k('blob', 'application/pdf'), { kind: 'pdf' });
  same(k('IMG_0001.HEIC'), { kind: null, reason: 'heic' });
  same(k('essay.docx'), { kind: null, reason: 'document' });
  same(k('slides.pptx'), { kind: null, reason: 'document' });
  same(k('virus.exe'), { kind: null, reason: 'unknown' });
  same(k('archive.zip', 'application/zip'), { kind: null, reason: 'unknown' });
  same(k(''), { kind: null, reason: 'unknown' });
  for (const r of ['heic', 'document', 'unknown', 'empty', 'binary', 'too_long', 'too_big', 'not_pdf', 'not_image', 'no_files', 'total', 'count', 'storage_full', 'limit', 'type']) assert.ok(api.IMPORT_REASONS[r].length > 20, r);
  assert.equal(api.fileExtension('a.b.PDF'), 'pdf');
  assert.equal(api.fileExtension('.hidden'), 'hidden');
  assert.equal(api.fileExtension('none'), '');
  assert.match(api.IMPORT_ACCEPT, /\.pdf/);
});

await test('import: a file name becomes a title; a Markdown heading is used when there is one; a note too long to hold is refused, not cut', () => {
  assert.equal(api.titleFromFileName('C:\\Users\\me\\Chain_rule  notes.md'), 'Chain rule notes');
  assert.equal(api.titleFromFileName('weird.name.with.dots.txt'), 'weird.name.with.dots');
  assert.equal(api.titleFromFileName('x'.repeat(300) + '.txt').length, api.NOTE_LIMITS.title);
  assert.equal(api.titleFromFileName(''), '');
  same(api.noteFromText('week3.md', '# Integration by parts\n\n∫u dv = uv − ∫v du'), { ok: true, title: 'Integration by parts', body: '# Integration by parts\n\n∫u dv = uv − ∫v du' });
  same(api.noteFromText('week3.txt', 'no heading here'), { ok: true, title: 'week3', body: 'no heading here' });
  same(api.noteFromText('big.txt', 'x'.repeat(api.NOTE_LIMITS.body + 1)), { ok: false, reason: 'too_long' });
  assert.equal(api.noteFromText('ok.txt', 'x'.repeat(api.NOTE_LIMITS.body)).ok, true);
});

await test('import: bytes become text in UTF-8, UTF-16 or the old Windows encoding; binary files and empty files are refused', () => {
  const d = api.decodeTextBytes;
  same(d(enc('θ = π/2 ∫')), { ok: true, text: 'θ = π/2 ∫', lossy: false });
  same(d(new Uint8Array([0xef, 0xbb, 0xbf, ...enc('with mark')])), { ok: true, text: 'with mark', lossy: false });
  same(d(enc('a\r\nb\rc')), { ok: true, text: 'a\nb\nc', lossy: false }, 'every kind of line end becomes one');
  const utf16le = new Uint8Array([0xff, 0xfe, ...[...'hi θ'].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]);
  same(d(utf16le), { ok: true, text: 'hi θ', lossy: false });
  const utf16be = new Uint8Array([0xfe, 0xff, ...[...'hi θ'].flatMap((c) => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 255])]);
  same(d(utf16be), { ok: true, text: 'hi θ', lossy: false });
  same(d(new Uint8Array([0x63, 0x61, 0x66, 0xe9])), { ok: true, text: 'café', lossy: true }, 'Windows-1252 é');
  same(d(new Uint8Array(0)), { ok: false, reason: 'empty' });
  same(d(enc('   \n  ')), { ok: false, reason: 'empty' });
  same(d(new Uint8Array(Array.from({ length: 500 }, (_, i) => (i % 7 === 0 ? 1 : i % 256)))), { ok: false, reason: 'binary' });
  assert.equal(d(new Uint8Array([0x61, 0, 0x62])).text, 'ab', 'NUL characters are dropped');
});

await test('import: a PDF must start like one; a picture is kept as it is when it is small enough and shrunk in steps when it is not', () => {
  assert.equal(api.looksLikePdf(enc('%PDF-1.7\n...')), true);
  assert.equal(api.looksLikePdf(enc('\ufeff  %PDF-1.4')), true, 'a few stray bytes before it are allowed');
  assert.equal(api.looksLikePdf(enc('<html>')), false);
  assert.equal(api.looksLikePdf(new Uint8Array(0)), false);
  same(api.planImage({ width: 1000, height: 800, bytes: 200000, type: 'image/png' }), { action: 'keep' });
  same(api.planImage({ width: 2600, height: 100, bytes: 100, type: 'image/jpeg' }), { action: 'keep' });
  assert.equal(api.planImage({ width: 0, height: 5, bytes: 1, type: 'image/png' }).action, 'refuse');
  assert.equal(api.planImage({ width: 5, height: 5, bytes: NaN, type: 'image/png' }).action, 'refuse');
  const big = api.planImage({ width: 4000, height: 3000, bytes: 9_000_000, type: 'image/jpeg' });
  assert.equal(big.action, 'resize');
  same(big.attempts[0], { width: 2200, height: 1650, quality: 0.86, type: 'image/jpeg' });
  assert.equal(big.attempts.length, api.IMAGE_ATTEMPTS.length);
  assert.ok(big.attempts.every((a, i, all) => i === 0 || a.width <= all[i - 1].width), 'each try is no bigger than the one before');
  const smallButHeavy = api.planImage({ width: 800, height: 600, bytes: api.NOTE_LIMITS.fileBytes + 1, type: 'image/png' });
  assert.equal(smallButHeavy.action, 'resize');
  assert.equal(smallButHeavy.attempts[0].width, 800, 'a small picture is never made bigger');
  assert.equal(api.planImage({ width: 800, height: 600, bytes: 100, type: 'image/bmp' }).action, 'resize', 'a type the page does not keep is converted');
});

await test('large text: a text is cut at a blank line when it can, then at a line end, then anywhere, and nothing but the blank space at a cut is lost', () => {
  same(api.splitLongText('short', 100), ['short']);
  same(api.splitLongText('', 100), []);
  same(api.splitLongText('  \n\n ', 100), []);
  const paras = Array.from({ length: 40 }, (_, i) => `Paragraph ${i + 1}: ${'word '.repeat(20).trim()}`);
  const parts = api.splitLongText(paras.join('\n\n'), 500);
  assert.ok(parts.length > 4);
  for (const p of parts) assert.ok(p.length <= 500 && p.length > 0, `a piece of ${p.length}`);
  same(parts.join('\n\n'), paras.join('\n\n'), 'cut only at blank lines, and put back with a blank line they are the original');
  const lines = Array.from({ length: 200 }, (_, i) => `line ${i + 1}`);
  const byLine = api.splitLongText(lines.join('\n'), 300);
  for (const p of byLine) assert.ok(p.length <= 300);
  same(byLine.join('\n'), lines.join('\n'), 'with no blank lines it cuts at line ends');
  const solid = 'x'.repeat(2345);
  const hard = api.splitLongText(solid, 1000);
  same(hard.map((p) => p.length), [1000, 1000, 345]);
  same(hard.join(''), solid);
  const emoji = '😀'.repeat(1001); // every one is two code units: a cut at 1000 would land inside a pair
  const safe = api.splitLongText(emoji, 1001);
  assert.ok(safe.every((p) => !/[\ud800-\udbff]$/.test(p) && !/^[\udc00-\udfff]/.test(p)), 'no piece starts or ends in the middle of an emoji');
  same(safe.join(''), emoji);
});

await test('large text: a text longer than one note becomes several notes called "Title (part 1 of 3)", each within the limit, in order, nothing lost', () => {
  const small = api.notesFromText('week3.md', '# Integration by parts\n\nuv - ∫v du');
  same(small, { ok: true, parts: [{ title: 'Integration by parts', body: '# Integration by parts\n\nuv - ∫v du' }] });
  same(api.notesFromText('plain_notes.txt', 'words'), { ok: true, parts: [{ title: 'plain notes', body: 'words' }] });
  const paras = Array.from({ length: 6000 }, (_, i) => `Item ${i + 1}: ${'lorem ipsum '.repeat(8).trim()}`);
  const big = `# Whole course\n\n${paras.join('\n\n')}`;
  assert.ok(big.length > api.NOTE_LIMITS.body * 3, `the test text is ${big.length} characters`);
  const made = api.notesFromText('course.md', big);
  assert.equal(made.ok, true);
  const n = made.parts.length;
  assert.ok(n >= Math.ceil(big.length / api.IMPORT_LIMITS.partChars) && n <= Math.ceil(big.length / (api.IMPORT_LIMITS.partChars * 0.9)) + 1, `${n} parts for ${big.length} characters`);
  made.parts.forEach((part, i) => {
    assert.equal(part.title, `Whole course (part ${i + 1} of ${n})`);
    assert.ok(part.body.length <= api.IMPORT_LIMITS.partChars && part.body.length <= api.NOTE_LIMITS.body);
  });
  same(made.parts.map((p) => p.body).join('\n\n'), big, 'the parts, in order, are the whole text');
  const longName = 'a'.repeat(300);
  const long = api.notesFromText(`${longName}.txt`, 'y\n\n'.repeat(api.NOTE_LIMITS.body));
  assert.ok(long.parts.length > 1 && long.parts.every((p) => p.title.length <= api.NOTE_LIMITS.title && /\(part \d+ of \d+\)$/.test(p.title)), 'a long file name still leaves room for the part number');
  assert.ok(api.IMPORT_LIMITS.partChars < api.NOTE_LIMITS.body && api.IMPORT_LIMITS.textFileBytes >= 5 * 1024 * 1024);
});

await test('large files: a PDF or picture up to 25 MB is allowed, a whiteboard up to 3 MB, and a student has 100 MB in all', () => {
  assert.equal(api.NOTE_LIMITS.fileBytes, 25 * 1024 * 1024);
  assert.equal(api.NOTE_LIMITS.totalFileBytes, 100 * 1024 * 1024);
  assert.equal(api.NOTE_LIMITS.boardBytes, 3 * 1024 * 1024);
  assert.equal(api.NOTE_LIMITS.body, 100000, 'the table refuses a note over 100000 characters, so the page must not allow more');
  assert.match(api.IMPORT_REASONS.too_big, /25 MB/);
  assert.equal(api.tooBigText(100 * 1024 * 1024), 'The file is too big. A file can be up to 100 MB.', 'what the owner is told');
  assert.equal(api.OWNER_FILE_LIMITS.fileBytes, 100 * 1024 * 1024);
  assert.equal(api.OWNER_FILE_LIMITS.totalFileBytes, 600 * 1024 * 1024);
  assert.match(api.IMPORT_REASONS.too_long, /5 MB/);
});

done();
