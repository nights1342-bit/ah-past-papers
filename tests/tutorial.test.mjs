// The tutorial video: its files, its list of parts and when its window opens. Run with: node tests/tutorial.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { root, runSections, counter } from './_sections.mjs';

const { TUTORIAL_VIDEO, TUTORIAL_POSTER, TUTORIAL_PARTS, TUTORIAL_SEEN_KEY, tutorialTime, tutorialPartAt, showTutorialOnce } = runSections(['tutorial'], ['TUTORIAL_VIDEO', 'TUTORIAL_POSTER', 'TUTORIAL_PARTS', 'TUTORIAL_SEEN_KEY', 'tutorialTime', 'tutorialPartAt', 'showTutorialOnce']);
const { test, done } = counter();
const video = fs.readFileSync(path.join(root, TUTORIAL_VIDEO));

// Seconds, from the "mvhd" box near the start of an MP4.
function videoSeconds(bytes) {
  const at = bytes.indexOf('mvhd');
  assert.ok(at > 0, 'the video has a header');
  assert.equal(bytes[at + 4], 0, 'a version 0 header');
  return bytes.readUInt32BE(at + 20) / bytes.readUInt32BE(at + 16);
}

await test('the video and its first picture are there, start without being fully downloaded, and are small enough for a phone', () => {
  assert.ok(fs.existsSync(path.join(root, TUTORIAL_POSTER)));
  assert.ok(video.length < 12e6, `${(video.length / 1e6).toFixed(1)} MB`);
  assert.ok(video.indexOf('moov') < video.indexOf('mdat'), 'the index is before the pictures');
});

await test('the parts start at 0, are in order, end before the video does, and each has a name and a sentence', () => {
  const starts = Array.from(TUTORIAL_PARTS, (p) => p[0]);
  assert.equal(starts[0], 0);
  assert.deepEqual(starts, [...new Set(starts)].sort((a, b) => a - b));
  assert.ok(starts[starts.length - 1] < videoSeconds(video) - 2);
  for (const [, name, text] of TUTORIAL_PARTS) { assert.ok(name.length > 2); assert.match(text, /\.$/); }
});

await test('students see the video, so its list says nothing about what only the owner has', () => {
  for (const [, name, text] of TUTORIAL_PARTS) assert.doesNotMatch(`${name} ${text}`, /\b(owner|flashcards?|marker|claude)\b/i);
});

await test('times read as minutes and seconds, and a time belongs to the part that has started', () => {
  assert.equal(tutorialTime(0), '0:00');
  assert.equal(tutorialTime(65.9), '1:05');
  const parts = [[0, 'a'], [5, 'b'], [9.5, 'c']];
  assert.deepEqual([0, 4.9, 5, 9.4, 9.5, 100].map((t) => tutorialPartAt(parts, t)), [0, 0, 1, 1, 2, 2]);
});

await test('once closed, no window is made and what comes next goes ahead', () => {
  let next = 0;
  assert.equal(showTutorialOnce({ storage: { getItem: (k) => (k === TUTORIAL_SEEN_KEY ? '1' : null) }, then: () => { next++; } }), null);
  assert.equal(next, 1);
});
done();
