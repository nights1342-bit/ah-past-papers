// The owner's own textbook pages in a real browser: adding them, reading a chapter, and that nobody else gets them.
// Run with:  node tests/browser/textbook-ui.mjs   (needs Playwright; it is skipped without it)
import assert from 'node:assert/strict';
import { playwright, serveSite, fakeAccounts, openSite, until } from './harness.mjs';
import { makePdf, PAGE_COLOURS } from './makepdf.mjs';

const pw = playwright();
if (!pw) { console.log('skipped: Playwright is not installed'); process.exit(0); }
const site = await serveSite();
const browser = await pw.chromium.launch();
let passed = 0;
let failed = 0;
async function test(name, fn) {
  const open = [];
  const visit = async (fake, options = {}) => { const s = await openSite(browser, site, fake, { goToNotes: false, viewport: { width: 1360, height: 900 }, ...options }); open.push(s); return s; };
  try { await fn(visit); for (const s of open) assert.deepEqual(s.errors, []); passed++; console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); }
  for (const s of open) await s.close();
}
const OWNER = { path: '/owner.html', signedInAs: 'owner-1', whoami: { status: 200, body: { owner: true, provider: 'workers-ai' } } };
const go = async (page, hash) => { await page.waitForSelector('#main-panel'); await page.evaluate((h) => { window.location.hash = h; }, hash); await page.waitForTimeout(150); };
const pdf = (n, name = 'pages.pdf') => ({ name, mimeType: 'application/pdf', buffer: makePdf(Array.from({ length: n }, (_, i) => ({ width: 300, height: 420, color: PAGE_COLOURS[i % 5] }))) });
const add = async (page, unit, files) => { const input = page.locator(`input[data-book-unit="${unit}"]`); await input.waitFor({ state: 'attached' }); await input.setInputFiles(files); };
// The colour in the middle of the page on show, as the file has it (the page is shown light on dark by a filter).
const colour = async (page, box = '.q-card') => { await page.waitForSelector(`${box} .q-canvas`); return page.evaluate((b) => { const c = document.querySelector(`${b} .q-canvas`); return [...c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data].slice(0, 3); }, box); };
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 12);
const picture = (page, name, css) => page.evaluate(([c]) => { const k = document.createElement('canvas'); k.width = 300; k.height = 200; const x = k.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 300, 200); return k.toDataURL('image/png').split(',')[1]; }, [css]).then((b) => ({ name, mimeType: 'image/png', buffer: Buffer.from(b, 'base64') }));

await test('owner: pictures become the pages of a chapter in order, with working for each page, answers, and the same on another device', async (visit) => {
  const acct = fakeAccounts();
  acct.db.owners.add('owner-1');
  const { page } = await visit(acct, OWNER);
  await go(page, '#maths/textbook');
  await page.click('.topic-card:has-text("Partial Fractions")');
  await until(async () => /#maths\/textbook\/zeta-1$/.test(page.url()), 'the chapter to open');
  await add(page, 'Chapter 1', [await picture(page, 'p10.png', 'rgb(0,0,200)'), await picture(page, 'p2.png', 'rgb(200,0,0)')]);
  assert.ok(near(await colour(page), [200, 0, 0]), 'p2 comes before p10');
  assert.equal(await page.locator('.q-strip button').count(), 2);
  await page.waitForFunction(() => /Saves|Saved/.test(document.querySelector('.ink-saved').textContent));
  await page.evaluate(() => document.querySelector('.ink-pad').scrollIntoView({ block: 'center' }));
  const b = await page.locator('.ink-pad').boundingBox();
  await page.mouse.move(b.x + 60, b.y + 60);
  await page.mouse.down();
  for (let i = 0; i < 12; i++) await page.mouse.move(b.x + 60 + i * 9, b.y + 60 + (i % 3) * 14);
  await page.mouse.up();
  await until(() => acct.db.work.has('owner-1/zeta-1:page-1'), 'the working to reach the account');
  await page.click('.q-bar .btn.go');
  await until(async () => near(await colour(page), [0, 0, 200]), 'the second page');
  await page.click('.q-show');
  assert.match(await page.locator('.q-answer').textContent(), /No answers have been added/);
  await add(page, 'Chapter 1 answers', pdf(2));
  await page.waitForFunction(() => document.querySelector('.q-show').textContent === 'Show answer');
  await page.click('.q-show');
  assert.ok(near(await colour(page, '.q-answer'), PAGE_COLOURS[0]));
  await page.click('[aria-label="Next answer page"]');
  await until(async () => near(await colour(page, '.q-answer'), PAGE_COLOURS[1]), 'the second answer page');
  await until(() => acct.db.rows.size === 2, 'both files to reach the account');
  for (const path of acct.db.files.keys()) assert.match(path, /^owner-1\//);
  assert.deepEqual(acct.db.refused, []);

  const other = await visit(acct, OWNER);
  await go(other.page, '#maths/textbook/zeta-1');
  assert.ok(near(await colour(other.page), [200, 0, 0]));
  // removing asks once, and takes the file out of the account
  await other.page.click('text=Remove pages');
  await other.page.click('text=Press again to remove pages');
  await other.page.waitForSelector('text=No pages here yet');
  await until(() => acct.db.rows.size === 1 && acct.db.files.size === 1, 'the pages to leave the account');
});

await test('owner: a PDF of the whole book is split into chapters by the page chapter 1 starts on, and the answers follow the last one', async (visit) => {
  const acct = fakeAccounts();
  acct.db.owners.add('owner-1');
  const { page } = await visit(acct, OWNER);
  await go(page, '#maths/textbook');
  await add(page, 'Whole book', pdf(320));
  await page.waitForSelector('text=The whole book is added');
  assert.equal(await page.locator('.topic-card:has-text("Pages and answers added")').count(), 26);
  await go(page, '#maths/textbook/zeta-2');
  assert.ok(near(await colour(page), PAGE_COLOURS[(23 - 1) % 5]));
  assert.match(await page.locator('.q-head h1').textContent(), /Page 23/);
  await go(page, '#maths/textbook');
  await page.fill('.book-add input[type="number"]', '12');
  await page.keyboard.press('Tab');
  await go(page, '#maths/textbook/zeta-2');
  assert.ok(near(await colour(page), PAGE_COLOURS[(25 - 1) % 5]));
  await page.click('.q-show');
  assert.ok(near(await colour(page, '.q-answer'), PAGE_COLOURS[(315 - 1) % 5]));
});

await test('nobody else gets the pages: not another login or a visitor on the owner copy, and the student copy has no page for them at all', async (visit) => {
  const acct = fakeAccounts();
  acct.db.owners.add('owner-1');
  const owner = await visit(acct, OWNER);
  await go(owner.page, '#maths/textbook/zeta-1');
  await add(owner.page, 'Chapter 1', pdf(2));
  await until(() => acct.db.rows.size === 1, 'the pages to reach the account');
  for (const options of [{ path: '/owner.html', signedInAs: 'user-2' }, { path: '/owner.html' }]) {
    const { page } = await visit(acct, options);
    await go(page, '#maths/textbook/zeta-1');
    await page.waitForSelector('text=No pages here yet');
    await page.waitForTimeout(500);
    assert.equal(await page.locator('.q-canvas, input[type="file"]').count(), 0);
  }
  // the account service itself turns another login away from the file
  const [path] = acct.db.files.keys();
  const status = await owner.page.evaluate(async ([base, p]) => (await fetch(`${base}/storage/v1/object/authenticated/note-files/${p}`, { headers: { Authorization: 'Bearer token-user-2' } })).status, [acct.base, path]);
  assert.equal(status, 403);
  for (const signedInAs of ['owner-1', 'user-2', null]) {
    const { page } = await visit(acct, { signedInAs });
    await go(page, '#maths/textbook/zeta-1');
    assert.equal(await page.locator('.topic-grid button.topic-card').count(), 26, 'the list, whose chapters open the ebook');
    assert.equal(await page.locator('.book-add, .q-canvas, input[type="file"]').count(), 0);
  }
});

await browser.close();
await site.close();
console.log(`\n${passed} checks passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
