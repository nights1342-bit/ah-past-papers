// Extra Questions in a real browser (headless Chromium): the card on a subject's page, the page of categories, a category's list of PDFs, and
// the reader that opens one of them inside the site: the browser's own viewer where it has one, page by page (PDF.js) where it does not
// (tablets, phones), never through Google's viewer. Also that none of it leaks into the topic finder. Needs Playwright (npm i playwright,
// or the Claude Code on the web image). Run with:  node tests/browser/extra-ui.mjs
// Skips with a message when Playwright is not installed. A real tablet is not covered: the touch checks use Chromium's touch emulation.
import assert from 'node:assert/strict';
import { counter } from '../_sections.mjs';
import { playwright, serveSite, fakeAccounts, openSite, until } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('Playwright is not installed: browser checks skipped.'); process.exit(0); }

const { test: runTest, done } = counter();
const test = (name, fn) => (process.env.ONLY && !name.includes(process.env.ONLY) ? undefined : runTest(name, fn));
const site = await serveSite();
const browser = await pw.chromium.launch();
const fake = fakeAccounts();

const OPEN = { goToNotes: false };
const go = async (page, hash) => { await page.evaluate((h) => { window.location.hash = h; }, hash); await page.waitForFunction((h) => window.location.hash === h, hash); };
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const texts = (page, sel) => page.$$eval(sel, (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
const DIFF_QA = 'extra/maths/differentiation/basic-differentiation-qa.pdf'; // 31 pages, a PDF locked against copying (it still opens)
const INK_PIXELS = (canvas) => { const c = canvas.getContext('2d'); const d = c.getImageData(0, 0, canvas.width, canvas.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) n++; return n; };

// The cards of a category, and the way into one PDF's page.
const cardsOf = (page) => page.$$eval('.set-groups a.set-card', (as) => as.map((a) => ({ href: a.getAttribute('href'), name: a.querySelector('.topic-name').textContent.trim(), mid: a.querySelector('.mini-ring').textContent.trim(), done: a.querySelector('.topic-meta').textContent.trim(), note: a.querySelector('.ring-note').textContent.trim(), cover: a.querySelector('img.set-thumb').getAttribute('src') })));
const openPdfPage = async (page, hash) => { await go(page, hash); await page.waitForSelector('.paper-detail button[data-url]'); return page.locator('.paper-detail button[data-url]').first(); };

try {
  await test('the Extra Questions card on a subject\'s page counts the PDFs and the categories, for all three subjects', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await go(s.page, '#maths');
    await s.page.waitForSelector('.hub-grid');
    const card = s.page.locator('a.hub-card[href="#maths/extra"]');
    assert.ok(!(await card.getAttribute('class')).includes('is-soon'), 'Maths has extra questions, so the card is not marked as coming soon');
    assert.equal((await card.locator('.hub-meta').textContent()).trim(), '117 PDFs in 16 categories');
    await go(s.page, '#physics');
    await s.page.waitForSelector('.hub-grid');
    const phys = s.page.locator('a.hub-card[href="#physics/extra"]');
    assert.ok(!(await phys.getAttribute('class')).includes('is-soon'), 'Physics has extra questions too');
    assert.equal((await phys.locator('.hub-meta').textContent()).trim(), '30 PDFs in 13 categories');
    await go(s.page, '#mechanics');
    await s.page.waitForSelector('.hub-grid');
    const mech = s.page.locator('a.hub-card[href="#mechanics/extra"]');
    assert.ok(!(await mech.getAttribute('class')).includes('is-soon'), 'Mechanics has extra questions too, so its card is no longer marked as coming soon');
    assert.equal((await mech.locator('.hub-meta').textContent()).trim(), '41 PDFs in 9 categories');
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('the page of categories groups them under the course units, a card for each, with how many PDFs it holds', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await go(s.page, '#maths/extra');
    await s.page.waitForSelector('.topic-grid');
    assert.deepEqual(await texts(s.page, 'h2.hub-label'), ['Calculus', 'Algebra, proof and number theory', 'Matrices, vectors and complex numbers', 'Mixed questions and practice papers']);
    const cards = await s.page.$$eval('a.topic-card', (as) => as.map((a) => ({ href: a.getAttribute('href'), name: a.querySelector('.topic-name').textContent.trim(), meta: a.querySelector('.topic-meta').textContent.trim() })));
    assert.equal(cards.length, 16);
    assert.deepEqual(cards[0], { href: '#maths/extra/differentiation', name: 'Differentiation', meta: '9 PDFs' });
    assert.deepEqual(cards.find((c) => c.name === 'Maclaurin expansion'), { href: '#maths/extra/maclaurin-expansion', name: 'Maclaurin expansion', meta: '4 PDFs' });
    assert.deepEqual(cards.find((c) => c.name === 'Prelim mock papers'), { href: '#maths/extra/prelim-mock-papers', name: 'Prelim mock papers', meta: '2 PDFs' });
    assert.equal(cards.reduce((n, c) => n + Number(/^(\d+) PDFs?$/.exec(c.meta)[1]), 0), 117, 'the cards add up to every PDF');
    const intro = await s.page.locator('.extra-intro').textContent();
    assert.match(intro, /^\s*Extra practice questions as PDFs\./);
    assert.match(intro, /separate from Questions by Topic/);
    assert.ok(!/not from past papers/.test(intro), 'some of the physics homework is past paper homework, so the page does not say that');
    assert.deepEqual(await texts(s.page, '.crumbs a, .crumbs [aria-current]'), ['Home', 'Maths', 'Extra Questions']);
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('a category shows its PDFs as cards like the past papers, with worked solutions on the page of their questions, and an address that can be shared', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await go(s.page, '#maths/extra');
    await s.page.locator('a.topic-card', { hasText: 'Differentiation' }).first().click();
    await s.page.waitForSelector('.set-groups');
    assert.equal(await s.page.evaluate(() => window.location.hash), '#maths/extra/differentiation');
    assert.equal((await texts(s.page, 'h1'))[0], 'Differentiation');
    assert.deepEqual(await texts(s.page, '.crumbs a, .crumbs [aria-current]'), ['Home', 'Maths', 'Extra Questions', 'Differentiation']);
    const cards = await cardsOf(s.page);
    assert.equal(cards.length, 7, 'nine PDFs, two of them the solutions to others');
    assert.deepEqual(cards[0], { href: '#maths/extra/extra-basic-differentiation-qa', name: 'Basic differentiation', mid: '1', done: '0/7 pages done', note: 'Questions with worked solutions', cover: 'covers/extra/basic-differentiation-qa.jpg' });
    for (const c of cards) assert.equal((await s.page.request.get(`${site.url}/${c.cover}`)).status(), 200, `${c.cover} is served`);
    // the way back, and the browser's own Back
    await s.page.locator('a.top-back').click();
    await s.page.waitForSelector('.topic-grid');
    assert.equal(await s.page.evaluate(() => window.location.hash), '#maths/extra');
    await s.page.goBack();
    await s.page.waitForSelector('.set-groups');
    // a category that does not exist shows the page of categories, not an error
    await go(s.page, '#maths/extra/nope');
    await s.page.waitForSelector('.topic-grid');
    assert.equal((await s.page.$$('a.topic-card')).length, 16);
    await go(s.page, '#mechanics/extra/differentiation');
    await s.page.waitForSelector('.topic-grid');
    assert.equal((await s.page.$$('a.topic-card')).length, 9, 'mechanics has no category of that name, so its page of categories shows');
    await go(s.page, '#physics/extra/differentiation');
    await s.page.waitForSelector('.topic-grid');
    assert.equal((await s.page.$$('a.topic-card')).length, 13, 'physics has no category of that name, so its page of categories shows');
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('the Physics page of categories: course units as headings, a card for each topic, the homework next to its solutions, and a PDF that opens with the physics formula sheet', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await go(s.page, '#physics/extra');
    await s.page.waitForSelector('.topic-grid');
    assert.deepEqual(await texts(s.page, 'h2.hub-label'), ['Rotational motion and astrophysics', 'Quanta and waves', 'Electromagnetism', 'Booklets and revision']);
    const cards = await s.page.$$eval('a.topic-card', (as) => as.map((a) => ({ href: a.getAttribute('href'), name: a.querySelector('.topic-name').textContent.trim(), meta: a.querySelector('.topic-meta').textContent.trim() })));
    assert.equal(cards.length, 13);
    assert.deepEqual(cards[0], { href: '#physics/extra/gravitation', name: 'Gravitation', meta: '2 PDFs' });
    assert.deepEqual(cards.find((c) => c.name === 'Tutorial and homework booklets'), { href: '#physics/extra/booklets', name: 'Tutorial and homework booklets', meta: '5 PDFs' });
    assert.equal(cards.reduce((n, c) => n + Number(/^(\d+) PDFs?$/.exec(c.meta)[1]), 0), 30, 'the cards add up to every PDF');
    assert.deepEqual(await texts(s.page, '.crumbs a, .crumbs [aria-current]'), ['Home', 'Physics', 'Extra Questions']);
    assert.match(await s.page.locator('.site-footer').textContent(), /Extra Questions\. The PDFs under Extra Questions are not produced by Qualifications Scotland\. Each one is the work of its own author\./, 'the footer credits the authors');
    await s.page.locator('a.topic-card', { hasText: 'Gravitation' }).click();
    await s.page.waitForSelector('.set-groups');
    assert.equal(await s.page.evaluate(() => window.location.hash), '#physics/extra/gravitation');
    const cards2 = await cardsOf(s.page);
    assert.deepEqual(cards2.map((c) => [c.name, c.mid, c.note]), [['Homework 4: gravitation (2023)', '4', 'Questions with marking instructions']], 'one card, with the number of the homework');
    await s.page.locator('.set-groups a.set-card').click();
    await s.page.waitForSelector('.paper-detail');
    assert.deepEqual(await texts(s.page, '.paper-detail .links button'), ['Questions', 'Marking instructions']);
    for (const u of await s.page.$$eval('.paper-detail button[data-url]', (els) => els.map((e) => e.getAttribute('data-url')))) assert.equal((await s.page.request.get(u)).status(), 200, `${u} is served`);
    await s.page.locator('.paper-detail button[data-url]').first().click();
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    await dlg.waitFor();
    assert.equal((await dlg.locator('.reader-host').textContent()).trim(), 'Physics · Gravitation · Questions only');
    assert.ok(await dlg.locator('button.formulae-open').isVisible(), 'the physics formula sheet is at hand');
    assert.ok((await dlg.locator('iframe.reader-frame').getAttribute('src')).includes('extra/physics/gravitation/'), 'the frame shows the PDF itself');
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('the Mechanics page of categories: the course units as headings, the question bank and the mixed homework last, and a PDF that opens with the mechanics formula sheet', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await go(s.page, '#mechanics/extra');
    await s.page.waitForSelector('.topic-grid');
    assert.deepEqual(await texts(s.page, 'h2.hub-label'), ['Forces, energy and momentum', 'Straight line, periodic and parabolic motion', 'Mathematical techniques for mechanics', 'Question bank and mixed homework']);
    const cards = await s.page.$$eval('a.topic-card', (as) => as.map((a) => ({ href: a.getAttribute('href'), name: a.querySelector('.topic-name').textContent.trim(), meta: a.querySelector('.topic-meta').textContent.trim() })));
    assert.equal(cards.length, 9);
    assert.deepEqual(cards[0], { href: '#mechanics/extra/friction-and-inclined-planes', name: 'Friction and inclined planes', meta: '2 PDFs' });
    assert.deepEqual(cards.find((c) => c.name === 'Motion in a line, relative motion and projectiles'), { href: '#mechanics/extra/motion-and-projectiles', name: 'Motion in a line, relative motion and projectiles', meta: '10 PDFs' });
    assert.deepEqual(cards.find((c) => c.name === 'Mechanics question bank'), { href: '#mechanics/extra/question-bank', name: 'Mechanics question bank', meta: '6 PDFs' });
    assert.deepEqual(cards.find((c) => c.name === 'Mixed homework'), { href: '#mechanics/extra/mixed-homework', name: 'Mixed homework', meta: '7 PDFs' });
    assert.equal(cards.reduce((n, c) => n + Number(/^(\d+) PDFs?$/.exec(c.meta)[1]), 0), 41, 'the cards add up to every PDF');
    assert.deepEqual(await texts(s.page, '.crumbs a, .crumbs [aria-current]'), ['Home', 'Mechanics', 'Extra Questions']);
    await s.page.locator('a.topic-card', { hasText: 'Mechanics question bank' }).click();
    await s.page.waitForSelector('.set-groups');
    assert.equal(await s.page.evaluate(() => window.location.hash), '#mechanics/extra/question-bank');
    const bank = await cardsOf(s.page);
    assert.deepEqual(bank.map((c) => c.note), ['Questions with answers', ...Array(5).fill('Worked solutions')]);
    assert.deepEqual(await texts(s.page, '.set-groups h2'), ['Questions', 'Worked solutions']);
    assert.equal(bank[1].done, '13 pages', 'solutions on their own have nothing to mark');
    await openPdfPage(s.page, bank[1].href);
    assert.equal(await s.page.locator('.row-card, .hero-action').count(), 0, 'so there is only the PDF to open');
    await (await openPdfPage(s.page, bank[0].href)).click();
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    await dlg.waitFor();
    assert.equal((await dlg.locator('.reader-host').textContent()).trim(), 'Mechanics · Mechanics question bank · Questions with answers');
    assert.ok(await dlg.locator('button.formulae-open').isVisible(), 'the mechanics formula sheet is at hand');
    assert.ok((await dlg.locator('iframe.reader-frame').getAttribute('src')).includes('extra/mechanics/question-bank/'), 'the frame shows the PDF itself');
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('the Clelland prelim mock papers say they come with answers, and open from the renamed files', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await go(s.page, '#maths/extra/prelim-mock-papers');
    await s.page.waitForSelector('.set-groups');
    const cards = await cardsOf(s.page);
    assert.deepEqual(cards.map((c) => [c.name, c.note]), [['Prelim mock 2026–27, paper 1 (non-calculator)', 'Questions with answers'], ['Prelim mock 2026–27, paper 2 (calculator)', 'Questions with answers']]);
    for (const c of cards) assert.equal((await s.page.request.get(await (await openPdfPage(s.page, c.href)).getAttribute('data-url'))).status(), 200, `${c.name} is served`);
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('a PDF is worked through page by page like a past paper: the page, its answers, a mark that shows on its card, and Page view', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    await openPdfPage(s.page, '#mechanics/extra/extra-homework-4-projectiles-q');
    assert.deepEqual(await texts(s.page, '.crumbs a, .crumbs [aria-current]'), ['Home', 'Mechanics', 'Extra Questions', 'Motion in a line, relative motion and projectiles', 'Homework 4: projectiles']);
    assert.deepEqual(await texts(s.page, '.row-card strong'), ['Page 1', 'Page 2']);
    await s.page.locator('.hero-action a').click();
    await s.page.waitForSelector('.q-card canvas.q-canvas');
    assert.equal(await s.page.evaluate(() => window.location.hash), '#mechanics/practice/extra-homework-4-projectiles-q/1');
    assert.equal(await s.page.locator('.q-near a').count(), 5, 'the other homework of the category is beside it');
    await s.page.locator('.q-show').click();
    await s.page.waitForSelector('.q-answer canvas');
    assert.match(await s.page.locator('.q-answer').textContent(), /From the PDF of worked solutions/);
    await s.page.locator('.q-mark.is-c').click();
    await s.page.locator('.seg button', { hasText: 'Page view' }).click();
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    await dlg.waitFor();
    assert.ok((await dlg.locator('iframe.reader-frame').getAttribute('src')).includes('homework-4-projectiles-q.pdf'));
    await dlg.locator('.reader-head button', { hasText: 'Back to the site' }).click();
    await s.page.locator('.q-bar .btn.go').click();
    await s.page.locator('.q-bar .btn.go', { hasText: 'Finish' }).click();
    await s.page.waitForSelector('.paper-detail');
    assert.deepEqual(await texts(s.page, '.row-card .pill, .row-card .row-none'), ['Correct', 'Not done']);
    await s.page.locator('a.top-back').click();
    await s.page.waitForSelector('.set-groups');
    assert.equal((await cardsOf(s.page))[3].done, '1/2 pages done');
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('a PDF opens inside the site in the browser\'s own viewer, never through Google, with the formula sheet at hand, and can be read page by page instead', async () => {
    const s = await openSite(browser, site, fake, OPEN); // the browser says it can show a PDF in a frame
    const asked = [];
    s.page.on('request', (r) => asked.push(r.url()));
    const open = await openPdfPage(s.page, '#maths/extra/extra-basic-differentiation-qa');
    await open.click();
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    await dlg.waitFor();
    assert.equal((await dlg.locator('.reader-title strong').textContent()).trim(), 'Basic differentiation');
    assert.equal((await dlg.locator('.reader-host').textContent()).trim(), 'Maths · Differentiation · Questions with answers');
    assert.ok(await dlg.locator('button.formulae-open').isVisible(), 'the formula sheet button is there, as on a past paper');
    const frame = dlg.locator('iframe.reader-frame');
    assert.ok((await frame.getAttribute('src')).endsWith(`${DIFF_QA}#view=FitH`), 'the frame shows the PDF itself');
    assert.equal(await frame.getAttribute('sandbox'), null, 'the browser\'s PDF viewer will not run in a sandboxed frame');
    assert.ok(!asked.some((u) => /google/.test(u)), 'nothing was asked of Google');
    const toggle = dlg.locator('.reader-bar button', { hasText: 'Read page by page' });
    assert.ok(await toggle.isVisible());
    assert.equal((await dlg.locator('.reader-bar a[data-newtab]').getAttribute('href')).replace(/^https?:\/\/[^/]+\//, ''), DIFF_QA);
    await toggle.click();
    await dlg.locator('.pdf-reader-page').waitFor();
    assert.equal((await dlg.locator('.pdf-reader-page').textContent()).trim(), 'Page 1 of 31');
    assert.equal(await dlg.locator('iframe.reader-frame').count(), 0, 'the frame is gone');
    await until(() => dlg.locator('.pdf-page canvas').count().then((n) => n >= 1), 'the first page to be drawn');
    await dlg.locator('.reader-bar button', { hasText: 'Use the browser’s PDF viewer' }).click();
    await dlg.locator('iframe.reader-frame').waitFor();
    assert.equal(await dlg.locator('.pdf-reader').count(), 0, 'and the page-by-page reader is gone');
    await dlg.locator('.reader-head button', { hasText: 'Back to the site' }).click();
    await until(() => dlg.count().then((n) => n === 0), 'the reader to close');
    assert.equal(await s.page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-url')), await open.getAttribute('data-url'), 'focus returns to the button that opened it');
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('where the browser cannot show a PDF in a page, it opens page by page, drawn from the file itself: a page is on screen, zoom works, no other site is asked', async () => {
    const s = await openSite(browser, site, fake, { ...OPEN, pdfViewer: false });
    const asked = [];
    s.page.on('request', (r) => asked.push(r.url()));
    await (await openPdfPage(s.page, '#maths/extra/extra-binomial-theorem-practice-qa')).click();
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    await dlg.locator('.pdf-reader-page').waitFor();
    assert.match((await dlg.locator('.pdf-reader-page').textContent()).trim(), /^Page 1 of \d+$/);
    await until(() => dlg.locator('.pdf-page canvas').count().then((n) => n >= 1), 'the first page to be drawn');
    const ink = await dlg.locator('.pdf-page canvas').first().evaluate(INK_PIXELS);
    assert.ok(ink > 500, `the page has writing on it (${ink} dark pixels)`);
    assert.ok(await dlg.locator('button.formulae-open').isVisible());
    assert.equal(await dlg.locator('.reader-bar button', { hasText: /browser’s PDF viewer/ }).isVisible(), false, 'no switch to a viewer the browser does not have');
    await dlg.locator('button[data-action="pdf-zoom-in"]').click();
    assert.equal((await dlg.locator('.pdf-reader-zoom').textContent()).trim(), '150%');
    assert.ok(!asked.some((u) => /google|sqa\.org/.test(u)), 'nothing was asked of another site');
    assert.ok(asked.some((u) => u.includes('/extra/maths/binomial-theorem/')), 'the PDF came from this site');
    await s.page.keyboard.press('Escape');
    await until(() => dlg.count().then((n) => n === 0), 'Escape to close the reader');
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('on a tablet it reads page by page and scrolls with the finger: the page number follows, the formula sheet opens over it', async () => {
    const s = await openSite(browser, site, fake, { ...OPEN, pdfViewer: false, hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 } });
    const asked = [];
    s.page.on('request', (r) => asked.push(r.url()));
    await (await openPdfPage(s.page, '#maths/extra/extra-basic-differentiation-qa')).tap();
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    await dlg.locator('.pdf-reader-page').waitFor();
    await until(() => dlg.locator('.pdf-page canvas').count().then((n) => n >= 1), 'the first page to be drawn');
    assert.equal(await dlg.locator('iframe').count(), 0, 'no frame at all: nothing for the tablet to turn into a download');
    const box = await dlg.locator('.pdf-reader-scroll').boundingBox();
    const stage = await dlg.locator('.reader-stage').boundingBox();
    assert.ok(box.height > stage.height * 0.8, `the pages use the room the reader has (${Math.round(box.height)} of ${Math.round(stage.height)})`);
    await dlg.locator('.pdf-reader-scroll').evaluate((el) => { el.scrollTop = el.scrollHeight * 0.5; });
    await until(async () => { const n = Number(/Page (\d+) of/.exec(await dlg.locator('.pdf-reader-page').textContent())[1]); return n >= 10 && n <= 22; }, 'the page number to follow the scrolling');
    await until(() => dlg.locator('.pdf-page canvas').count().then((n) => n >= 1 && n <= 8), 'only a few pages to be kept drawn');
    assert.ok(!asked.some((u) => /google/.test(u)), 'nothing was asked of Google for the PDF');
    await dlg.locator('button.formulae-open').tap();
    await dlg.locator('section.formula-view:not([hidden])').waitFor();
    await until(() => dlg.locator('.formula-view .pdf-page canvas').count().then((n) => n >= 1), 'the formula sheet to be drawn page by page as well');
    assert.ok(!asked.some((u) => /google/.test(u)), 'nothing was asked of Google for the formula sheet either');
    assert.deepEqual(s.errors, []);
    await s.close();
  });

  await test('a PDF that cannot be fetched says so and offers to try again, then opens once it can be', async () => {
    const s = await openSite(browser, site, fake, { ...OPEN, pdfViewer: false });
    let blocked = true;
    await s.page.route('**/extra/maths/vectors/*', (route) => (blocked ? route.fulfill({ status: 404, body: 'gone' }) : route.continue()));
    await (await openPdfPage(s.page, '#maths/extra/extra-vectors-qa')).click();
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    await dlg.locator('.reader-panel:not([hidden])').waitFor();
    assert.match(await dlg.locator('.reader-panel h2').textContent(), /could not be opened/);
    assert.equal(await dlg.locator('.pdf-reader-page').count(), 0);
    blocked = false;
    await dlg.locator('.reader-panel button', { hasText: 'Try again' }).click();
    await dlg.locator('.pdf-reader-page').waitFor();
    assert.match((await dlg.locator('.pdf-reader-page').textContent()).trim(), /^Page 1 of \d+$/);
    assert.equal(await dlg.locator('.reader-panel:not([hidden])').count(), 0, 'the message is gone');
    await s.close();
  });

  await test('a PDF that is not a PDF says so instead of showing nothing', async () => {
    const s = await openSite(browser, site, fake, { ...OPEN, pdfViewer: false });
    await s.page.route('**/extra/maths/vectors/*', (route) => route.fulfill({ status: 200, contentType: 'application/pdf', body: 'this is not a PDF at all' }));
    await (await openPdfPage(s.page, '#maths/extra/extra-vectors-qa')).click();
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    await dlg.locator('.reader-panel:not([hidden])').waitFor();
    assert.match(await dlg.locator('.reader-panel p').first().textContent(), /not a valid PDF|damaged/);
    await s.close();
  });

  await test('other links keep working as before: an official paper still goes through the viewer on a tablet, not the new reader', async () => {
    const s = await openSite(browser, site, fake, { ...OPEN, pdfViewer: false, hasTouch: true, isMobile: true, viewport: { width: 820, height: 1180 } });
    await go(s.page, '#maths/info');
    await s.page.waitForSelector('button[data-url]');
    const url = await s.page.locator('button[data-url]').first().getAttribute('data-url');
    await s.page.evaluate(() => { document.querySelector('button[data-url]').click(); });
    const dlg = s.page.locator('dialog.reader-dialog[open]');
    await dlg.waitFor();
    assert.equal(await dlg.locator('.pdf-reader').count(), 0, `${url} does not use the page-by-page reader`);
    assert.equal(await dlg.locator('iframe.reader-frame').count(), 1);
    await s.close();
  });

  await test('none of it is in the topic finder, the worksheet maker or the topic pages', async () => {
    const s = await openSite(browser, site, fake, OPEN);
    for (const hash of ['#maths/topics', '#maths/topics/m-diff-rules', '#maths/topics/m-partial-fractions', '#maths/worksheet', '#maths/papers', '#maths/stats']) {
      await go(s.page, hash);
      await frames(s.page);
      assert.equal(await s.page.locator('[data-url*="/extra/"], a[href*="extra/maths"]').count(), 0, `${hash}: no extra PDF`);
    }
    for (const hash of ['#physics/topics', '#physics/worksheet', '#physics/papers', '#physics/stats']) {
      await go(s.page, hash);
      await frames(s.page);
      assert.equal(await s.page.locator('[data-url*="/extra/"], a[href*="extra/physics"]').count(), 0, `${hash}: no extra PDF`);
    }
    for (const hash of ['#mechanics/topics', '#mechanics/topics/k-momentum', '#mechanics/worksheet', '#mechanics/papers', '#mechanics/stats']) {
      await go(s.page, hash);
      await frames(s.page);
      assert.equal(await s.page.locator('[data-url*="/extra/"], a[href*="extra/mechanics"]').count(), 0, `${hash}: no extra PDF`);
    }
    await go(s.page, '#physics/topics');
    for (const c of await s.page.$$('a.topic-card')) assert.ok(!/PDF/.test(await c.textContent()), 'a physics topic card counts questions, not PDFs');
    await go(s.page, '#mechanics/topics');
    assert.equal((await s.page.$$('a.topic-card')).length, 20, 'the topic finder still has the twenty Mechanics topics');
    for (const c of await s.page.$$('a.topic-card')) assert.ok(!/PDF/.test(await c.textContent()), 'a mechanics topic card counts questions, not PDFs');
    await go(s.page, '#maths/topics');
    const cards = await s.page.$$('a.topic-card');
    assert.equal(cards.length, 21, 'the topic finder still has the twenty-one Maths topics');
    for (const c of cards) assert.ok(!/PDF/.test(await c.textContent()), 'a topic card counts questions, not PDFs');
    // typing a PDF's name into the topic page's search finds nothing from the extra questions
    await go(s.page, '#maths/topics/m-diff-rules');
    await s.page.fill('.filters input[type="search"]', 'Basic differentiation');
    await frames(s.page);
    assert.equal(await s.page.locator('[data-url*="/extra/"]').count(), 0);
    assert.deepEqual(s.errors, []);
    await s.close();
  });
} finally {
  await browser.close();
  await site.close();
}
done();
