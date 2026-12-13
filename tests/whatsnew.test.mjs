// The What's new list: its shape, its dates, and that it only talks about what a student sees. Run with: node tests/whatsnew.test.mjs
import assert from 'node:assert/strict';
import { runSections, counter } from './_sections.mjs';

const { WHATS_NEW, releaseDateText, releaseToAnnounce } = runSections(['whatsNew'], ['WHATS_NEW', 'releaseDateText', 'releaseToAnnounce']);
const { test, done } = counter();

const minor = (r) => Number(/^1\.(\d+)$/.exec(r.version)[1]);

await test('releases are numbered 1.0, 1.1, 1.2 and so on, newest first, with none missing', () => {
  assert.ok(WHATS_NEW.length >= 1);
  WHATS_NEW.forEach((r) => assert.match(r.version, /^1\.\d+$/, `version ${r.version}`));
  const minors = Array.from(WHATS_NEW, minor); // Array.from: the list was made in another realm, which deepEqual would not accept
  assert.deepEqual(minors, [...minors].sort((a, b) => b - a), 'newest first');
  assert.deepEqual(minors, minors.map((_, i) => minors.length - 1 - i), 'every number from the newest down to 1.0 is there once');
  assert.equal(WHATS_NEW[WHATS_NEW.length - 1].version, '1.0');
});

await test('every release has a real date, and the dates never go backwards from oldest to newest', () => {
  WHATS_NEW.forEach((r) => assert.notEqual(releaseDateText(r.date), '', `${r.version}: ${r.date}`));
  const dates = Array.from(WHATS_NEW, (r) => r.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
});

await test('every release has a short list of plain sentences, none repeated', () => {
  const seen = new Set();
  for (const r of WHATS_NEW) {
    assert.ok(Array.isArray(r.changes) && r.changes.length >= 1 && r.changes.length <= 8, `${r.version} has ${r.changes && r.changes.length} points`);
    for (const c of r.changes) {
      assert.equal(typeof c, 'string');
      assert.ok(c.trim() === c && c.length >= 10 && c.length <= 320, `${r.version}: "${c}"`);
      assert.ok(!seen.has(c), `repeated: ${c}`);
      seen.add(c);
    }
  }
});

await test('nothing behind the scenes is mentioned: no owner copy, servers, databases, tests or the owner-only marker', () => {
  const banned = /\b(owner|worker|cloudflare|supabase|sql|api|server|database|bucket|github|pull request|changelog|test|tests|claude|marker|workers ai)\b/i;
  for (const r of WHATS_NEW) for (const c of r.changes) assert.ok(!banned.test(c), `${r.version} says something behind the scenes: "${c}"`);
});

await test('dates are written out in words, and anything that is not a calendar date gives nothing', () => {
  assert.equal(releaseDateText('2026-12-13'), '13 December 2026');
  assert.equal(releaseDateText('2026-01-01'), '1 January 2026');
  assert.equal(releaseDateText('2028-02-29'), '29 February 2028');
  for (const bad of ['2027-02-29', '2026-13-01', '2026-00-10', '2026-12-32', '13 December 2026', '', null, undefined, 20261213]) assert.equal(releaseDateText(bad), '', String(bad));
});

await test('the window shows the newest release to anyone who has not closed it or a newer one, and never twice', () => {
  const newest = WHATS_NEW[0];
  const releases = [{ version: '1.9' }, { version: '1.8' }, { version: '1.2' }];
  for (const none of [null, undefined, '', 'abc', '1', '1.', '1.x', 'v1.8', 7, {}]) assert.equal(releaseToAnnounce(WHATS_NEW, none), newest, `seen ${JSON.stringify(none)}`);
  assert.equal(releaseToAnnounce(WHATS_NEW, '1.0'), newest, 'last closed an older release');
  assert.equal(releaseToAnnounce(WHATS_NEW, newest.version), null, 'closed this one already');
  assert.equal(releaseToAnnounce(WHATS_NEW, '999.0'), null, 'a copy older than what was last closed shows nothing');
  assert.equal(releaseToAnnounce(releases, '1.8').version, '1.9', 'a new release shows once more');
  assert.equal(releaseToAnnounce(releases, '1.9'), null);
  assert.equal(releaseToAnnounce(releases, '1.10'), null, 'numbers, not text: 1.10 is after 1.9');
  assert.equal(releaseToAnnounce([{ version: '1.10' }, { version: '1.9' }], '1.9').version, '1.10');
  assert.equal(releaseToAnnounce(releases, '2.0'), null);
  for (const bad of [[], null, undefined, [{ version: 'next' }], [{}]]) assert.equal(releaseToAnnounce(bad, null), null, JSON.stringify(bad));
});

done();
