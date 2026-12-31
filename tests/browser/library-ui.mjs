// Checks the home page's shelf, the search box, the sidebar, the paper pages and the question page in a real browser.
// Run with:  node tests/browser/library-ui.mjs   (needs Playwright; it is skipped without it)
import assert from 'node:assert/strict';
import { playwright, serveSite, fakeAccounts, openSite, until } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('skipped: Playwright is not installed'); process.exit(0); }
const site = await serveSite();
const browser = await pw.chromium.launch();
let passed = 0;
let failed = 0;
async function test(name, options, fn) {
  const s = await openSite(browser, site, fakeAccounts(), { goToNotes: false, viewport: { width: 1360, height: 820 }, ...options });
  try { await fn(s.page, s); assert.deepEqual(s.errors, []); passed++; console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.stack}`); }
  await s.close();
}
const go = async (page, hash) => { await page.evaluate((h) => { window.location.hash = h; }, hash); await page.waitForTimeout(150); };
const hash = (page) => page.evaluate(() => window.location.hash);
const glow = (page) => page.evaluate(() => document.body.style.getPropertyValue('--glow'));
const inked = (page) => page.evaluate(() => { const c = document.querySelector('.ink-canvas'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v > 0); });
const noSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
async function scribble(page) {
  await page.waitForFunction(() => /Saves|Saved/.test(document.querySelector('.ink-saved').textContent));
  await page.waitForSelector('.q-card .q-canvas'); // the question's picture sets where the writing space sits
  await page.evaluate(() => document.querySelector('.ink-pad').scrollIntoView({ block: 'center' }));
  const b = await page.locator('.ink-pad').boundingBox();
  await page.mouse.move(b.x + 60, b.y + 60);
  await page.mouse.down();
  for (let i = 0; i < 12; i++) await page.mouse.move(b.x + 60 + i * 9, b.y + 60 + (i % 3) * 14);
  await page.mouse.up();
}

await test('shelf: pointing at a book takes it out, changes the light and the details, and opening it goes to its page', {}, async (page) => {
  assert.equal(await page.locator('.shelf-book').count(), 8);
  const before = await glow(page);
  await page.hover('[data-book="physics-papers"]');
  assert.equal(await page.locator('.shelf .is-out').count(), 1);
  assert.match(await page.locator('.shelf-info').textContent(), /Physics Past Papers.*questions done/);
  assert.notEqual(await glow(page), before);
  await page.click('[data-book="physics-papers"]');
  await until(async () => (await hash(page)) === '#physics/papers', 'the book to open');
  await until(async () => (await page.locator('.fly').count()) === 0, 'the flying book to be cleared away');
});

await test('shelf: with reduced motion a book opens at once, and the filters keep only their own books', {}, async (page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.click('.shelf-filters button:nth-child(3)');
  assert.equal(await page.locator('.shelf li:visible').count(), 4);
  assert.match(await page.locator('.shelf-info h2').textContent(), /Topics/);
  await page.click('.open-book');
  assert.equal(await hash(page), '#maths/topics');
  assert.equal(await page.locator('.fly').count(), 0);
});

await test('shelf on a phone: the first press takes a book out, the second opens it, and nothing runs off the side', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page) => {
  await page.tap('[data-book="maths-topics"]');
  assert.equal(await hash(page), '#home');
  assert.match(await page.locator('.shelf-info h2').textContent(), /Maths Topics/);
  await page.tap('[data-book="maths-topics"]');
  await until(async () => (await hash(page)) === '#maths/topics', 'the book to open');
  for (const h of ['#home', '#maths', '#maths/papers', '#maths/papers/maths-2025-p2', '#maths/topics/m-diff-rules', '#maths/textbook', '#maths/practice/maths-2025-p2/3', '#notes', '#tracker', '#failed', '#sketch']) {
    await go(page, h);
    assert.ok(await noSideways(page), `${h} fits the width`);
  }
});

await test('question page on a phone: the whole question fits its card in every subject, also in full screen, and pressing it opens a bigger copy', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page) => {
  const fits = () => page.evaluate(() => {
    const card = document.querySelector('.q-card');
    const [c, p] = [card, card.querySelector('.q-canvas')].map((el) => el.getBoundingClientRect());
    return card.scrollWidth <= card.clientWidth && p.left >= c.left && p.right <= c.right && p.width > c.width * 0.9;
  });
  for (const width of [320, 390, 640]) {
    await page.setViewportSize({ width, height: 844 });
    for (const h of ['#mechanics/practice/mechanics-2026/5', '#mechanics/practice/mechanics-2026/13', '#maths/practice/maths-2025-p2/3', '#physics/practice/physics-2025/3']) {
      await go(page, h);
      await page.waitForSelector('.q-card .q-canvas');
      assert.ok(await fits(), `${h} fits at ${width}px`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.tap('.q-card .q-picture-btn');
  const small = (await page.locator('.q-card .q-canvas').boundingBox()).width;
  assert.ok((await page.locator('.q-zoom-canvas').boundingBox()).width > small * 1.5, 'the enlarged copy is bigger');
  await page.locator('.q-zoom-head button').tap();
  await page.locator('.ink-bar [data-action="fullscreen"]').tap();
  await page.waitForSelector('.q-work.is-full');
  assert.ok(await fits(), 'fits in full screen');
});

await test('search: finds topics, papers and questions, and Enter opens the chosen one', {}, async (page) => {
  await page.fill('.top-search-input', 'partial fractions');
  assert.match(await page.locator('.top-hit').first().textContent(), /Topic.*Partial fractions/);
  assert.ok((await page.locator('.top-hit', { hasText: 'question' }).count()) > 0);
  await page.fill('.top-search-input', '2025 paper 2');
  await page.keyboard.press('Enter');
  await until(async () => (await hash(page)) === '#maths/papers/maths-2025-p2', 'the paper page');
  await page.fill('.top-search-input', '<img src=x onerror=1>');
  assert.match(await page.locator('.top-search-list').textContent(), /Nothing matches/);
});

await test('sidebar: a subject unfolds to its topics, and the sidebar can be hidden, stays hidden, and comes back', {}, async (page) => {
  await page.click('.side-toggle[aria-controls="tree-physics"]');
  assert.equal(await page.locator('#tree-physics .side-link').count(), 21); // Past Papers, Past Paper Style Questions and the 19 topics
  await page.click('#side-hide');
  assert.equal(await page.locator('.site-header').isVisible(), false);
  await page.reload();
  await page.waitForSelector('.dash');
  assert.equal(await page.locator('.site-header').isVisible(), false);
  await page.click('.side-show');
  assert.equal(await page.locator('.site-header').isVisible(), true);
});

await test('every paper has a name of its own within its subject', {}, async (page) => {
  for (const s of ['maths', 'physics', 'mechanics']) {
    await go(page, `#${s}/papers`);
    const names = await page.$$eval('.set-card', (a) => a.map((x) => x.querySelector('.topic-name').textContent + x.querySelector('.ring-note').textContent));
    const twice = names.filter((n, i) => names.indexOf(n) !== i);
    assert.deepEqual(twice, [], `${s}: two cards read the same`);
  }
});

await test('question page: marks go to the done ticks and the Failed list, pressing again takes one off, and the home page counts them', {}, async (page) => {
  await go(page, '#maths/papers/maths-2025-p2');
  await page.click('.row-card >> nth=2');
  assert.equal(await hash(page), '#maths/practice/maths-2025-p2/3');
  assert.match(await page.locator('.q-head h1').textContent(), /Question 3 of 18/);
  const mark = (k) => page.click(`.q-mark.is-${k}`);
  const saved = () => page.evaluate(() => { const all = Object.keys(localStorage).map((k) => localStorage.getItem(k)).join(''); return { failed: /"maths-2025-p2__3":\{"paperId"/.test(all), done: /"maths-2025-p2__3":\{"done":true/.test(all) }; });
  await mark('c'); assert.deepEqual(await saved(), { failed: false, done: true });
  await mark('w'); assert.deepEqual(await saved(), { failed: true, done: true });
  await mark('r'); assert.deepEqual(await saved(), { failed: true, done: false });
  await mark('r'); assert.deepEqual(await saved(), { failed: false, done: false });
  await page.keyboard.press('w');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('c');
  assert.match(await page.locator('.q-side-head').textContent(), /2 of 18 marked/);
  await go(page, '#home');
  assert.deepEqual(await page.$$eval('.stat-tile strong', (a) => a.map((x) => x.textContent)), ['2', '50%', '1', '1']);
  assert.match(await page.locator('.work-list').textContent(), /Partial fractions/);
  assert.match(await page.locator('.side-continue').textContent(), /2025 Paper 2/);
  await page.click('.side-continue');
  assert.equal(await hash(page), '#maths/practice/maths-2025-p2/4', 'Continue goes back to the question that was open');
});

// Opens the home page as it was on `day`, with these questions marked today and these marked before, each as [paper id, question number].
async function homeOn(page, day, { today = [], before = [] } = {}) {
  await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
  await page.evaluate(([d, now, old]) => {
    const key = ([id, n]) => `${id}__${n}`;
    localStorage.setItem('ah-progress-v1', JSON.stringify({ tracker: Object.fromEntries([...now, ...old].map((x) => [key(x), { done: true, mark: null }])), failed: {} }));
    localStorage.setItem('ah-activity-v1', JSON.stringify({ days: { [d]: now.length }, today: d, keys: now.map(key) }));
  }, [day, today, before]);
  await page.reload();
  await page.waitForSelector('.today-card');
}
const targets = (page) => page.$$eval('.today-list li', (a) => a.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));

await test('home: Today has a target for every subject, and a question counts only towards its own', {}, async (page) => {
  await homeOn(page, '2026-12-31');
  assert.deepEqual(await targets(page), ['Physics0 of 4', 'Maths0 of 4', 'Mechanics0 of 3']);
  assert.match(await page.locator('.today-card .pill').textContent(), /^11 to go$/);
  // Two from past papers, one Past Paper Style question, a page of an Extra Questions PDF, and one from the day before.
  await homeOn(page, '2026-12-31', { today: [['maths-2025-p2', 1], ['maths-2025-p2', 2], ['style-m-proof', 1], ['extra-homework-4-projectiles-q', 1]], before: [['physics-2025', 1]] });
  assert.deepEqual(await targets(page), ['Physics0 of 4', 'Maths3 of 4', 'Mechanics1 of 3']);
  assert.match(await page.locator('.dash-sub').textContent(), /^Today: Physics 0 of 4, Maths 3 of 4, Mechanics 1 of 3$/);
  assert.match(await page.locator('.today-card .pill').textContent(), /^7 to go$/);
});

await test('home: extra questions in one subject do not make up for another, and Today is on track only when every target is met', {}, async (page) => {
  const some = (id, n) => Array.from({ length: n }, (_, i) => [id, i + 1]);
  await homeOn(page, '2026-12-31', { today: some('maths-2025-p2', 9) });
  assert.deepEqual(await targets(page), ['Physics0 of 4', 'Maths9 of 4, done', 'Mechanics0 of 3']);
  assert.match(await page.locator('.today-card .pill').textContent(), /^7 to go$/);
  await homeOn(page, '2026-12-31', { today: [...some('maths-2025-p2', 4), ...some('physics-2025', 4), ...some('mechanics-2025', 3)] });
  assert.match(await page.locator('.today-card .pill').textContent(), /^On track$/);
  assert.match(await page.locator('.dash-sub').textContent(), /^Today: 11 questions done$/);
});

await test('home: a subject leaves Today when its exam has passed, and the box still counts once all three have', {}, async (page) => {
  await homeOn(page, '2027-05-20', { today: [['maths-2025-p2', 1]] });
  assert.deepEqual((await targets(page)).map((x) => x.replace(/\d.*/, '')), ['Mechanics']);
  await homeOn(page, '2027-06-01', { today: [['maths-2025-p2', 1]] });
  assert.deepEqual(await targets(page), []);
  assert.match(await page.locator('.today-card').textContent(), /1 question today/);
});

await test('home on a phone: the three targets fit', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page) => {
  await homeOn(page, '2026-12-31');
  assert.equal((await targets(page)).length, 3);
  assert.ok(await noSideways(page));
});

await test('question page: working is kept for its own question, survives a reload, and can be undone and cleared', {}, async (page) => {
  await go(page, '#physics/practice/physics-2024/1');
  await scribble(page);
  assert.ok(await inked(page));
  await page.click('.q-bar .btn.go'); // straight on, before the half-second save
  await page.waitForFunction(() => /Saves/.test(document.querySelector('.ink-saved').textContent));
  assert.equal(await inked(page), false, 'the next question starts clean');
  await page.reload();
  await page.waitForSelector('.dash');
  await go(page, '#physics/practice/physics-2024/1');
  await until(() => inked(page), 'the working to come back');
  await page.click('[aria-label="Undo"]');
  assert.equal(await inked(page), false);
  await page.click('[aria-label="Redo"]');
  assert.ok(await inked(page));
  await page.click('[aria-label^="Clear the writing"]');
  assert.equal(await inked(page), false);
  await page.keyboard.press('Control+z');
  assert.ok(await inked(page));
});

await test('question page: Show answer brings the marking instructions, and moving on hides them; typing a note marks nothing', {}, async (page) => {
  await go(page, '#maths/practice/maths-2025-p2/3');
  await page.keyboard.press('a');
  await page.waitForSelector('.q-answer .q-canvas');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('.q-answer').isVisible(), false);
  await page.click('.q-mark:has-text("Note")');
  await page.keyboard.type('cwr a');
  assert.equal(await page.locator('.ink-note').inputValue(), 'cwr a');
  assert.equal(await page.locator('.q-mark[aria-pressed="true"]').count(), 0);
});

await test('question page: with a stylus in use a finger scrolls the page instead of drawing', { hasTouch: true }, async (page) => {
  await go(page, '#maths/practice/maths-2025-p2/3');
  await page.waitForFunction(() => /Saves/.test(document.querySelector('.ink-saved').textContent));
  const fire = (type, pointerType, pts) => page.evaluate(([t, pt, list]) => {
    const c = document.querySelector('.ink-canvas'); const r = c.getBoundingClientRect(); c.setPointerCapture = () => {};
    const send = (name, [x, y]) => c.dispatchEvent(new PointerEvent(name, { bubbles: true, cancelable: true, pointerId: 9, pointerType: pt, button: name === 'pointermove' ? -1 : 0, clientX: r.left + x, clientY: r.top + y }));
    send('pointerdown', list[0]); for (const p of list.slice(1)) send('pointermove', p); send('pointerup', list[list.length - 1]);
  }, [type, pointerType, pts]);
  await fire('draw', 'pen', [[40, 40], [90, 80]]);
  assert.ok(await inked(page));
  assert.equal(await page.locator('[aria-label="Draw with a finger"]').getAttribute('aria-pressed'), 'false');
  await page.click('[aria-label="Undo"]');
  await fire('draw', 'touch', [[40, 140], [60, 60]]);
  assert.equal(await inked(page), false);
});

await test('addresses: a question number past the end, an unknown paper and Back all land somewhere sensible', {}, async (page) => {
  await go(page, '#maths/practice/maths-2025-p2/99');
  assert.match(await page.locator('.q-head h1').textContent(), /Question 18 of 18/);
  await go(page, '#maths/practice/not-a-paper');
  assert.equal(await page.locator('.hub-card').count() > 5, true);
  await go(page, '#maths/papers/physics-2024');
  assert.equal(await page.locator('.set-card').count(), 35);
  await page.click('.set-card >> nth=0');
  await page.waitForSelector('.row-card');
  await page.goBack();
  await page.waitForSelector('.set-card');
});

await browser.close();
await site.close();
console.log(`\n${passed} checks passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
