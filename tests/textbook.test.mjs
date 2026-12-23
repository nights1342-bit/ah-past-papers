// The owner's textbook pages: which file and which pages of it a chapter opens. Run with:  node tests/textbook.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { html, root, runSections, counter } from './_sections.mjs';

const { chapterSource, sourcePages, bookFile, bookStart, bookStartText, chapterNumber } = runSections(['textbookPages'],
  ['chapterSource', 'sourcePages', 'bookFile', 'bookStart', 'bookStartText', 'chapterNumber']);
const { test, done } = counter();
const chapters = Function(`return ${/^const ZETA_CHAPTERS = (\[[\s\S]*?^\]);/m.exec(html)[1]}`)();
const note = (unit, extra = {}) => ({ id: unit, kind: 'file', subject: 'maths', category: 'Zeta Maths', unit, body: '', updatedAt: 1, file: { type: 'application/pdf', path: `u/${unit}` }, ...extra });
const pick = (s) => s && [s.note.unit, s.from, s.to];

await test('the 26 chapters follow on from each other', () => {
  assert.equal(chapters.length, 26);
  chapters.forEach((c, i) => assert.ok(c.end >= c.start && (!i || c.start === chapters[i - 1].end + 1), c.title));
});

await test('a chapter opens its own file, else its part of the whole book, else nothing', () => {
  assert.equal(chapterSource([], chapters, 2), null);
  const book = note('Whole book');
  assert.deepEqual(pick(chapterSource([book], chapters, 2)), ['Whole book', 23, 32]);
  assert.deepEqual(pick(chapterSource([book, note('Chapter 2')], chapters, 2)), ['Chapter 2', 1, null]);
  assert.deepEqual(pick(chapterSource([book, note('Chapter 22')], chapters, 2)), ['Whole book', 23, 32]);
  assert.deepEqual(pick(chapterSource([book], chapters, 2, true)), ['Whole book', 313, null], 'the answers follow the last chapter');
  assert.deepEqual(pick(chapterSource([book, note('Chapter 2 answers')], chapters, 2, true)), ['Chapter 2 answers', 1, null]);
  assert.equal(chapterSource([note('Chapter 2')], chapters, 2, true), null, 'pages are not answers');
});

await test('the page chapter 1 starts on moves every chapter and the answers', () => {
  const book = note('Whole book', { body: bookStartText(4) });
  assert.equal(bookStart(book, chapters), 4);
  assert.deepEqual(pick(chapterSource([book], chapters, 1)), ['Whole book', 4, 16]);
  assert.deepEqual(pick(chapterSource([book], chapters, 1, true)), ['Whole book', 307, null]);
  for (const body of ['', 'my own caption', bookStartText(0)]) assert.equal(bookStart(note('Whole book', { body }), chapters), 10);
});

await test('pages that the file does not have are left out', () => {
  assert.deepEqual(Array.from(sourcePages({ from: 1, to: null }, 3)), [1, 2, 3]);
  assert.deepEqual(Array.from(sourcePages({ from: 23, to: 32 }, 25)), [23, 24, 25]);
  assert.deepEqual(Array.from(sourcePages({ from: 23, to: 32 }, 5)), []);
  assert.deepEqual(Array.from(sourcePages({ from: -1, to: 2 }, 5)), [1, 2]);
});

await test('only a PDF filed under Zeta Maths counts, and the newest of two', () => {
  assert.equal(bookFile([note('Chapter 1', { category: 'Homework' }), note('Chapter 1', { file: null }), note('Chapter 1', { subject: 'physics' })], 'Chapter 1'), null);
  assert.equal(bookFile([note('Chapter 1', { id: 'a' }), note('Chapter 1', { id: 'b', updatedAt: 2 })], 'Chapter 1').id, 'b');
  assert.deepEqual(['zeta-1', 'zeta-26', 'zeta-0', 'zeta-27', 'zeta-1x', null].map(chapterNumber), [1, 26, 0, 0, 0, 0]);
});

await test('no file in the repository is named after the book: its pages belong in the owner\'s account, never here', () => {
  const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n');
  assert.deepEqual(files.filter((f) => /zeta|textbook/i.test(f) && !/^tests\//.test(f)), []);
});

done();
