// Checks in a real browser that working, notes and counts follow the account from one device to another.
// Run with:  node tests/browser/sync-ui.mjs   (needs Playwright; it is skipped without it)
import assert from 'node:assert/strict';
import { playwright, serveSite, fakeAccounts, openSite, until } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('skipped: Playwright is not installed'); process.exit(0); }
const site = await serveSite();
const browser = await pw.chromium.launch();
let passed = 0;
let failed = 0;
async function test(name, fn) {
  const fake = fakeAccounts();
  const opened = [];
  const open = async (signedInAs) => { const s = await openSite(browser, site, fake, { goToNotes: false, viewport: { width: 1360, height: 820 }, signedInAs }); opened.push(s); return s.page; };
  try { await fn(open, fake.db); for (const s of opened) assert.deepEqual(s.errors, []); assert.deepEqual(fake.db.refused, []); passed++; console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); }
  for (const s of opened) await s.close();
}
const Q = '#maths/practice/maths-2025-p2/3';
const go = async (page, hash) => { await page.evaluate((h) => { window.location.hash = h; }, hash); await page.waitForTimeout(150); };
const openQuestion = async (page) => { await go(page, Q); await page.waitForFunction(() => /Saves|Saved/.test(document.querySelector('.ink-saved').textContent)); await page.waitForSelector('.q-card .q-canvas'); };
const status = (page) => page.locator('.ink-saved').textContent();
const ink = (page) => page.evaluate(() => { const c = document.querySelector('.ink-canvas'); let n = 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
const row = (db, user, item) => db.work.get(`${user}/${item}`);
const strokes = (r) => (r && r.body ? JSON.parse(JSON.parse(r.body).board).items.length : 0);
async function draw(page, y) {
  await page.evaluate(() => document.querySelector('.ink-pad').scrollIntoView({ block: 'center' }));
  const b = await page.locator('.ink-pad').boundingBox();
  await page.mouse.move(b.x + 60, b.y + y);
  await page.mouse.down();
  for (let i = 0; i < 10; i++) await page.mouse.move(b.x + 60 + i * 12, b.y + y + (i % 3) * 8);
  await page.mouse.up();
}

await test('working, a note, the count and the place left off appear on a second device', async (open, db) => {
  const a = await open('user-1');
  await openQuestion(a);
  await draw(a, 80);
  await a.click('.q-bar .q-mark:has-text("Note")');
  await a.fill('.ink-note', 'Check the sign');
  await a.click('.q-mark.is-c');
  await until(async () => /Saved to your account/.test(await status(a)), 'the save to reach the account');
  assert.equal(strokes(row(db, 'user-1', 'maths-2025-p2__3')), 1);

  const b = await open('user-1');
  await until(async () => /Maths1 of/.test(await b.locator('.today-list').textContent()), 'the count on the second device');
  assert.match(await b.locator('.today-card .btn.go').textContent(), /Continue 2025 Paper 2/);
  await openQuestion(b);
  await until(async () => (await ink(b)) > 0, 'the working on the second device');
  assert.equal(await b.inputValue('.ink-note'), 'Check the sign');
});

await test('writing on both devices at once keeps both, on both', async (open, db) => {
  const a = await open('user-1');
  const b = await open('user-1');
  await openQuestion(a); await openQuestion(b);
  await draw(a, 60); await draw(b, 200);
  await until(() => strokes(row(db, 'user-1', 'maths-2025-p2__3')) === 2, 'both strokes in the account');
  await go(a, '#home'); await openQuestion(a);
  await until(async () => (await ink(a)) === (await ink(b)), 'the same picture on both');
});

await test('offline: the page says so, and sends the working when the connection is back', async (open, db) => {
  const a = await open('user-1');
  await openQuestion(a);
  db.offline = true;
  await draw(a, 80);
  await until(async () => /when online/.test(await status(a)), 'the offline message');
  db.offline = false;
  await a.evaluate(() => window.dispatchEvent(new Event('online')));
  await until(async () => /Saved to your account/.test(await status(a)), 'the save to go through');
  assert.equal(strokes(row(db, 'user-1', 'maths-2025-p2__3')), 1);
});

await test('without the table, and without an account, it says the working is on this device', async (open, db) => {
  db.workReady = false;
  for (const who of ['user-1', null]) {
    const p = await open(who);
    await openQuestion(p);
    await draw(p, 80);
    await until(async () => (await status(p)) === 'Saved on this device', `the message for ${who}`);
  }
});

await test('working from before logging in is offered, and added when asked', async (open, db) => {
  const a = await open(null);
  await openQuestion(a);
  await draw(a, 80);
  await until(async () => (await status(a)) === 'Saved on this device', 'the save');
  await a.evaluate(() => { const soon = Math.floor(Date.now() / 1000) + 86400; localStorage.setItem('ah-session-v1', JSON.stringify({ access_token: 'token-user-1', refresh_token: 'r', expires_at: soon, user: { id: 'user-1', email: 'user-1@example.test' } })); });
  await a.reload();
  await a.waitForSelector('.pending-choice:visible');
  assert.match(await a.locator('.pending-choice:visible').textContent(), /working or notes on 1 question from before/);
  await openQuestion(a);
  assert.equal(await ink(a), 0, 'not shown as the account\u2019s until it is added');
  await a.click('[data-work="adopt"]:visible');
  await until(async () => (await ink(a)) > 0, 'the working to appear');
  await until(() => strokes(row(db, 'user-1', 'maths-2025-p2__3')) === 1, 'the working in the account');
  assert.equal(await a.locator('.pending-choice:visible').count(), 0);
});

await test('logging out takes the account\u2019s working off the device', async (open) => {
  const a = await open('user-1');
  await openQuestion(a);
  await draw(a, 80);
  await until(async () => /Saved to your account/.test(await status(a)), 'the save');
  await a.evaluate(() => document.getElementById('account-open').click()); // the sidebar is folded away on the question page
  await a.evaluate(() => [...document.querySelectorAll('.account-dialog button')].find((b) => b.textContent === 'Log out').click());
  await until(async () => /Saves as you write/.test(await status(a)), 'the page to start again');
  assert.equal(await ink(a), 0);
  await until(async () => (await a.evaluate(() => new Promise((r) => { const q = indexedDB.open('ah-practice-v1'); q.onsuccess = () => { const k = q.result.transaction('files').objectStore('files').getAllKeys(); k.onsuccess = () => { q.result.close(); r(k.result.length); }; }; }))) === 0, 'the files to go');
});

console.log(`\n${passed} passed, ${failed} failed`);
await browser.close();
await site.close();
process.exit(failed ? 1 : 0);
