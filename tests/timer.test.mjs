// Checks the paper timer's logic (countdown, stopwatch, pause, saved state) without a browser.
// Run with:  node tests/timer.test.mjs
// It reads the timer.js section straight out of index.html, so it tests the code the page really runs.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const lines = fs.readFileSync(path.join(root, 'index.html'), 'utf8').split('\n');
const start = lines.findIndex((l) => l.startsWith('// ---- site/src/timer.js'));
assert.ok(start >= 0, 'timer.js section not found');
let end = lines.findIndex((l, i) => i > start && l.startsWith('// ---- site/src/'));
if (end < 0) end = lines.length;
const ctx = vm.createContext({ console });
vm.runInContext(`${lines.slice(start, end).join('\n')}\nglobalThis.api = { newTimer, parseTimerMinutes, timerElapsed, timerView, timerAction, formatClock, timerMilestone, cleanTimerState, TIMER_MIN_MINUTES, TIMER_MAX_MINUTES };`, ctx);
const api = ctx.api;
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log('ok  ', name); };
const MIN = 60000;
const T0 = 1_000_000_000_000;

test('minutes must be a whole number from 1 to 360', () => {
  for (const good of ['1', '90', ' 45 ', '360']) assert.equal(api.parseTimerMinutes(good).ok, true, good);
  for (const bad of ['', '0', '361', '-5', '1.5', 'abc', '9999', '1e2']) assert.equal(api.parseTimerMinutes(bad).ok, false, bad);
  assert.equal(api.parseTimerMinutes('75').minutes, 75);
});

test('a countdown shows the full time before it starts, then counts down from the moment it starts', () => {
  let t = api.timerAction(api.newTimer(), { minutes: 30 }, T0);
  assert.equal(api.timerView(t, T0).shownMs, 30 * MIN);
  t = api.timerAction(t, 'start', T0);
  assert.equal(t.status, 'running');
  assert.equal(api.timerView(t, T0 + 5 * MIN).shownMs, 25 * MIN);
});

test('pausing keeps the time used, and resuming carries on from there', () => {
  let t = api.timerAction(api.timerAction(api.newTimer(), { minutes: 60 }, T0), 'start', T0);
  t = api.timerAction(t, 'pause', T0 + 10 * MIN);
  assert.equal(t.status, 'paused');
  assert.equal(api.timerView(t, T0 + 99 * MIN).shownMs, 50 * MIN); // time passing while paused does not count
  t = api.timerAction(t, 'start', T0 + 20 * MIN);
  assert.equal(api.timerView(t, T0 + 25 * MIN).shownMs, 45 * MIN);
});

test('a countdown that reaches zero is finished, stays at zero, and cannot be started again until reset', () => {
  let t = api.timerAction(api.timerAction(api.newTimer(), { minutes: 5 }, T0), 'start', T0);
  const v = api.timerView(t, T0 + 6 * MIN);
  assert.equal(v.finished, true);
  assert.equal(v.shownMs, 0);
  t = api.timerAction(t, 'finish', T0 + 6 * MIN);
  assert.equal(t.status, 'paused');
  assert.equal(api.timerView(t, T0 + 60 * MIN).finished, true);
  assert.equal(api.timerAction(t, 'start', T0 + 61 * MIN), t);
  t = api.timerAction(t, 'reset', T0 + 62 * MIN);
  assert.equal(t.status, 'idle');
  assert.equal(api.timerView(t, T0 + 62 * MIN).finished, false);
  assert.equal(api.timerView(t, T0 + 62 * MIN).shownMs, 5 * MIN);
});

test('a stopwatch counts up and is never finished', () => {
  let t = api.timerAction(api.newTimer(), { mode: 'up' }, T0);
  t = api.timerAction(t, 'start', T0);
  const v = api.timerView(t, T0 + 400 * MIN);
  assert.equal(v.shownMs, 400 * MIN);
  assert.equal(v.finished, false);
  assert.equal(v.remainingMs, null);
});

test('mode and minutes only change while the timer is idle', () => {
  let t = api.timerAction(api.newTimer(), 'start', T0);
  assert.equal(api.timerAction(t, { minutes: 10 }, T0).minutes, api.newTimer().minutes);
  assert.equal(api.timerAction(t, { mode: 'up' }, T0).mode, 'down');
  const idle = api.newTimer();
  assert.equal(api.timerAction(idle, { minutes: 0 }, T0), idle);
  assert.equal(api.timerAction(idle, { minutes: 361 }, T0), idle);
  assert.equal(api.timerAction(idle, { minutes: 12.5 }, T0), idle);
  assert.equal(api.timerAction(idle, { mode: 'sideways' }, T0), idle);
});

test('a clock that goes backwards never makes the time used negative', () => {
  const t = api.timerAction(api.newTimer(), 'start', T0);
  assert.equal(api.timerView(t, T0 - 5 * MIN).shownMs, 90 * MIN);
});

test('formatClock rounds a countdown up and a stopwatch down', () => {
  assert.equal(api.formatClock(90 * MIN, true), '1:30:00');
  assert.equal(api.formatClock(5 * MIN + 9000, true), '05:09');
  assert.equal(api.formatClock(1, true), '00:01');
  assert.equal(api.formatClock(0, true), '00:00');
  assert.equal(api.formatClock(59999, false), '00:59');
  assert.equal(api.formatClock(3661000, false), '1:01:01');
  assert.equal(api.formatClock(NaN, true), '00:00');
  assert.equal(api.formatClock(-5, false), '00:00');
});

test('milestones: ten and five minutes left, one minute left, done', () => {
  const view = (leftMin, finished = false, status = 'running') => ({ status, remainingMs: leftMin * MIN, finished });
  assert.equal(api.timerMilestone(view(30), 60), null);
  assert.equal(api.timerMilestone(view(10), 60), 'ten');
  assert.equal(api.timerMilestone(view(5), 60), 'five');
  assert.equal(api.timerMilestone(view(0.5), 60), 'one');
  assert.equal(api.timerMilestone(view(0, true), 60), 'done');
  assert.equal(api.timerMilestone(view(8), 15), null, 'no ten-minute warning on a short timer');
  assert.equal(api.timerMilestone(view(4), 15), 'five');
  assert.equal(api.timerMilestone(view(4), 5), null, 'no five-minute warning on a five-minute timer');
  assert.equal(api.timerMilestone({ status: 'running', remainingMs: null, finished: false }, 60), null, 'stopwatch');
  assert.equal(api.timerMilestone(view(10, false, 'idle'), 60), null);
});

test('saved data that is odd becomes a safe timer', () => {
  const now = T0;
  const def = api.newTimer();
  for (const junk of [null, undefined, 'x', 5, [], {}]) assert.deepEqual(JSON.parse(JSON.stringify(api.cleanTimerState(junk, now))), JSON.parse(JSON.stringify(def)));
  const odd = api.cleanTimerState({ mode: 'weird', minutes: 9999, status: 'paused', carried: -4 }, now);
  assert.equal(odd.mode, 'down'); assert.equal(odd.minutes, 90); assert.equal(odd.carried, 0); assert.equal(odd.status, 'paused'); assert.equal(odd.startedAt, null);
  const future = api.cleanTimerState({ mode: 'down', minutes: 60, status: 'running', startedAt: now + 5 * MIN, carried: 0 }, now);
  assert.equal(future.startedAt, now, 'a start time in the future is counted from now');
  const stale = api.cleanTimerState({ mode: 'down', minutes: 60, status: 'running', startedAt: now - 3 * 24 * 60 * MIN, carried: 0 }, now);
  assert.equal(stale.status, 'idle', 'a timer left running for days is dropped');
  const good = { mode: 'up', minutes: 45, status: 'running', startedAt: now - MIN, carried: 2 * MIN };
  assert.deepEqual(JSON.parse(JSON.stringify(api.cleanTimerState(good, now))), good);
  assert.equal(api.cleanTimerState({ mode: 'up', minutes: 45, status: 'idle', carried: 9 * MIN, startedAt: now }, now).carried, 0);
});

console.log(`\n${passed} checks passed`);
