// Checks the flashcards in a real browser: studying with the mouse and the keyboard, undo, cards of one's own, the account, and phone width.
// Run with:  node tests/browser/flashcards-ui.mjs   (needs Playwright; it is skipped without it)
import assert from 'node:assert/strict';
import { playwright, serveSite, fakeAccounts, openSite, until } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('skipped: Playwright is not installed'); process.exit(0); }
const site = await serveSite();
const browser = await pw.chromium.launch();
let passed = 0;
let failed = 0;
async function test(name, options, fn) {
  const fake = options.fake || fakeAccounts();
  const s = await openSite(browser, site, fake, { goToNotes: false, viewport: { width: 1360, height: 850 }, path: '/owner.html', whoami: { status: 403, body: { error: 'owner_only', owner: false } }, ...options });
  await s.page.emulateMedia({ reducedMotion: 'reduce' });
  try { await fn(s.page, fake, s); assert.deepEqual(s.errors, []); assert.deepEqual(fake.db.refused, []); passed++; console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); }
  await s.close();
}
const go = async (page, hash) => { await page.evaluate((h) => { window.location.hash = h; }, hash); await page.waitForFunction((h) => window.location.hash === h, hash); await page.waitForTimeout(120); };
const text = (page, sel) => page.locator(sel).first().innerText();
const progress = (page) => text(page, '.study-count');

await test('the student copy has no flashcards: not in the menu, the pages or search, and an old link opens Home', { path: '/index.html', whoami: undefined }, async (page) => {
  for (const hash of ['#home', '#maths', '#maths/topics/m-matrices', '#maths/about', '#whatsnew']) {
    await go(page, hash);
    assert.equal(await page.locator('a[href*="flashcards"], [data-tab="flashcards"]').count(), 0, hash);
    assert.doesNotMatch(await page.locator('body').innerText(), /flashcard/i, hash);
  }
  await page.fill('.top-search-input', 'flashcards');
  assert.match(await page.locator('.top-search-list').textContent(), /Nothing matches/);
  await page.evaluate(() => { window.location.hash = '#flashcards/study/m-matrices'; });
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.deck-hero, .flip').count(), 0);
});

await test('a card turns over, is graded, and Undo brings it back', {}, async (page) => {
  await go(page, '#flashcards/study/m-matrices');
  const total = Number(/of (\d+) done/.exec(await progress(page))[1]);
  assert.ok(total > 3);
  const first = await page.locator('.flip-face.is-front .card-text').textContent();
  assert.equal(await page.locator('.study-grade').count(), 0);
  await page.click('.flip');
  assert.equal(await page.locator('.flip.is-turned').count(), 1);
  assert.deepEqual(await page.locator('.study-grade strong').allTextContents(), ['Know', 'Skip', 'Don’t know']);
  await page.click('.study-grade.is-c');
  assert.equal(await progress(page), `1 of ${total} done`);
  assert.notEqual(await page.locator('.flip-face.is-front .card-text').textContent(), first);
  await page.click('.study-head >> text=Undo');
  assert.equal(await progress(page), `0 of ${total} done`);
  assert.equal(await page.locator('.flip-face.is-front .card-text').textContent(), first);
});

await test('the keyboard does all of it, a missed card comes round again, and the session ends with a summary', {}, async (page) => {
  await go(page, '#flashcards/study/m-matrices');
  const total = Number(/of (\d+) done/.exec(await progress(page))[1]);
  const first = await page.locator('.flip-face.is-front .card-text').textContent();
  await page.keyboard.press('Space');
  await page.keyboard.press('3');
  assert.equal(await progress(page), `0 of ${total} done`);
  let again = false;
  for (let i = 0; i < total; i++) {
    if (await page.locator('.flip-face.is-front .card-text').textContent() === first) again = true;
    await page.keyboard.press('Space');
    await page.keyboard.press('1');
  }
  assert.ok(again, 'the missed card came back');
  assert.match(await text(page, '.study-end'), new RegExp(`went through ${total} cards and knew ${total - 1} first time`));
  await go(page, '#flashcards/m-matrices');
  assert.match(await text(page, '.deck-hero .deck-counts'), new RegExp(`${total} known`));
  assert.match(await text(page, '.deck-hero'), /Done for today/);
  await page.reload();
  await page.waitForSelector('#site-brand, .tabs-wrap');
  await go(page, '#flashcards/m-matrices');
  assert.match(await text(page, '.deck-hero .deck-counts'), new RegExp(`${total} known`), 'kept after a reload');
});

await test('Skip passes a card over without counting it, and Undo brings it back', {}, async (page) => {
  await go(page, '#flashcards/study/m-matrices');
  const total = Number(/of (\d+) done/.exec(await progress(page))[1]);
  const first = await page.locator('.flip-face.is-front .card-text').textContent();
  await page.click('.flip');
  await page.click('.study-grade.is-s');
  assert.equal(await progress(page), `1 of ${total} done`);
  await page.keyboard.press('u');
  assert.equal(await page.locator('.flip-face.is-front .card-text').textContent(), first);
  await page.keyboard.press('Space');
  await page.keyboard.press('2');
  for (let i = 1; i < total; i++) { await page.keyboard.press('Space'); await page.keyboard.press('1'); }
  assert.match(await text(page, '.study-end'), new RegExp(`went through ${total - 1} cards and knew ${total - 1} first time\\. You skipped 1 card\\.`));
  await go(page, '#flashcards/m-matrices');
  assert.match(await text(page, '.deck-hero .deck-counts'), new RegExp(`${total - 1} known.*1 new`, 's'), 'the skipped card is still a new one');
  await go(page, '#flashcards/study/m-matrices');
  assert.equal(await page.locator('.flip-face.is-front .card-text').textContent(), first, 'and is there next time');
});

await test('a missed card comes back with another example, and the list can show them all', {}, async (page) => {
  await go(page, '#flashcards/m-gaussian');
  const more = page.locator('.deck-more').first();
  const row = page.locator('.deck-row', { has: page.locator('.deck-more') }).first();
  const before = await row.locator('.card-text').first().textContent();
  assert.match(await more.innerText(), /Example 1 of 5/);
  await more.click();
  assert.match(await more.innerText(), /Example 2 of 5/);
  assert.notEqual(await row.locator('.card-text').first().textContent(), before);
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('deck-more')), true, 'the button keeps the keyboard');
  await go(page, '#flashcards/study/m-gaussian');
  const fronts = [];
  const total = Number(/of (\d+) done/.exec(await progress(page))[1]);
  for (let i = 0; i < total * 2; i++) { fronts.push(await page.locator('.flip-face.is-front .card-text').textContent()); await page.keyboard.press('Space'); await page.keyboard.press('3'); }
  assert.ok(new Set(fronts).size > total, `${new Set(fronts).size} different questions from ${total} cards`);
});

await test('own cards: add with a symbol button, study, edit, delete; markup typed into one stays text', {}, async (page) => {
  await go(page, '#flashcards/p-stellar');
  const count = await page.locator('.deck-row').count();
  await page.click('text=Add a card');
  await page.click('.card-dialog button[type=submit]');
  assert.match(await text(page, '.card-dialog .account-error'), /both sides/);
  await page.fill('.card-input[name=front]', '<img src=x onerror=alert(1)> my question ');
  await page.click('[aria-label=Fraction]');
  assert.match(await page.inputValue('.card-input[name=front]'), /\$\\frac\{a\}\{b\}\$$/);
  await page.fill('.card-input[name=back]', '$\\href{javascript:alert(1)}{x}$ and $x^2$');
  await until(async () => (await page.locator('.card-preview .katex').count()) >= 2, 'the preview');
  await page.click('.card-dialog .btn.primary');
  assert.equal(await page.locator('.deck-row').count(), count + 1);
  const mine = page.locator('.deck-row').last();
  assert.match(await mine.innerText(), /Yours/);
  await mine.locator('text=Show answer').click();
  assert.equal(await page.locator('.deck-list img, .deck-list a').count(), 0);
  await mine.locator('text=Edit').click();
  await page.fill('.card-input[name=front]', 'changed');
  await page.click('.card-dialog .btn.primary');
  assert.match(await page.locator('.deck-row').last().innerText(), /changed/);
  await page.locator('.deck-row').last().locator('[aria-label="Delete this card"]').click();
  assert.equal(await page.locator('.deck-row').count(), count + 1, 'one press only asks');
  await page.locator('.deck-row').last().locator('[aria-label="Delete this card"]').click();
  assert.equal(await page.locator('.deck-row').count(), count);
});

await test('the site\'s own cards: change one example, delete an example or a card, put it back, and all of it is kept', {}, async (page) => {
  await go(page, '#flashcards/m-gaussian');
  const count = await page.locator('.deck-row').count();
  const row = () => page.locator('.deck-row', { has: page.locator('.deck-more') }).first();
  await row().locator('text=Edit').click();
  assert.match(await text(page, '.card-dialog'), /has 5 examples/);
  const original = await page.inputValue('.card-input[name=front]');
  await page.fill('.card-input[name=front]', 'my own words');
  await page.click('.card-dialog .btn.primary');
  assert.match(await row().innerText(), /my own words/);
  assert.match(await row().innerText(), /Changed/);
  await page.reload();
  await page.waitForSelector('#site-brand, .tabs-wrap');
  await go(page, '#flashcards/m-gaussian');
  assert.match(await row().innerText(), /my own words/, 'kept after a reload');
  await row().locator('.deck-more').click();
  await row().locator('text=Edit').click();
  await page.click('.card-dialog >> text=Delete this example');
  await page.click('.card-dialog >> text=Press again to delete');
  assert.match(await row().locator('.deck-more').innerText(), /of 4/);
  await row().locator('text=Edit').click();
  await page.click('.card-dialog >> text=Put back the original');
  await page.click('.card-dialog >> text=Press again to undo your changes');
  await until(async () => /of 5/.test(await row().locator('.deck-more').innerText()), 'all five examples');
  assert.equal(await page.locator('.deck-row', { hasText: 'Changed' }).count(), 0);
  await row().locator('text=Edit').click();
  assert.ok(original.length > 3);
  await page.keyboard.press('Escape');
  await row().locator('[aria-label="Delete this card"]').click();
  assert.match(await row().innerText(), /delete all 5 examples/);
  await row().locator('[aria-label="Delete this card"]').click();
  assert.equal(await page.locator('.deck-row').count(), count - 1);
  await page.click('.deck-gone summary');
  await page.click('.deck-gone >> text=Put back');
  assert.equal(await page.locator('.deck-row').count(), count);
  assert.equal(await page.locator('.deck-gone').count(), 0);
});

await test('while studying: a card can be changed or deleted, and Undo still works', {}, async (page) => {
  await go(page, '#flashcards/study/n-calculus');
  const total = Number(/of (\d+) done/.exec(await progress(page))[1]);
  await page.keyboard.press('Space');
  await page.click('.study-head >> text=Edit');
  await page.fill('.card-input[name=back]', 'a better answer');
  await page.click('.card-dialog .btn.primary');
  assert.match(await text(page, '.flip-face.is-back'), /a better answer/);
  assert.equal(await page.locator('.flip.is-turned').count(), 1, 'the answer is still showing');
  await page.keyboard.press('1');
  assert.equal(await progress(page), `1 of ${total} done`);
  await page.click('.study-head >> text=Edit');
  await page.locator('.card-dialog .btn', { hasText: /^Delete (card|all)/ }).click();
  await page.click('.card-dialog >> text=Press again to delete');
  assert.equal(await progress(page), `1 of ${total - 1} done`);
  await page.keyboard.press('u');
  assert.equal(await progress(page), `0 of ${total - 1} done`);
  assert.match(await page.locator('.flip-face.is-back').textContent(), /a better answer/);
});

const shared = fakeAccounts();
await test('logged in: answers go to the account', { fake: shared, signedInAs: 'user-1' }, async (page) => {
  await go(page, '#flashcards/study/k-kinematics');
  await page.keyboard.press('Space');
  await page.keyboard.press('1');
  await until(() => shared.db.cards.get('user-1') && Object.keys(shared.db.cards.get('user-1').cards).length === 1, 'the card to be saved');
});
await test('and appear on another device', { fake: shared, signedInAs: 'user-1' }, async (page) => {
  await go(page, '#flashcards/k-kinematics');
  await until(async () => /\b1 known/.test(await text(page, '.deck-hero .deck-counts')), 'the card to arrive');
});
await test('but not for somebody else', { fake: shared, signedInAs: 'user-2' }, async (page) => {
  await go(page, '#flashcards/k-kinematics');
  await page.waitForTimeout(500);
  assert.match(await text(page, '.deck-hero .deck-counts'), /\b0 known/);
});

const noTable = fakeAccounts();
noTable.db.cardsReady = false;
await test('an account that cannot hold cards yet: the page says so and keeps them on the device', { fake: noTable, signedInAs: 'user-1' }, async (page) => {
  await go(page, '#flashcards');
  await until(async () => /saved on this device only for now/.test(await page.locator('#app').innerText()), 'the notice');
  await go(page, '#flashcards/study/k-kinematics');
  await page.keyboard.press('Space');
  await page.keyboard.press('1');
  await go(page, '#flashcards/k-kinematics');
  assert.match(await text(page, '.deck-hero .deck-counts'), /\b1 known/);
});

await test('getting there: the menu, a topic page, search, and an address that does not exist', {}, async (page) => {
  await page.click('#tab-flashcards');
  assert.equal(await page.locator('.deck-card').count(), 4);
  await go(page, '#maths/topics/m-diff-rules');
  await page.locator('#app a[href="#flashcards/m-diff-rules"]').first().click();
  await page.waitForSelector('.deck-list');
  await go(page, '#flashcards/not-a-topic');
  assert.equal(await page.locator('.deck-card').count(), 4);
  await page.keyboard.press('Space'); // a key pressed after leaving a session does nothing
});

await test('the N5/Higher deck: its topics, studying, progress from before a card moved, a card of one\'s own, and search', {}, async (page) => {
  await page.evaluate(() => localStorage.setItem('ah-cards-v1', JSON.stringify({ v: 1, cards: { 'm-diff-rules/log-laws': { i: 7, d: '2099-01-01', e: 2.3, n: 1, k: 4, t: 1 } }, own: {} })));
  await page.reload();
  await page.waitForSelector('#site-brand, .tabs-wrap');
  await go(page, '#flashcards');
  await page.locator('.deck-card', { hasText: 'N5/Higher' }).click();
  assert.equal(await page.locator('.deck-topic').count(), 5);
  await go(page, '#flashcards/n-logs-trig');
  assert.match(await text(page, '.deck-hero .deck-counts'), /\b1 known/);
  assert.equal(await page.locator('text=Past paper questions').count(), 0);
  const count = await page.locator('.deck-row').count();
  await page.click('text=Add a card');
  await page.fill('.card-input[name=front]', 'mine');
  await page.fill('.card-input[name=back]', 'yes');
  await page.click('.card-dialog .btn.primary');
  assert.equal(await page.locator('.deck-row').count(), count + 1);
  await go(page, '#flashcards/study/n5-higher');
  const total = Number(/of (\d+) done/.exec(await progress(page))[1]);
  for (let i = 0; i < total; i++) { await page.keyboard.press('Space'); await page.keyboard.press('1'); }
  assert.match(await text(page, '.study-end'), new RegExp(`went through ${total} cards and knew ${total}`));
  await go(page, '#flashcards/k-diff');
  assert.equal(await page.locator('.deck-row', { hasText: 'laws of logs:' }).count(), 0);
  await page.fill('.top-search-input', 'n5/higher');
  assert.match(await page.locator('.top-search-list').textContent(), /Flashcards/);
});

await test('the sketch pad under a card: the sketch stays when the card turns over, the next card has a clean page, and Undo brings it back', { viewport: { width: 1200, height: 1500 } }, async (page) => {
  await go(page, '#flashcards/study/p-fields');
  const inked = () => page.evaluate(() => { const c = document.querySelector('.study-pad .ink-canvas'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0); });
  const undo = page.locator('.study-pad [data-action="undo"]');
  assert.equal(await inked(), false);
  await page.click('.study-pad [data-tool="pen"]');
  const box = await page.locator('.study-pad .ink-canvas').boundingBox();
  await page.mouse.move(box.x + 80, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + 260, box.y + 180, { steps: 8 });
  await page.mouse.up();
  assert.equal(await inked(), true);
  assert.match(await text(page, '.study-pad .ink-saved'), /Clears for the next card/);
  await page.keyboard.press('Space'); // the pen button was pressed last, but Space still turns the card
  assert.equal(await page.locator('.flip.is-turned').count(), 1);
  assert.equal(await inked(), true, 'still there to compare with the answer');
  await page.keyboard.press('1');
  await page.waitForTimeout(100);
  assert.equal(await inked(), false, 'a clean page for the next card');
  assert.equal(await undo.isDisabled(), true);
  await page.keyboard.press('u');
  await page.waitForTimeout(700);
  assert.equal(await inked(), true, 'back with its card');
  await page.keyboard.press('Control+z');
  assert.equal(await inked(), false);
  await page.click('.study-pad [data-action="fullscreen"]');
  await page.keyboard.press('Space');
  assert.equal(await page.locator('.study-pad .flip.is-turned').count(), 1, 'the card is in full screen too, and Space turns it');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.study-pad .is-full, .study-pad .flip').count(), 0, 'full screen closes, and the card is back above the pad');
  await page.keyboard.press('2'); // Skip: on to the next card, unturned
  assert.equal(await page.evaluate(() => new Promise((yes, no) => {
    const ask = indexedDB.open('ah-practice-v1');
    ask.onerror = no;
    ask.onsuccess = () => { const db = ask.result; const [name] = db.objectStoreNames; if (!name) { yes(0); return; } const n = db.transaction(name).objectStore(name).count(); n.onsuccess = () => yes(n.result); };
  })), 0, 'nothing is kept');
  const total = Number(/of (\d+) done/.exec(await progress(page))[1]);
  for (let i = 0; i < total; i++) { await page.locator('body').press('Space'); await page.keyboard.press('1'); }
  assert.equal(await page.locator('.study-pad').isVisible(), false, 'no pad on the summary');
});

await test('a sketch is drawn on its card, on the side it belongs to, and fits a phone', { viewport: { width: 360, height: 780 } }, async (page) => {
  await go(page, '#flashcards/all/p-kinematics');
  for (let i = 0; i < 12 && !(await page.locator('.flip-face.is-back .is-main .card-art svg').count()); i++) { await page.keyboard.press('Space'); await page.keyboard.press('1'); }
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  const art = page.locator('.flip-face.is-back .is-main .card-art svg');
  assert.ok((await art.getAttribute('aria-label')).length > 20);
  const box = await art.boundingBox();
  assert.ok(box.width > 200 && box.height > 120 && box.x >= 0 && box.x + box.width <= 360, JSON.stringify(box));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  assert.equal(await page.locator('.flip-face.is-front .card-art').count(), 0);
  await go(page, '#flashcards/p-stellar');
  assert.ok(await page.locator('.deck-row .card-art').count() >= 1, 'the H-R question shows its sketch on the front');
});

await test('on a phone nothing is wider than its card, with every answer open', { viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true }, async (page) => {
  const ids = [];
  for (const s of ['maths', 'physics', 'mechanics', 'n5-higher']) { await go(page, `#flashcards/${s}`); ids.push(...await page.$$eval('.deck-topic', (a) => a.map((e) => e.getAttribute('href')))); }
  assert.equal(ids.length, 65);
  for (const id of ids) {
    await go(page, id);
    const bad = await page.evaluate(() => {
      document.querySelectorAll('.deck-row-side [aria-controls]').forEach((b) => b.click());
      const { width } = document.querySelector('.deck-list').getBoundingClientRect();
      return [...document.querySelectorAll('.deck-row')].filter((r) => r.scrollWidth > r.clientWidth + 1 || r.offsetWidth > width + 1 || r.offsetWidth > window.innerWidth || r.querySelector('.katex-error') || [...r.querySelectorAll('.cm-block')].some((e) => e.scrollWidth > e.clientWidth + 4)).map((r) => r.textContent.slice(0, 60));
    });
    assert.deepEqual(bad, [], id);
  }
});

await browser.close();
await site.close();
console.log(`\n${passed} checks passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
