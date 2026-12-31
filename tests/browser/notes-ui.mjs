// The Notes tab in a real browser (headless Chromium): typed notes, whiteboards, imports and organising, first with nobody logged in
// (everything stays in this browser) and then logged in against a stand-in for the account service (see harness.mjs).
// Needs Playwright (npm i playwright, or the Claude Code on the web image). Run with:  node tests/browser/notes-ui.mjs
// Skips with a message when Playwright is not installed. It checks what the page does; it does not replace trying the site on a phone,
// a tablet with a stylus and the real account service.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { counter } from '../_sections.mjs';
import { playwright, serveSite, fakeAccounts, openSite, openNotes, until } from './harness.mjs';
import { makePdf, paddingFor, PAGE_COLOURS } from './makepdf.mjs';

const pw = playwright();
if (!pw) { console.log('Playwright is not installed: browser checks skipped.'); process.exit(0); }

const { test: runTest, done } = counter();
// ONLY="large imports" node tests/browser/notes-ui.mjs runs just the checks whose name contains that text
const test = (name, fn) => (process.env.ONLY && !name.includes(process.env.ONLY) ? undefined : runTest(name, fn));
const site = await serveSite();
const browser = await pw.chromium.launch();
const fake = fakeAccounts();

const noErrors = (s) => assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');

// A picture made inside the page: a flat colour (small), or noise (big once it is a PNG).
async function makePicture(page, { width, height, noise = false, type = 'image/png' }) {
  const b64 = await page.evaluate(async ({ width, height, noise, type }) => {
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    const ctx = c.getContext('2d');
    if (noise) {
      const img = ctx.createImageData(width, height);
      let x = 12345;
      for (let i = 0; i < img.data.length; i++) { x = (x * 1103515245 + 12345) & 0x7fffffff; img.data[i] = i % 4 === 3 ? 255 : (x >> 16) & 255; }
      ctx.putImageData(img, 0, 0);
    } else { ctx.fillStyle = '#3366cc'; ctx.fillRect(0, 0, width, height); ctx.fillStyle = '#fff'; ctx.fillRect(width / 4, height / 4, width / 2, height / 2); }
    const blob = await new Promise((r) => c.toBlob(r, type, 0.95));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }, { width, height, noise, type });
  return Buffer.from(b64, 'base64');
}

const inkPixels = (page) => page.evaluate(async () => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // the board draws on the next frame
  const c = document.querySelector('.board-ink');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
  return n;
});
async function drag(page, from, to, steps = 12) {
  const box = await page.locator('.board-ink').boundingBox();
  await page.mouse.move(box.x + from[0], box.y + from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + to[0], box.y + to[1], { steps });
  await page.mouse.up();
}
const inkBounds = (page) => page.evaluate(async () => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const c = document.querySelector('.board-ink');
  const k = c.width / c.getBoundingClientRect().width;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 0) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  return { minX: minX / k, maxX: maxX / k, minY: minY / k, maxY: maxY / k };
});
// Where the ruler is on the overlay canvas, in CSS pixels from the board's top left.
const rulerBox = (page) => page.evaluate(async () => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const c = document.querySelector('.board-over');
  const k = c.width / c.getBoundingClientRect().width;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 0) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  return { minX: minX / k, maxX: maxX / k, minY: minY / k, maxY: maxY / k };
});
const tool = (page, name) => page.click(`[data-tool="${name}"]`);
const savedText = (page) => page.locator('.board-save').textContent();
const waitSaved = (page) => page.waitForFunction(() => document.querySelector('.board-save') && document.querySelector('.board-save').textContent === 'Saved.', null, { timeout: 8000 });
const deviceNotes = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ah-notes-device-v1') || '{"notes":[]}').notes);

try {
  // ---------------------------------------------------------------- not logged in
  await test('device: the Notes tab opens with the three ways to add a note, and says plainly that notes stay in this browser', async () => {
    const s = await openSite(browser, site, fake);
    try {
      for (const id of ['#note-new', '#note-new-board', '#note-import']) assert.equal(await s.page.locator(id).count(), 1, id);
      assert.match(await s.page.locator('.notes-status').textContent(), /this device only/i);
      assert.match(await s.page.locator('.notes-empty').textContent(), /No notes yet/);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('device: a typed note saves as you type, with subject, unit and category; formatting buttons and Preview work; a reload keeps it', async () => {
    const s = await openSite(browser, site, fake);
    try {
      const { page } = s;
      await page.click('#note-new');
      await page.fill('.notes-fields input[placeholder="Title"]', 'Integration by parts');
      await page.selectOption('.notes-fields select', 'maths');
      assert.ok((await page.locator('datalist option').evaluateAll((os) => os.map((o) => o.value))).includes('Calculus'), 'the course units are offered once a subject is chosen');
      await page.fill('input[list]:near(:text("Unit"))', 'Calculus');
      await page.fill('input[placeholder="e.g. Formulae, Homework"]', 'Formulae');
      await page.fill('textarea.notes-body', 'first line');
      await page.click('textarea.notes-body');
      await page.keyboard.press('Control+A');
      await page.click('[data-format="bold"]');
      assert.equal(await page.inputValue('textarea.notes-body'), '**first line**');
      await page.fill('textarea.notes-body', '# Rule\n\n∫u dv = uv − ∫v du\n\n- **u**: easy to differentiate\n- *dv*: easy to integrate\n\n<script>window.hacked = 1</script> [site](https://example.com) [bad](javascript:alert(1))');
      await page.click('[data-mode="preview"]');
      assert.equal(await page.locator('.notes-preview h3').textContent(), 'Rule');
      assert.equal(await page.locator('.notes-preview li strong').textContent(), 'u');
      assert.equal(await page.locator('.notes-preview li em').textContent(), 'dv');
      assert.equal(await page.locator('.notes-preview a').count(), 1, 'only the web link became a link');
      assert.equal(await page.locator('.notes-preview a').getAttribute('rel'), 'noopener noreferrer');
      assert.equal(await page.evaluate(() => window.hacked), undefined, 'nothing a note says runs');
      assert.match(await page.locator('.notes-preview').textContent(), /<script>window\.hacked = 1<\/script>/, 'the text is shown as text');
      await page.click('[data-mode="write"]');
      await page.waitForTimeout(500);
      const notes = await deviceNotes(page);
      assert.equal(notes.length, 1);
      assert.deepEqual([notes[0].kind, notes[0].subject, notes[0].unit, notes[0].category, notes[0].title], ['text', 'maths', 'Calculus', 'Formulae', 'Integration by parts']);
      await page.reload();
      await openNotes(page);
      assert.match(await page.locator('.note-item').first().textContent(), /Integration by parts/);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('device: a whiteboard draws with the mouse, undoes, redoes, and a reload brings the drawing back from this browser\'s file store', async () => {
    const s = await openSite(browser, site, fake);
    try {
      const { page } = s;
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      assert.equal(await inkPixels(page), 0, 'a new board is blank');
      await drag(page, [100, 100], [400, 200]);
      const one = await inkPixels(page);
      assert.ok(one > 200, `the pen leaves ink (${one})`);
      await drag(page, [100, 250], [400, 260]);
      const two = await inkPixels(page);
      assert.ok(two > one, 'a second stroke adds ink');
      await page.click('[data-action="undo"]');
      await page.waitForTimeout(100);
      assert.equal(await inkPixels(page), one, 'undo takes the last stroke back');
      await page.click('[data-action="redo"]');
      await page.waitForTimeout(100);
      assert.equal(await inkPixels(page), two, 'redo puts it back');
      await tool(page, 'er');
      await drag(page, [250, 60], [250, 300], 20);
      assert.ok(await inkPixels(page) < two, 'the eraser removes ink');
      await page.click('[data-action="undo"]');
      await page.fill('.notes-fields input[placeholder="Title"]', 'Free body diagram');
      await waitSaved(page);
      const notes = await deviceNotes(page);
      assert.equal(notes.length, 1);
      assert.equal(notes[0].kind, 'board');
      assert.match(notes[0].file.path, /^device\/.+\.json$/);
      assert.ok(notes[0].file.size > 50);
      await page.reload();
      await openNotes(page);
      await page.click('.note-item');
      await page.waitForSelector('.board-ink');
      await page.waitForFunction(() => { const c = document.querySelector('.board-ink'); return c && c.width > 0; });
      await page.waitForTimeout(300);
      assert.ok(await inkPixels(page) > one, 'the drawing is there after a reload');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('device: shapes show their length and angle; the ruler can be moved and turned; a line started on its edge comes out straight', async () => {
    const s = await openSite(browser, site, fake);
    try {
      const { page } = s;
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      await tool(page, 'shape');
      await page.selectOption('.board-bar select[aria-label="Shape"]', 'line');
      const box = await page.locator('.board-ink').boundingBox();
      await page.mouse.move(box.x + 100, box.y + 100);
      await page.mouse.down();
      await page.mouse.move(box.x + 300, box.y + 100, { steps: 5 });
      assert.match(await page.locator('.board-readout').textContent(), /Length \d+\.\d · Angle 0\.0°/);
      await page.mouse.up();
      const flat = await inkBounds(page);
      assert.ok(flat.maxY - flat.minY < 8 && flat.maxX - flat.minX > 190, 'a horizontal line');
      await page.click('[data-action="clear"]');
      assert.equal(await inkPixels(page), 0, 'clear empties the board');
      await page.click('[data-action="undo"]');
      assert.ok(await inkPixels(page) > 0, 'and undo brings it back');
      await page.click('[data-action="clear"]');
      await tool(page, 'ruler');
      assert.match(await page.locator('.board-hint').textContent(), /Ruler:/);
      const ruler = await rulerBox(page);
      const edge = ruler.minY + 1; // the ruler's upper edge
      await tool(page, 'pen');
      await drag(page, [ruler.minX + 80, edge + 2], [ruler.maxX - 120, edge + 70]);
      const snapped = await inkBounds(page);
      assert.ok(snapped.maxY - snapped.minY < 9, `drawn along the ruler it is straight (${snapped.maxY - snapped.minY}px tall)`);
      assert.ok(snapped.maxX - snapped.minX > ruler.maxX - ruler.minX - 260, 'and it runs the whole way');
      assert.match(await page.locator('.board-readout').textContent(), /Angle 0\.0°/);
      await page.click('[data-action="undo"]');
      await drag(page, [ruler.minX + 80, edge + 40], [ruler.maxX - 120, edge + 110]);
      const away = await inkBounds(page);
      assert.ok(away.maxY - away.minY > 40, 'a line that starts well away from the ruler is not pulled onto it');
      await page.click('[data-action="undo"]');
      await page.click('[data-action="hide-ruler"]');
      assert.equal(await page.locator('.board-hint').textContent(), '');
      await drag(page, [ruler.minX + 80, edge + 2], [ruler.maxX - 120, edge + 70]);
      const free = await inkBounds(page);
      assert.ok(free.maxY - free.minY > 40, 'without the ruler the same drag is a slanted line');
      await page.click('[data-action="undo"]');
      // turn the ruler by its round end, then move it by its body
      await tool(page, 'ruler');
      const again = await rulerBox(page);
      await drag(page, [again.maxX - 18, (again.minY + again.maxY) / 2], [again.maxX - 18, again.minY - 150], 10);
      const turned = await page.locator('.board-readout').textContent();
      assert.match(turned, /Ruler angle -?\d+\.\d°/);
      assert.doesNotMatch(turned, /angle 0\.0°/, 'the ruler turned');
      const rotated = await rulerBox(page);
      assert.ok(rotated.maxY - rotated.minY > again.maxY - again.minY + 100, 'and it is drawn turned');
      await drag(page, [(rotated.minX + rotated.maxX) / 2, (rotated.minY + rotated.maxY) / 2], [(rotated.minX + rotated.maxX) / 2 + 60, (rotated.minY + rotated.maxY) / 2 + 40], 6);
      const moved = await rulerBox(page);
      assert.ok(Math.abs(moved.minX - rotated.minX - 60) < 4, `dragging its body moves it (${moved.minX - rotated.minX}px across)`);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('device: one finger draws, two fingers scroll, and once a stylus has been seen a finger or a palm draws nothing', async () => {
    const s = await openSite(browser, site, fake, { hasTouch: true });
    try {
      const { page } = s;
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      const run = (steps) => page.evaluate((steps) => new Promise((resolve) => {
        const c = document.querySelector('.board-ink');
        const scroller = document.querySelector('.board-scroll');
        const r = c.getBoundingClientRect();
        const fire = (type, id, x, y, kind = 'touch') => c.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: kind, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
        const out = { scrollBefore: scroller.scrollTop };
        for (const [type, id, x, y, kind] of steps) fire(type, id, x, y, kind);
        out.scrolled = scroller.scrollTop - out.scrollBefore;
        out.message = document.querySelector('.notes-message').textContent;
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(out)));
      }), steps);
      assert.equal(await inkPixels(page), 0);
      await run([['pointerdown', 1, 100, 100], ['pointermove', 1, 200, 140], ['pointermove', 1, 300, 150], ['pointerup', 1, 300, 150]]);
      const withFinger = await inkPixels(page);
      assert.ok(withFinger > 100, `one finger draws (${withFinger})`);
      const two = await run([['pointerdown', 2, 100, 400], ['pointerdown', 3, 200, 400], ['pointermove', 2, 100, 300], ['pointermove', 3, 200, 300], ['pointerup', 2, 100, 300], ['pointerup', 3, 200, 300]]);
      assert.ok(two.scrolled > 50, `two fingers scroll the board (${two.scrolled}px)`);
      await page.evaluate(() => { document.querySelector('.board-scroll').scrollTop = 0; });
      assert.equal(await inkPixels(page), withFinger, 'and draw nothing while doing it');
      const pen = await run([['pointerdown', 4, 100, 300, 'pen'], ['pointermove', 4, 200, 300, 'pen'], ['pointerup', 4, 200, 300, 'pen']]);
      assert.match(pen.message, /stylus was detected/);
      const withPen = await inkPixels(page);
      assert.ok(withPen > withFinger, 'the stylus draws');
      await run([['pointerdown', 5, 100, 200], ['pointermove', 5, 300, 200], ['pointerup', 5, 300, 200]]);
      assert.equal(await inkPixels(page), withPen, 'a finger draws nothing once a stylus has been seen');
      await page.click('[data-action="fingers"]');
      await run([['pointerdown', 6, 100, 120], ['pointermove', 6, 300, 120], ['pointerup', 6, 300, 120]]);
      assert.ok(await inkPixels(page) > withPen, 'Fingers turns finger drawing back on');
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- importing
  await test('device: importing text, Markdown, a picture, a big picture and a PDF makes notes; a Word file, a fake PDF and an empty file are refused with a reason each', async () => {
    const s = await openSite(browser, site, fake);
    try {
      const { page } = s;
      const small = await makePicture(page, { width: 400, height: 300 });
      const big = await makePicture(page, { width: 3600, height: 2600, noise: true });
      assert.ok(big.length > 5 * 1024 * 1024, `the test picture is over the file limit (${big.length})`);
      await page.setInputFiles('.notes-file-input', [
        { name: 'week3.md', mimeType: 'text/markdown', buffer: Buffer.from('# Integration by parts\n\n∫u dv = uv − ∫v du\n') },
        { name: 'plain_notes.txt', mimeType: 'text/plain', buffer: Buffer.from('just some words') },
        { name: 'diagram.png', mimeType: 'image/png', buffer: small },
        { name: 'IMG_0001.png', mimeType: 'image/png', buffer: big },
        { name: 'formulae.pdf', mimeType: 'application/pdf', buffer: PDF },
        { name: 'essay.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from('PK..') },
        { name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('this is not a pdf') },
        { name: 'empty.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) },
      ]);
      await page.waitForFunction(() => /Imported \d+ file/.test(document.querySelector('.notes-import-result')?.textContent || ''), null, { timeout: 60000 });
      const result = await page.locator('.notes-import-result').textContent();
      assert.match(result, /Imported 5 files/);
      assert.match(result, /essay\.docx: .*PDF/);
      assert.match(result, /fake\.pdf: .*not one/);
      assert.match(result, /empty\.txt: .*empty/);
      const notes = await deviceNotes(page);
      const by = Object.fromEntries(notes.map((n) => [n.title, n]));
      assert.equal(by['Integration by parts'].kind, 'text');
      assert.match(by['Integration by parts'].body, /∫u dv/);
      assert.equal(by['plain notes'].kind, 'text');
      assert.equal(by['diagram'].kind, 'file');
      assert.equal(by['diagram'].file.type, 'image/png');
      assert.equal(by['IMG 0001'].file.type, 'image/jpeg', 'the big picture was shrunk to a JPEG');
      assert.ok(by['IMG 0001'].file.size <= 25 * 1024 * 1024, `and now fits (${by['IMG 0001'].file.size})`);
      assert.equal(by['formulae'].file.type, 'application/pdf');
      // open the imported picture and the PDF
      await page.click('.note-item[data-kind="file"]:has-text("diagram")');
      await page.waitForSelector('img.note-image');
      assert.ok(await page.locator('img.note-image').evaluate((img) => img.complete && img.naturalWidth === 400), 'the picture shows');
      await page.fill('textarea.notes-caption', 'Free body diagram for question 4');
      await page.waitForTimeout(500);
      assert.equal((await deviceNotes(page)).find((n) => n.title === 'diagram').body, 'Free body diagram for question 4');
      await page.click('.notes-back').catch(() => {});
      await page.click('.note-item[data-kind="file"]:has-text("formulae")');
      await page.waitForSelector('iframe.note-pdf');
      assert.ok((await page.locator('iframe.note-pdf').getAttribute('src')).startsWith('blob:'));
      assert.ok(await page.locator('a[data-action="open"]').count());
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="download-file"]')]);
      assert.equal(download.suggestedFilename(), 'formulae.pdf');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('device: drag and drop imports too, and a file dropped on the list is not opened by the browser', async () => {
    const s = await openSite(browser, site, fake);
    try {
      const { page } = s;
      const dt = await page.evaluateHandle(() => { const d = new DataTransfer(); d.items.add(new File(['dropped text'], 'dropped.txt', { type: 'text/plain' })); return d; });
      await page.dispatchEvent('.notes-list-pane', 'dragover', { dataTransfer: dt });
      assert.ok(await page.locator('.notes-list-pane.is-dropping').count(), 'the list shows where to drop');
      await page.dispatchEvent('.notes-list-pane', 'drop', { dataTransfer: dt });
      await page.waitForFunction(() => /Imported 1 file/.test(document.querySelector('.notes-import-result')?.textContent || ''));
      assert.equal((await deviceNotes(page))[0].body, 'dropped text');
      assert.equal(await page.locator('.notes-list-pane.is-dropping').count(), 0);
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- organising
  await test('device: notes are sorted under subject and unit headings, can be filtered by unit, category and type, and regrouped by category or type', async () => {
    const s = await openSite(browser, site, fake);
    try {
      const { page } = s;
      const make = async (subject, unit, category, title) => {
        await page.click('#note-new');
        await page.fill('.notes-fields input[placeholder="Title"]', title);
        await page.selectOption('.notes-fields select', subject);
        await page.fill('input[placeholder="Pick one or type your own"]', unit);
        await page.fill('input[placeholder="e.g. Formulae, Homework"]', category);
        await page.fill('textarea.notes-body', `${title} text`);
        await page.click('.notes-back').catch(() => {});
        await page.evaluate(() => { document.querySelector('.notes-back')?.click(); });
      };
      await make('maths', 'Calculus', 'Formulae', 'Chain rule');
      await make('maths', 'calculus', 'Homework', 'Sheet 4');
      await make('physics', 'Quanta and waves', 'Formulae', 'de Broglie');
      await make('', '', '', 'Loose thoughts');
      const headings = () => page.locator('.notes-group-title').allTextContents().then((a) => a.map((t) => t.trim()));
      assert.deepEqual(await headings(), ['Maths › Calculus (2)', 'Physics › Quanta and waves (1)', 'No subject (1)'], 'unit spellings that differ only in capitals are one heading');
      await page.selectOption('.notes-filters select[aria-label="Category"]', 'Formulae');
      assert.deepEqual(await headings(), ['Maths › Calculus (1)', 'Physics › Quanta and waves (1)']);
      await page.selectOption('.notes-filters select[aria-label="Category"]', 'all');
      await page.selectOption('.notes-filters select[aria-label="Grouping"]', 'category');
      assert.deepEqual(await headings(), ['Formulae (2)', 'Homework (1)', 'No category (1)']);
      await page.selectOption('.notes-filters select[aria-label="Grouping"]', 'none');
      assert.equal(await page.locator('.notes-group-title').count(), 0);
      assert.equal(await page.locator('.note-item').count(), 4);
      await page.selectOption('.notes-filters select[aria-label="Type"]', 'board');
      assert.match(await page.locator('.notes-empty').textContent(), /No notes match/);
      await page.click('.notes-empty .btn');
      assert.equal(await page.locator('.note-item').count(), 4, 'Clear search and filters shows everything again');
      // a new note made while a unit filter is on starts in that unit
      await page.selectOption('.notes-filters select[aria-label="Unit"]', 'Quanta and waves');
      await page.click('#note-new');
      assert.equal(await page.inputValue('input[placeholder="Pick one or type your own"]'), 'Quanta and waves');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('device: a typed note nobody wrote in is dropped, a whiteboard nobody drew on is dropped, and a drawn one is kept when you leave it', async () => {
    const s = await openSite(browser, site, fake);
    try {
      const { page } = s;
      await page.click('#note-new');
      await page.evaluate(() => document.querySelector('.notes-back').click());
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      await page.evaluate(() => document.querySelector('.notes-back').click());
      assert.equal((await deviceNotes(page)).length, 0, 'both blank notes are gone');
      assert.equal(await page.locator('.notes-message').textContent(), '', 'and nothing claims they were deleted somewhere else');
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      await drag(page, [100, 100], [300, 160]);
      await page.evaluate(() => document.querySelector('.notes-back').click()); // leave at once, before the drawing was saved
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('ah-notes-device-v1') || '{"notes":[]}').notes.some((n) => n.file));
      const notes = await deviceNotes(page);
      assert.equal(notes.length, 1);
      assert.equal(notes[0].kind, 'board');
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- logged in
  await test('account: typed notes, a whiteboard and imported files reach the account with the right fields, the file always before the note that points at it', async () => {
    const acct = fakeAccounts();
    const s = await openSite(browser, site, acct, { signedInAs: 'user-1' });
    try {
      const { page } = s;
      await page.waitForFunction(() => /Saved to your account/.test(document.querySelector('.notes-status')?.textContent || ''));
      await page.click('#note-new');
      await page.fill('.notes-fields input[placeholder="Title"]', 'Kinematics');
      await page.selectOption('.notes-fields select', 'mechanics');
      await page.fill('input[placeholder="Pick one or type your own"]', 'Straight line, periodic and parabolic motion');
      await page.fill('input[placeholder="e.g. Formulae, Homework"]', 'Summary');
      await page.fill('textarea.notes-body', 'v = u + at');
      await page.evaluate(() => document.querySelector('.notes-back').click());
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      await page.fill('.notes-fields input[placeholder="Title"]', 'Forces on a ramp');
      await drag(page, [100, 100], [400, 220]);
      await page.evaluate(() => document.querySelector('.notes-back').click());
      await page.setInputFiles('.notes-file-input', [
        { name: 'ramp.png', mimeType: 'image/png', buffer: await makePicture(page, { width: 300, height: 200 }) },
        { name: 'sheet.pdf', mimeType: 'application/pdf', buffer: PDF },
      ]);
      await until(() => acct.db.rows.size === 4 && acct.db.files.size === 3, 'four notes and three files on the server');
      const rows = [...acct.db.rows.values()];
      const by = Object.fromEntries(rows.map((r) => [r.title, r]));
      assert.deepEqual([by.Kinematics.kind, by.Kinematics.subject, by.Kinematics.unit, by.Kinematics.category, by.Kinematics.file_path], ['text', 'mechanics', 'Straight line, periodic and parabolic motion', 'Summary', null]);
      assert.equal(by['Forces on a ramp'].kind, 'board');
      assert.match(by['Forces on a ramp'].file_path, /^user-1\/.+\.json$/);
      assert.equal(by['Forces on a ramp'].file_type, 'application/json');
      assert.equal(by.ramp.kind, 'file');
      assert.equal(by.ramp.file_type, 'image/png');
      assert.equal(by.sheet.file_type, 'application/pdf');
      for (const r of rows) if (r.file_path) assert.ok(acct.db.files.has(r.file_path), `${r.title}: the file is in the bucket`);
      assert.equal(acct.db.files.get(by.sheet.file_path).bytes.compare(PDF), 0, 'the PDF in the bucket is byte for byte the one imported');
      const board = JSON.parse(acct.db.files.get(by['Forces on a ramp'].file_path).bytes.toString('utf8'));
      assert.equal(board.v, 1);
      assert.ok(board.items.length >= 1);
      assert.deepEqual(acct.db.refused, [], 'the account refused nothing');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('account: on another device the notes arrive, the whiteboard is fetched and drawn, the picture and the PDF open; another student sees none of it', async () => {
    const acct = fakeAccounts();
    const one = await openSite(browser, site, acct, { signedInAs: 'user-1' });
    try {
      await one.page.click('#note-new-board');
      await one.page.waitForSelector('.board-ink');
      await one.page.fill('.notes-fields input[placeholder="Title"]', 'Circuit sketch');
      await drag(one.page, [100, 100], [500, 300]);
      await one.page.evaluate(() => document.querySelector('.notes-back').click());
      await one.page.setInputFiles('.notes-file-input', [{ name: 'photo.png', mimeType: 'image/png', buffer: await makePicture(one.page, { width: 320, height: 240 }) }, { name: 'paper.pdf', mimeType: 'application/pdf', buffer: PDF }]);
      await until(() => acct.db.rows.size === 3 && acct.db.files.size === 3, 'three notes on the server');
    } finally { await one.close(); }
    const two = await openSite(browser, site, acct, { signedInAs: 'user-1' });
    try {
      const { page } = two;
      await page.waitForFunction(() => document.querySelectorAll('.note-item').length === 3);
      assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ah-notes-acct-user-1')).length), 1);
      await page.click('.note-item[data-kind="board"]');
      await page.waitForSelector('.board-ink');
      await page.waitForFunction(() => document.querySelector('.board-ink')?.width > 0);
      await page.waitForTimeout(400);
      assert.ok(await inkPixels(page) > 300, 'the drawing came from the account and is on the screen');
      assert.ok(acct.db.log.some((l) => l.startsWith('GET /storage/v1/object/authenticated/note-files/user-1/')), 'it was fetched with the logged-in route');
      await page.evaluate(() => document.querySelector('.notes-back').click());
      await page.click('.note-item[data-kind="file"]:has-text("photo")');
      await page.waitForSelector('img.note-image');
      assert.ok(await page.locator('img.note-image').evaluate((img) => img.complete && img.naturalWidth === 320));
      await page.evaluate(() => document.querySelector('.notes-back').click());
      await page.click('.note-item[data-kind="file"]:has-text("paper")');
      await page.waitForSelector('iframe.note-pdf');
      noErrors(two);
    } finally { await two.close(); }
    const stranger = await openSite(browser, site, acct, { signedInAs: 'user-2' });
    try {
      await stranger.page.waitForFunction(() => /Saved to your account/.test(document.querySelector('.notes-status')?.textContent || ''));
      assert.equal(await stranger.page.locator('.note-item').count(), 0, 'another student sees none of them');
      assert.deepEqual(acct.db.refused, []);
    } finally { await stranger.close(); }
  });

  await test('account: deleting a whiteboard and an imported file removes the rows and the files from the account', async () => {
    const acct = fakeAccounts();
    const s = await openSite(browser, site, acct, { signedInAs: 'user-1' });
    try {
      const { page } = s;
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      await drag(page, [100, 100], [300, 200]);
      await page.evaluate(() => document.querySelector('.notes-back').click());
      await page.setInputFiles('.notes-file-input', [{ name: 'gone.pdf', mimeType: 'application/pdf', buffer: PDF }]);
      await until(() => acct.db.rows.size === 2 && acct.db.files.size === 2, 'both on the server');
      await page.waitForSelector('iframe.note-pdf');
      await page.click('[data-action="delete"]');
      await page.click('[data-action="confirm-delete"]');
      await page.click('.note-item[data-kind="board"]');
      await page.waitForSelector('.board-ink');
      await page.click('[data-action="delete"]');
      await page.click('[data-action="confirm-delete"]');
      await until(() => acct.db.rows.size === 0 && acct.db.files.size === 0, 'the account to be empty again');
      assert.equal(await page.locator('.notes-message').textContent(), '', 'deleting your own note is not reported as a deletion elsewhere');
      assert.equal(await page.locator('.note-item').count(), 0);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('account: with no connection a whiteboard and an import are kept on this device and sent, file first, when the connection returns', async () => {
    const acct = fakeAccounts();
    const s = await openSite(browser, site, acct, { signedInAs: 'user-1' });
    try {
      const { page } = s;
      await page.waitForFunction(() => /Saved to your account/.test(document.querySelector('.notes-status')?.textContent || ''));
      acct.db.offline = true;
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      await page.fill('.notes-fields input[placeholder="Title"]', 'Made offline');
      await drag(page, [100, 100], [400, 200]);
      await waitSaved(page);
      await page.evaluate(() => document.querySelector('.notes-back').click());
      await page.setInputFiles('.notes-file-input', [{ name: 'offline.pdf', mimeType: 'application/pdf', buffer: PDF }]);
      await page.waitForFunction(() => /Imported 1 file/.test(document.querySelector('.notes-import-result')?.textContent || ''));
      await page.waitForFunction(() => /could not reach your account|connection/i.test(document.querySelector('.notes-status')?.textContent || ''), null, { timeout: 15000 });
      assert.equal(acct.db.rows.size, 0);
      assert.equal(await page.locator('.note-item').count(), 2, 'both notes are on the screen');
      acct.db.offline = false;
      await page.click('.notes-banner .btn:text-is("Try again")');
      await until(() => acct.db.rows.size === 2 && acct.db.files.size === 2, 'the account to catch up');
      assert.deepEqual(acct.db.refused, [], 'the files went up before the notes that point at them');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('account: a table that is still the first version keeps typed notes and says plainly that whiteboards and imports are not set up, losing nothing', async () => {
    const acct = fakeAccounts();
    acct.db.legacyTable = true;
    const s = await openSite(browser, site, acct, { signedInAs: 'user-1' });
    try {
      const { page } = s;
      await page.click('#note-new');
      await page.fill('.notes-fields input[placeholder="Title"]', 'Plain note');
      await page.fill('textarea.notes-body', 'still saves');
      await page.evaluate(() => document.querySelector('.notes-back').click());
      await until(() => acct.db.rows.size === 1, 'the typed note on the server');
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      await page.fill('.notes-fields input[placeholder="Title"]', 'Board while not set up');
      await drag(page, [100, 100], [300, 200]);
      await waitSaved(page);
      await page.waitForFunction(() => /not been fully set up/.test(document.querySelector('.notes-status')?.textContent || ''), null, { timeout: 15000 });
      assert.equal(acct.db.rows.size, 1, 'the whiteboard stays on this device');
      assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem('ah-notes-acct-user-1-v1')).notes.length)), 2);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('the other tabs still open without errors in both copies (sketch pad, tracker, a subject page), and the marker is not on the student copy\'s sketch pad', async () => {
    for (const sitePath of ['/index.html', '/owner.html']) {
      const s = await openSite(browser, site, fakeAccounts(), { path: sitePath });
      try {
        const { page } = s;
        for (const hash of ['#sketch', '#tracker', '#failed', '#maths', '#maths/papers', '#notes']) {
          await page.evaluate((h) => { window.location.hash = h; }, hash);
          await page.waitForTimeout(250);
        }
        await page.evaluate(() => { window.location.hash = '#sketch'; });
        await page.waitForSelector('#sketch-canvas');
        assert.equal(await page.locator('.mark-card:visible').count(), 0, `${sitePath}: no marker card is shown to a visitor who is not the owner`);
        assert.equal(await page.locator('.mark-card').count(), sitePath === '/index.html' ? 0 : 1, sitePath === '/index.html' ? 'the student copy does not even hold the card' : 'the owner copy holds the card, hidden until the server says owner');
        noErrors(s);
      } finally { await s.close(); }
    }
  });

  await test('marker: the student copy never asks the marking service anything, even for a logged-in account; the owner copy asks, and shows nothing unless the server says owner', async () => {
    const student = await openSite(browser, site, fakeAccounts(), { signedInAs: 'user-1', whoami: { status: 200, body: { owner: true } } });
    try {
      await student.page.evaluate(() => { window.location.hash = '#sketch'; });
      await student.page.waitForSelector('#sketch-canvas');
      await student.page.waitForTimeout(800);
      assert.deepEqual(student.workerLog.filter((l) => /whoami|mark/.test(l)), [], 'no owner check and no marking request, though the server would have said owner');
      assert.equal(await student.page.locator('.mark-card').count(), 0);
      noErrors(student);
    } finally { await student.close(); }
    const stranger = await openSite(browser, site, fakeAccounts(), { path: '/owner.html', signedInAs: 'user-2', whoami: { status: 403, body: { error: 'owner_only', owner: false } } });
    try {
      await stranger.page.evaluate(() => { window.location.hash = '#sketch'; });
      await stranger.page.waitForSelector('#sketch-canvas');
      await until(() => stranger.workerLog.some((l) => l === 'POST /whoami'), 'the owner copy to ask the server who the owner is');
      await stranger.page.waitForTimeout(500);
      assert.equal(await stranger.page.locator('.mark-card:visible').count(), 0, 'the server said no, so nothing is shown');
      assert.deepEqual(stranger.workerLog.filter((l) => /mark$/.test(l)), [], 'and no marking request was sent');
    } finally { await stranger.close(); }
    const owner = await openSite(browser, site, fakeAccounts(), { path: '/owner.html', signedInAs: 'user-1', whoami: { status: 200, body: { owner: true } } });
    try {
      await owner.page.evaluate(() => { window.location.hash = '#sketch'; });
      await owner.page.waitForSelector('#sketch-canvas');
      await until(() => owner.workerLog.some((l) => l === 'POST /whoami'), 'the owner copy to ask');
      assert.equal(owner.workerLog.filter((l) => l === 'POST /whoami').length >= 1, true);
    } finally { await owner.close(); }
  });

  await test('owner copy: the Notes tab works the same in owner.html, and that copy carries the Owner marks', async () => {
    const s = await openSite(browser, site, fakeAccounts(), { path: '/owner.html' });
    try {
      const { page } = s;
      assert.match(await page.title(), /Owner/);
      await page.click('#note-new');
      await page.fill('textarea.notes-body', 'owner copy note');
      await page.waitForTimeout(500);
      assert.equal((await deviceNotes(page)).length, 1);
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- full screen
  await test('whiteboard: Full screen fills the window and freezes the page behind it, still draws, and Escape leaves it; a mouse screen does not start in it', async () => {
    const s = await openSite(browser, site, fake, { viewport: { width: 900, height: 700 } });
    try {
      const { page } = s;
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      const state = () => page.evaluate(() => {
        const el = document.querySelector('.board-editor');
        const r = el.getBoundingClientRect();
        return { full: document.documentElement.classList.contains('board-full'), pos: getComputedStyle(el).position, x: r.x, y: r.y, w: r.width, h: r.height, iw: innerWidth, ih: innerHeight, htmlOverflow: getComputedStyle(document.documentElement).overflow, scroller: document.querySelector('.board-scroll').clientHeight, scrollY };
      });
      const touchmove = (selector, touches = 1) => page.evaluate(([sel, n]) => {
        const e = new Event('touchmove', { bubbles: true, cancelable: true });
        e.touches = Array.from({ length: n }, () => ({}));
        document.querySelector(sel).dispatchEvent(e);
        return e.defaultPrevented;
      }, [selector, touches]);
      let st = await state();
      assert.equal(st.full, false, 'a screen with a mouse does not start in full screen');
      assert.equal(await touchmove('.board-foot'), false, 'outside full screen and with nothing being drawn the page scrolls as usual');
      await page.evaluate(() => window.scrollTo(0, 90));
      const before = (await state()).scrollY;
      assert.ok(before > 0, `the test page can scroll (${before})`);
      const button = page.locator('[data-action="fullscreen"]');
      assert.equal(await button.getAttribute('aria-label'), 'Full screen');
      await button.evaluate((el) => el.click()); // not page.click: that scrolls the page to the button first
      assert.equal(await button.getAttribute('aria-label'), 'Exit full screen');
      st = await state();
      assert.equal(st.full, true);
      assert.equal(st.pos, 'fixed');
      assert.deepEqual([st.x, st.y, Math.round(st.w), Math.round(st.h)], [0, 0, st.iw, st.ih], 'the board fills the window');
      assert.equal(st.htmlOverflow, 'hidden', 'the page behind cannot scroll');
      assert.ok(st.scroller > st.ih * 0.4, `the drawing area gets most of the window (${st.scroller} of ${st.ih})`);
      assert.equal(await touchmove('.board-foot'), true, 'a touch that moves anywhere but the toolbar never scrolls or zooms the page');
      assert.equal(await touchmove('.board-bar', 2), true, 'two fingers on the toolbar are a pinch, not a scroll');
      assert.equal(await touchmove('.board-bar', 1), false, 'one finger may scroll the toolbar when it does not fit');
      await drag(page, [100, 100], [320, 170]);
      assert.ok(await inkPixels(page) > 0, 'drawing works in full screen');
      await waitSaved(page);
      await page.keyboard.press('Escape');
      st = await state();
      assert.equal(st.full, false, 'Escape leaves full screen');
      assert.notEqual(st.pos, 'fixed');
      assert.equal(await button.getAttribute('aria-label'), 'Full screen');
      assert.equal(st.scrollY, before, 'the page is where it was');
      assert.ok(await inkPixels(page) > 0, 'and the drawing is still there');
      await button.click();
      await button.click();
      st = await state();
      assert.equal(st.full, false, 'the button toggles both ways');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('whiteboard: a touch screen opens a board in full screen, as the sketch pad does, until Exit full screen is pressed once', async () => {
    const s = await openSite(browser, site, fake, { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true });
    try {
      const { page } = s;
      assert.equal(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), true, 'the emulated phone reports a coarse pointer');
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      const isFull = () => page.evaluate(() => document.documentElement.classList.contains('board-full'));
      await until(isFull, 'the board to open in full screen');
      const rect = await page.locator('.board-editor').boundingBox();
      assert.deepEqual([rect.x, rect.y, Math.round(rect.width)], [0, 0, 412]);
      await page.click('[data-action="fullscreen"]'); // now reads Exit full screen
      assert.equal(await isFull(), false);
      await page.click('.notes-back');
      await page.click('#note-new-board');
      await page.waitForSelector('.board-ink');
      await page.waitForTimeout(300);
      assert.equal(await isFull(), false, 'having left once, the next board stays in the page');
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- large imports
  await test('large imports: a very long text file becomes several notes in order, a 24 MB PDF is kept in the account, a PDF over 25 MB is refused with the reason', async () => {
    const acct = fakeAccounts();
    const s = await openSite(browser, site, acct, { signedInAs: 'user-1' });
    let cleanup = () => {};
    try {
      const { page } = s;
      const paras = Array.from({ length: 6000 }, (_, i) => `Item ${i + 1}: ${'lorem ipsum '.repeat(8).trim()}`);
      const book = `# Whole course\n\n${paras.join('\n\n')}`;
      const padPdf = (megabytes) => Buffer.concat([PDF, Buffer.alloc(megabytes * 1024 * 1024 - PDF.length, 0x20)]);
      const big = padPdf(24);
      // Playwright refuses more than 50 MB of in-memory buffers in one call, so the files go in from a temp folder
      const dir = mkdtempSync(join(tmpdir(), 'notes-big-'));
      const paths = { course: join(dir, 'course.md'), scanned: join(dir, 'scanned notes.pdf'), library: join(dir, 'whole library.pdf') };
      writeFileSync(paths.course, book);
      writeFileSync(paths.scanned, big);
      writeFileSync(paths.library, padPdf(26));
      cleanup = () => rmSync(dir, { recursive: true, force: true });
      await page.setInputFiles('.notes-file-input', [paths.course, paths.scanned, paths.library]);
      await page.waitForFunction(() => /Imported \d+ files?/.test(document.querySelector('.notes-import-result')?.textContent || ''), null, { timeout: 120000 });
      const result = await page.locator('.notes-import-result').textContent();
      assert.match(result, /Imported 2 files as \d+ notes/);
      assert.match(result, /course\.md: .*split into \d+ notes/);
      assert.match(result, /whole library\.pdf: .*up to 25 MB/);
      const madeNotes = Number(/as (\d+) notes/.exec(result)[1]);
      await until(() => [...acct.db.rows.values()].filter((r) => r.kind === 'text').length === madeNotes - 1, 'every part saved to the account', 60000);
      const notes = [...acct.db.rows.values()].filter((r) => r.kind === 'text').sort((a, b) => Number(/part (\d+)/.exec(a.title)[1]) - Number(/part (\d+)/.exec(b.title)[1]));
      assert.ok(notes.length >= 7 && notes.length <= 10, `${notes.length} parts`);
      notes.forEach((n, i) => { assert.equal(n.title, `Whole course (part ${i + 1} of ${notes.length})`); assert.ok(n.body.length <= 100000); });
      assert.equal(notes.map((n) => n.body).join('\n\n'), book, 'the parts, in order, are the whole text');
      await until(() => [...acct.db.rows.values()].filter((r) => r.kind === 'file').length === 1 && acct.db.files.size === 1, 'the big PDF on the server', 60000);
      const row = [...acct.db.rows.values()].find((r) => r.kind === 'file');
      assert.equal(row.file_size, big.length);
      assert.equal(acct.db.files.get(row.file_path).bytes.length, big.length, 'every byte of it is in the bucket');
      assert.equal(acct.db.refused.length, 0, `the account service refused nothing: ${acct.db.refused.join(', ')}`);
      noErrors(s);
    } finally { await s.close(); cleanup(); }
  });

  // ---------------------------------------------------------------- the owner's bigger files
  await test('owner files: the owner copy keeps a 70 MB PDF in the account in three parts, another device opens it whole, deleting it removes every part; a 101 MB PDF is refused with the owner\'s limit', async () => {
    const MiB = 1024 * 1024;
    const acct = fakeAccounts();
    acct.db.owners.add('owner-1');
    const dir = mkdtempSync(join(tmpdir(), 'notes-owner-'));
    const s = await openSite(browser, site, acct, { path: '/owner.html', signedInAs: 'owner-1', whoami: { status: 200, body: { owner: true, provider: 'workers-ai' } } });
    let second = null;
    try {
      const { page } = s;
      const pdf = (mb) => { const b = Buffer.alloc(mb * MiB, 0x20); PDF.copy(b); return b; };
      const seventy = pdf(70);
      writeFileSync(join(dir, 'whole book.pdf'), seventy);
      writeFileSync(join(dir, 'too big.pdf'), pdf(101));
      await until(() => s.workerLog.includes('POST /whoami'), 'the owner copy to ask who the owner is');
      await page.waitForTimeout(300);
      await page.setInputFiles('.notes-file-input', [join(dir, 'whole book.pdf'), join(dir, 'too big.pdf')]);
      await page.waitForFunction(() => /Imported \d+ files?|Nothing was imported/.test(document.querySelector('.notes-import-result')?.textContent || ''), null, { timeout: 120000 });
      const result = await page.locator('.notes-import-result').textContent();
      assert.match(result, /Imported 1 file\b/);
      assert.match(result, /too big\.pdf: .*up to 100 MB/);
      await until(() => acct.db.rows.size === 1 && acct.db.files.size === 3, 'the 70 MB PDF on the server in three parts', 120000);
      const row = [...acct.db.rows.values()][0];
      assert.equal(row.file_size, seventy.length);
      assert.match(row.file_path, /^owner-1\/.+-\d+x3\.pdf$/);
      const parts = [1, 2, 3].map((i) => acct.db.files.get(`${row.file_path}.p${i}`));
      assert.ok(parts.every(Boolean), 'three objects, .p1 to .p3');
      assert.deepEqual(parts.map((p) => p.bytes.length), [24 * MiB, 24 * MiB, 22 * MiB]);
      assert.equal(acct.db.files.has(row.file_path), false, 'no object under the path itself');
      assert.ok(Buffer.concat(parts.map((p) => p.bytes)).equals(seventy), 'the parts, in order, are the file');
      assert.deepEqual(acct.db.refused, [], 'the account service refused nothing');
      assert.match(await page.locator('.notes-usage').textContent(), /70\.0 MB of 600\.0 MB used/);
      noErrors(s);

      // another device (the student copy of the site, which has no owner allowance, still reads what the account holds)
      second = await openSite(browser, site, acct, { signedInAs: 'owner-1' });
      await second.page.waitForFunction(() => document.querySelectorAll('.note-item').length === 1);
      await second.page.click('.note-item[data-kind="file"]');
      await second.page.waitForSelector('iframe.note-pdf', { timeout: 60000 });
      const size = await second.page.evaluate(async () => { const r = await fetch(document.querySelector('a[data-action="open"]').href); return (await r.blob()).size; });
      assert.equal(size, seventy.length, 'the file as put back together from its parts');
      assert.deepEqual(acct.db.refused, []);
      noErrors(second);

      // deleting the note removes the row and every part
      await second.page.click('[data-action="delete"]');
      await second.page.click('[data-action="confirm-delete"]');
      await until(() => acct.db.rows.size === 0 && acct.db.files.size === 0, 'the row and all three parts removed from the account', 60000);
    } finally { if (second) await second.close(); await s.close(); rmSync(dir, { recursive: true, force: true }); }
  });

  await test('owner files: everybody else is held to 25 MB, on the student copy and on the owner copy when the server says "not the owner"', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'notes-student-'));
    try {
      const b = Buffer.alloc(26 * 1024 * 1024, 0x20); PDF.copy(b);
      writeFileSync(join(dir, 'a bit over.pdf'), b);
      for (const [path, whoami] of [['/index.html', undefined], ['/owner.html', { status: 403, body: { error: 'owner_only', owner: false } }]]) {
        const acct = fakeAccounts();
        const s = await openSite(browser, site, acct, { path, signedInAs: 'user-9', ...(whoami ? { whoami } : {}) });
        try {
          await s.page.waitForTimeout(500);
          await s.page.setInputFiles('.notes-file-input', [join(dir, 'a bit over.pdf')]);
          await s.page.waitForFunction(() => /Nothing was imported|Imported/.test(document.querySelector('.notes-import-result')?.textContent || ''), null, { timeout: 60000 });
          const result = await s.page.locator('.notes-import-result').textContent();
          assert.match(result, /Nothing was imported/, path);
          assert.match(result, /up to 25 MB/, path);
          assert.equal(acct.db.files.size, 0, path);
          assert.equal(acct.db.rows.size, 0, path);
          if (path === '/index.html') assert.deepEqual(s.workerLog.filter((l) => /whoami/.test(l)), [], 'the student copy never asks who the owner is');
          noErrors(s);
        } finally { await s.close(); }
      }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  // ---------------------------------------------------------------- the page-by-page PDF reader
  const importPdf = async (page, name, buffer) => {
    await page.setInputFiles('.notes-file-input', [{ name, mimeType: 'application/pdf', buffer }]);
    await page.waitForFunction(() => /Imported 1 file/.test(document.querySelector('.notes-import-result')?.textContent || ''), null, { timeout: 60000 });
  };
  // The colour of one pixel of a drawn page (fx, fy are fractions of its width and height), or null while the page has no canvas.
  const pagePixel = (page, n, fx, fy) => page.evaluate(([n, fx, fy]) => {
    const c = document.querySelector(`.pdf-page[data-page="${n}"] canvas`);
    if (!c) return null;
    const d = c.getContext('2d').getImageData(Math.floor(c.width * fx), Math.floor(c.height * fy), 1, 1).data;
    return [d[0], d[1], d[2]];
  }, [n, fx, fy]);
  const near = (got, want, what) => assert.ok(got && got.every((v, i) => Math.abs(v - want[i]) <= 8), `${what}: got ${JSON.stringify(got)}, wanted about ${JSON.stringify(want)}`);
  // A narrow screen shows the list or the note, not both: the note an import just made is already open there, and the list is hidden.
  const openFileNote = async (page, text) => { const item = page.locator(`.note-item[data-kind="file"]:has-text("${text}")`); if (await item.isVisible()) await item.click(); };
  const pageCanvas = (page, n) => page.waitForSelector(`.pdf-page[data-page="${n}"] canvas`, { timeout: 30000 });

  await test('pdf reader: where the browser cannot show a PDF inside a page (a tablet), the note shows it page by page: drawn as you scroll, only a few kept, zoom, a page number, no useless Open in a new tab', async () => {
    const s = await openSite(browser, site, fake, { pdfViewer: false, viewport: { width: 760, height: 900 } });
    const vendor = [];
    s.page.on('response', (r) => { if (r.url().includes('/vendor/')) vendor.push({ status: r.status(), url: r.url().replace(site.url, '') }); });
    try {
      const { page } = s;
      const pdf = makePdf(Array.from({ length: 12 }, (_, i) => (i === 4 ? { width: 792, height: 612, color: PAGE_COLOURS[i % 5] } : { width: 612, height: 792, color: PAGE_COLOURS[i % 5] })));
      await importPdf(page, 'past paper.pdf', pdf);
      await openFileNote(page, 'past paper');
      await pageCanvas(page, 1);
      assert.equal(await page.locator('iframe.note-pdf').count(), 0, 'no frame the browser would only download');
      assert.equal(await page.locator('a[data-action="open"]').count(), 0, 'no Open in a new tab, which would only download it');
      assert.equal(await page.locator('[data-action="switch-viewer"]').count(), 0, 'and nothing to switch to');
      assert.equal(await page.locator('.pdf-page').count(), 12);
      assert.equal(await page.locator('.pdf-reader-page').textContent(), 'Page 1 of 12');
      near(await pagePixel(page, 1, 0.5, 0.3), PAGE_COLOURS[0], 'page 1 is drawn from page 1 of the file');
      const darkText = await page.evaluate(() => {
        const c = document.querySelector('.pdf-page[data-page="1"] canvas');
        const d = c.getContext('2d').getImageData(Math.floor(c.width * 0.05), Math.floor(c.height * 0.88), Math.floor(c.width * 0.3), Math.floor(c.height * 0.08)).data;
        let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] < 80 && d[i + 1] < 80 && d[i + 2] < 80) n++;
        return n;
      });
      assert.ok(darkText > 100, `the words "Page 1" are drawn in black (${darkText} dark pixels)`);
      const firstWidth = await page.locator('.pdf-page[data-page="1"]').evaluate((e) => e.getBoundingClientRect().width);
      const scrollWidth = await page.locator('.pdf-reader-scroll').evaluate((e) => e.clientWidth);
      assert.ok(firstWidth < scrollWidth && firstWidth > scrollWidth * 0.85, `a page fills the width of the reader (${firstWidth} of ${scrollWidth})`);

      // scrolling to the end draws the last page and lets the first one go
      await page.evaluate(() => { const e = document.querySelector('.pdf-reader-scroll'); e.scrollTop = e.scrollHeight; });
      await pageCanvas(page, 12);
      await page.waitForFunction(() => document.querySelector('.pdf-reader-page').textContent === 'Page 12 of 12');
      near(await pagePixel(page, 12, 0.5, 0.3), PAGE_COLOURS[11 % 5], 'page 12');
      await page.waitForFunction(() => !document.querySelector('.pdf-page[data-page="1"] canvas'));
      const drawn = await page.locator('.pdf-page canvas').count();
      assert.ok(drawn >= 1 && drawn <= 5, `only the pages on and next to the screen stay drawn (${drawn} of 12)`);

      // the landscape page is laid out as landscape once the reader has measured every page
      await page.waitForFunction(() => { const r = document.querySelector('.pdf-page[data-page="5"]').getBoundingClientRect(); return Math.abs(r.width / r.height - 792 / 612) < 0.01; });
      await page.evaluate(() => document.querySelector('.pdf-page[data-page="5"]').scrollIntoView());
      await page.waitForFunction(() => document.querySelector('.pdf-reader-page').textContent === 'Page 5 of 12');
      await pageCanvas(page, 5);
      near(await pagePixel(page, 5, 0.5, 0.3), PAGE_COLOURS[4], 'page 5');

      // zoom: bigger on screen (wider than the reader, so it scrolls sideways), sharper, and the buttons stop at both ends
      await page.evaluate(() => { document.querySelector('.pdf-reader-scroll').scrollTop = 0; });
      await pageCanvas(page, 1);
      const before = await page.locator('.pdf-page[data-page="1"] canvas').evaluate((c) => c.width);
      assert.equal(await page.locator('[data-action="pdf-zoom-out"]').isDisabled(), true, 'already at page width');
      await page.click('[data-action="pdf-zoom-in"]');
      assert.equal(await page.locator('.pdf-reader-zoom').textContent(), '150%');
      await page.waitForFunction((w) => { const c = document.querySelector('.pdf-page[data-page="1"] canvas'); return c && c.width > w * 1.3; }, before, { timeout: 30000 });
      assert.ok(await page.locator('.pdf-reader-scroll').evaluate((e) => e.scrollWidth > e.clientWidth + 50), 'a zoomed page scrolls sideways');
      near(await pagePixel(page, 1, 0.5, 0.3), PAGE_COLOURS[0], 'page 1 after zooming');
      await page.click('[data-action="pdf-zoom-in"]');
      await page.click('[data-action="pdf-zoom-in"]');
      assert.equal(await page.locator('.pdf-reader-zoom').textContent(), '300%');
      assert.equal(await page.locator('[data-action="pdf-zoom-in"]').isDisabled(), true, 'cannot zoom past the largest size');
      assert.ok(await page.locator('.pdf-page canvas').evaluateAll((cs) => cs.every((c) => c.width * c.height <= 8e6)), 'no page canvas is bigger than the pixel cap, even at 300%');
      for (let i = 0; i < 3; i++) await page.click('[data-action="pdf-zoom-out"]');
      assert.equal(await page.locator('.pdf-reader-zoom').textContent(), '100%');
      assert.equal(await page.locator('[data-action="pdf-zoom-out"]').isDisabled(), true);

      // the file can still be saved, byte for byte
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="download-file"]')]);
      assert.equal(download.suggestedFilename(), 'past paper.pdf');
      assert.ok(readFileSync(await download.path()).equals(pdf), 'the download is the file that was imported');

      // every file the reader asked for was served
      assert.ok(vendor.some((v) => v.url.endsWith('/pdf.min.mjs')) && vendor.some((v) => v.url.endsWith('/pdf.worker.min.mjs')), `the library and its worker were loaded: ${JSON.stringify(vendor)}`);
      assert.deepEqual(vendor.filter((v) => v.status >= 400), [], 'nothing under vendor/ was missing');

      // leaving the note shuts the reader down
      await page.click('.notes-back').catch(() => {});
      assert.equal(await page.locator('.pdf-reader').count(), 0);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('pdf reader: a browser that has its own PDF viewer uses it, and can switch to the page-by-page reader and back', async () => {
    const s = await openSite(browser, site, fake);
    try {
      const { page } = s;
      await importPdf(page, 'notes.pdf', makePdf([{ width: 612, height: 792, color: PAGE_COLOURS[0] }, { width: 612, height: 792, color: PAGE_COLOURS[1] }, { width: 612, height: 792, color: PAGE_COLOURS[2] }]));
      await openFileNote(page, 'notes');
      await page.waitForSelector('iframe.note-pdf');
      assert.equal(await page.locator('.pdf-reader').count(), 0);
      assert.equal(await page.locator('a[data-action="open"]').count(), 1, 'Open in a new tab is there where it works');
      assert.equal(await page.locator('[data-action="switch-viewer"]').textContent(), 'Read page by page');
      await page.click('[data-action="switch-viewer"]');
      await pageCanvas(page, 1);
      assert.equal(await page.locator('iframe.note-pdf').count(), 0, 'the frame is gone');
      assert.equal(await page.locator('.pdf-page').count(), 3);
      near(await pagePixel(page, 1, 0.5, 0.3), PAGE_COLOURS[0], 'page 1');
      assert.equal(await page.locator('[data-action="switch-viewer"]').textContent(), 'Use the browser’s viewer');
      await page.click('[data-action="switch-viewer"]');
      await page.waitForSelector('iframe.note-pdf');
      assert.equal(await page.locator('.pdf-reader').count(), 0, 'the reader is gone');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('pdf reader: a PDF it cannot open says so in plain words and still offers the download', async () => {
    const s = await openSite(browser, site, fake, { pdfViewer: false });
    try {
      const { page } = s;
      const broken = Buffer.from('%PDF-1.4\nonly the start of a PDF, the rest never arrived\n');
      await importPdf(page, 'cut off.pdf', broken);
      await openFileNote(page, 'cut off');
      await page.waitForSelector('.note-file-view .callout', { timeout: 30000 });
      const said = await page.locator('.note-file-view .callout').textContent();
      assert.match(said, /not a valid PDF|damaged/i);
      assert.match(said, /Download the file/);
      assert.ok(!/Exception|undefined|\[object/.test(said), said);
      assert.equal(await page.locator('.pdf-page').count(), 0);
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="download-file"]')]);
      assert.ok(readFileSync(await download.path()).equals(broken), 'the file is still there to download');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('file notes: a file that reaches this device after the note was opened appears without reopening the note, on the tablet reader and on a desktop', async () => {
    for (const viewer of [false, true]) {
      const acct = fakeAccounts();
      const one = await openSite(browser, site, acct, { signedInAs: 'user-1' });
      try { await importPdf(one.page, 'late.pdf', makePdf([{ width: 612, height: 792, color: PAGE_COLOURS[2] }])); await until(() => acct.db.rows.size === 1 && acct.db.files.size === 1, 'the PDF in the account'); } finally { await one.close(); }
      const row = [...acct.db.rows.values()][0];
      const fileColumns = { file_path: row.file_path, file_name: row.file_name, file_type: row.file_type, file_size: row.file_size };
      Object.assign(row, { file_path: null, file_name: null, file_type: null, file_size: null }); // what a page that cannot read the file's details sees
      const two = await openSite(browser, site, acct, { signedInAs: 'user-1', pdfViewer: viewer });
      try {
        const { page } = two;
        await page.waitForFunction(() => document.querySelectorAll('.note-item').length === 1);
        await page.click('.note-item[data-kind="file"]');
        await page.waitForFunction(() => /has not reached this page yet/.test(document.querySelector('.note-file-view')?.textContent || ''));
        assert.ok(!/This note has no file/.test(await page.locator('.note-file-view').textContent()), 'it no longer claims the note has no file');
        Object.assign(row, fileColumns, { updated_at: new Date(Date.parse(row.updated_at) + 60000).toISOString() });
        await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
        if (viewer) await page.waitForSelector('iframe.note-pdf', { timeout: 30000 });
        else { await pageCanvas(page, 1); near(await pagePixel(page, 1, 0.5, 0.3), PAGE_COLOURS[2], 'the page that arrived late'); }
        noErrors(two);
      } finally { await two.close(); }
    }
  });

  await test('owner files: a 39,914,720-byte scanned paper kept in two parts opens page by page on a tablet, on a device that never saw it', async () => {
    const acct = fakeAccounts();
    acct.db.owners.add('owner-1');
    const dir = mkdtempSync(join(tmpdir(), 'notes-tablet-'));
    const pages = [0, 1, 2].map((i) => ({ width: 595, height: 842, color: PAGE_COLOURS[i] }));
    const pdf = makePdf(pages, { padding: paddingFor(pages, 39914720) });
    assert.equal(pdf.length, 39914720);
    writeFileSync(join(dir, 'AH Mechanics Forces.PDF'), pdf);
    const one = await openSite(browser, site, acct, { path: '/owner.html', signedInAs: 'owner-1', whoami: { status: 200, body: { owner: true, provider: 'workers-ai' } } });
    let two = null;
    try {
      await until(() => one.workerLog.includes('POST /whoami'), 'the owner copy to ask who the owner is');
      await one.page.waitForTimeout(300);
      await one.page.setInputFiles('.notes-file-input', [join(dir, 'AH Mechanics Forces.PDF')]);
      await until(() => acct.db.rows.size === 1 && acct.db.files.size === 2, 'the file on the server in two parts', 120000);
      assert.match([...acct.db.rows.values()][0].file_path, /x2\.pdf$/);
      await one.close();
      two = await openSite(browser, site, acct, { signedInAs: 'owner-1', pdfViewer: false, viewport: { width: 800, height: 1100 } });
      await two.page.waitForFunction(() => document.querySelectorAll('.note-item').length === 1);
      await openFileNote(two.page, 'AH Mechanics');
      const started = Date.now();
      await pageCanvas(two.page, 1);
      const seconds = (Date.now() - started) / 1000;
      assert.ok(!/no file/i.test(await two.page.locator('.note-file-view').textContent()), 'the note does not say it has no file');
      assert.equal(await two.page.locator('.pdf-page').count(), 3);
      near(await pagePixel(two.page, 1, 0.5, 0.3), PAGE_COLOURS[0], 'page 1 of the big file');
      console.log(`      (page 1 of the 38 MB file was on screen ${seconds.toFixed(1)} s after the note was opened, in headless Chromium on this machine)`);
      assert.deepEqual(acct.db.refused, []);
      noErrors(two);
    } finally { if (two) await two.close(); await one.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
  });

  // ---------------------------------------------------------------- writing on a PDF
  // The colour of the paper canvas at a place on the board (board units: x a fraction of the width, y in board widths), or null when it is off screen.
  const paperAt = (page, yUnits, fx = 0.5) => page.evaluate(([yUnits, fx]) => {
    const c = document.querySelector('.board-paper');
    const sc = document.querySelector('.board-scroll');
    const k = c.width / sc.clientWidth;
    const y = Math.round((yUnits * sc.clientWidth - sc.scrollTop) * k);
    if (y < 0 || y >= c.height) return null;
    const d = c.getContext('2d').getImageData(Math.round(c.width * fx), y, 1, 1).data;
    return [d[0], d[1], d[2]];
  }, [yUnits, fx]);
  const scrollBoardTo = (page, yUnits) => page.evaluate((y) => { const sc = document.querySelector('.board-scroll'); sc.scrollTop = Math.round(y * sc.clientWidth); }, yUnits);
  const inkAt = (page, yUnits) => page.evaluate(([yUnits]) => { // how many ink pixels there are in the band of the visible board around yUnits (+-0.1)
    const c = document.querySelector('.board-ink');
    const sc = document.querySelector('.board-scroll');
    const k = c.width / sc.clientWidth;
    const y0 = Math.max(0, Math.round(((yUnits - 0.1) * sc.clientWidth - sc.scrollTop) * k));
    const y1 = Math.min(c.height, Math.round(((yUnits + 0.1) * sc.clientWidth - sc.scrollTop) * k));
    if (y1 <= y0) return 0;
    const d = c.getContext('2d').getImageData(0, y0, c.width, y1 - y0).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return n;
  }, [yUnits]);
  const savedBoard = (acct) => {
    const row = [...acct.db.rows.values()].find((r) => r.kind === 'board');
    const file = row && acct.db.files.get(row.file_path);
    return file ? { row, data: JSON.parse(file.bytes.toString('utf8')) } : null;
  };
  const colourIs = (got, want) => Boolean(got) && got.every((v, i) => Math.abs(v - want[i]) <= 8);
  // A PDF page is shown light on dark: its lightness is turned round, and it keeps its hue (its strongest colour stays the strongest).
  const darkPageIs = (page, y, want, what) => until(async () => { const got = await paperAt(page, y); return Boolean(got) && !colourIs(got, want) && Math.max(...got) - Math.min(...got) > 15 && got.indexOf(Math.max(...got)) === want.indexOf(Math.max(...want)); }, what, 30000);
  const paperIs = (page, y, want, what) => until(async () => colourIs(await paperAt(page, y), want), what, 30000);

  await test('write on a PDF: the owner copy opens a PDF as the paper of a whiteboard, writing and adding pages work and are saved, and the same board comes back on another device', async () => {
    const acct = fakeAccounts();
    const A4 = 1.4142;
    const pdf = makePdf([0, 1, 2].map((i) => ({ width: 595, height: 842, color: PAGE_COLOURS[i] })));
    const one = await openSite(browser, site, acct, { path: '/owner.html', signedInAs: 'user-1' });
    let two = null;
    let student = null;
    try {
      const { page } = one;
      await importPdf(page, 'past paper.pdf', pdf);
      await openFileNote(page, 'past paper');
      await page.waitForSelector('[data-action="write-on-pdf"]');
      assert.equal(await page.locator('[data-action="write-on-pdf"]').textContent(), 'Write on this PDF');
      await page.click('[data-action="write-on-pdf"]');
      await page.waitForSelector('.board-ink');
      await page.waitForSelector('[data-action="add-page"]');
      await darkPageIs(page, 0.3, PAGE_COLOURS[0], 'page 1 of the PDF behind the pen');
      assert.match(await page.locator('.board-page').textContent(), /Page 1 of 3/);
      assert.equal(await page.locator('[data-action="save-png"]').isVisible(), false, 'no Save PNG: it would leave the PDF out');
      assert.equal(await page.locator('.notes-fields input[placeholder="Title"]').inputValue(), 'past paper', 'the note keeps the PDF\'s own title');
      // one note: the PDF with its writing, not a PDF and a second note beside it
      assert.equal(await page.locator('.note-item').count(), 1, 'the list has one note');
      assert.equal(await page.locator('.note-item').getAttribute('data-kind'), 'file');
      await page.waitForSelector('.note-item .note-written');
      assert.equal(await page.locator('.note-item .note-written').textContent(), 'Written on');

      // write on page 1, then on page 2 (the board is W pixels wide, so a place at 0.5 units down is 0.5 * W pixels down)
      const W = await page.locator('.board-scroll').evaluate((e) => e.clientWidth);
      await drag(page, [0.25 * W, 0.45 * W], [0.8 * W, 0.6 * W]);
      await until(async () => (await inkAt(page, 0.52)) > 50, 'the stroke on page 1');
      await until(() => savedBoard(acct)?.data.pdf?.pages.length === 3, 'the board saved with its three pages', 30000);
      const first = savedBoard(acct);
      assert.equal(first.data.v, 2);
      assert.equal(first.data.items.length, 1);
      assert.deepEqual(first.data.pdf.pages.map((p) => [p.s, p.n]), [['p', 1], ['p', 2], ['p', 3]]);
      assert.ok(first.data.pdf.pages.every((p) => Math.abs(p.a - A4) < 0.001), 'the page shapes come from the PDF');
      assert.match(first.row.file_name, /^pdf-.+\.json$/, 'the link back to the PDF note is the file name');
      await scrollBoardTo(page, 1.4342 + 0.05);
      await darkPageIs(page, 1.4342 + 0.3, PAGE_COLOURS[1], 'page 2 of the PDF');
      assert.match(await page.locator('.board-page').textContent(), /Page 2 of 3/);
      await drag(page, [0.25 * W, 0.45 * W], [0.8 * W, 0.6 * W]);
      await until(() => savedBoard(acct)?.data.items.length === 2, 'the second stroke saved', 30000);
      const y2 = savedBoard(acct).data.items[1].p[1];
      assert.ok(y2 > 1.5 && y2 < 2.4, `the second stroke is on page 2 (${y2})`);

      // insert a page after page 1: the writing on page 2 moves down with it, the writing on page 1 stays
      await scrollBoardTo(page, 0);
      await page.click('[data-action="insert-page"]');
      await until(() => savedBoard(acct)?.data.pdf.pages.length === 4, 'four pages saved', 30000);
      let b = savedBoard(acct).data;
      assert.deepEqual(b.pdf.pages.map((p) => p.s), ['p', 'b', 'p', 'p']);
      assert.ok(Math.abs(b.items[0].p[1] - first.data.items[0].p[1]) < 1e-9, 'writing on page 1 stayed');
      assert.ok(Math.abs(b.items[1].p[1] - (y2 + A4 + 0.02)) < 0.002, `writing on page 2 moved down a page (${b.items[1].p[1]})`);
      // and undo takes the page away and puts the writing back; redo does it again
      await page.click('[data-action="undo"]');
      await until(() => savedBoard(acct)?.data.pdf.pages.length === 3, 'three pages again', 30000);
      assert.ok(Math.abs(savedBoard(acct).data.items[1].p[1] - y2) < 1e-9, 'undo put the writing back');
      await page.click('[data-action="redo"]');
      await until(() => savedBoard(acct)?.data.pdf.pages.length === 4, 'four pages again', 30000);
      // extend the PDF: a page at the end, written on
      await page.click('[data-action="add-page"]');
      await until(() => savedBoard(acct)?.data.pdf.pages.length === 5, 'a page added at the end', 30000);
      assert.deepEqual(savedBoard(acct).data.pdf.pages.map((p) => p.s), ['p', 'b', 'p', 'p', 'b']);
      assert.match(await page.locator('.board-page').textContent(), /of 5/);
      const total = 5 * (A4 + 0.02); // five pages of A4 shape and five gaps
      await page.waitForFunction(() => document.querySelector('.board-scroll').scrollHeight > 0);
      const sheetUnits = await page.evaluate(() => document.querySelector('.board-scroll').scrollHeight / document.querySelector('.board-scroll').clientWidth);
      assert.ok(Math.abs(sheetUnits - total) < 0.05, `the board is as tall as its five pages (${sheetUnits} vs ${total})`);
      // the scroll bar beside the board shows how much of the five pages is in view: its thumb is that share of the bar
      const thumbShare = () => page.evaluate(() => {
        const sc = document.querySelector('.board-scroll');
        const rail = document.querySelector('.board-editor .side-scroll');
        const t = rail.querySelector('.side-thumb').getBoundingClientRect().height;
        const r = rail.getBoundingClientRect().height;
        return { gap: Math.abs(t - Math.max(48, (r * sc.clientHeight) / sc.scrollHeight)), t, r };
      });
      await until(async () => (await thumbShare()).gap < 3, 'the scroll bar thumb to match the five pages');
      await scrollBoardTo(page, 4 * (A4 + 0.02) + 0.3);
      await paperIs(page, 4 * (A4 + 0.02) + 0.3, [10, 10, 12], 'the new last page is a blank black page');
      await drag(page, [0.2 * W, 0.35 * W], [0.7 * W, 0.5 * W]);
      await until(() => savedBoard(acct)?.data.items.length === 3, 'writing on the new last page saved', 30000);
      assert.ok(savedBoard(acct).data.items[2].p[1] > 4 * (A4 + 0.02), 'it is on the fifth page');
      assert.deepEqual(acct.db.refused, [], 'the account service refused nothing');
      noErrors(one);

      // another device: one note in the list, and it opens straight into the writing
      await one.close();
      two = await openSite(browser, site, acct, { path: '/owner.html', signedInAs: 'user-1' });
      await two.page.waitForSelector('.note-item .note-written');
      assert.equal(await two.page.locator('.note-item').count(), 1, 'one note, not a PDF and a whiteboard');
      await openFileNote(two.page, 'past paper');
      await two.page.waitForSelector('[data-action="add-page"]');
      await until(async () => /Page 1 of 5/.test(await two.page.locator('.board-page').textContent()), 'the page number, which is empty until the board has been laid out');
      await darkPageIs(two.page, 0.3, PAGE_COLOURS[0], 'page 1 on the second device');
      await until(async () => (await inkAt(two.page, 0.52)) > 50, 'page 1 writing on the second device');
      assert.equal([...acct.db.rows.values()].filter((r) => r.kind === 'board').length, 1, 'no second board was made');
      noErrors(two);

      // the original PDF is still there, untouched, and one press brings the writing back
      await two.page.click('[data-action="show-original"]');
      await two.page.waitForSelector('.note-pdf, .pdf-reader');
      assert.equal(await two.page.locator('[data-action="write-on-pdf"]').textContent(), 'Back to my writing');
      assert.equal(await two.page.locator('[data-action="add-page"]').count(), 0, 'the original has no writing tools');
      const pdfRow = [...acct.db.rows.values()].find((r) => r.kind === 'file');
      assert.ok(acct.db.files.get(pdfRow.file_path).bytes.equals(pdf), 'the PDF in the account is byte for byte what was imported');
      await two.page.click('[data-action="write-on-pdf"]');
      await two.page.waitForSelector('[data-action="add-page"]');
      assert.equal(await two.page.locator('.note-item').count(), 1, 'still one note');
      assert.equal([...acct.db.rows.values()].filter((r) => r.kind === 'board').length, 1, 'and still one board');

      // deleting the note takes the PDF and the writing away together
      const mine = [...acct.db.rows.values()].map((r) => r.file_path); // the two files the notes point at (an old version of a file a fast second save left behind is not this feature's)
      assert.equal(mine.length, 2);
      await two.page.click('[data-action="delete"]');
      assert.match(await two.page.locator('.notes-confirm-text').textContent(), /PDF and the writing/);
      await two.page.click('[data-action="confirm-delete"]');
      await until(() => acct.db.rows.size === 0 && mine.every((path) => !acct.db.files.has(path)), 'the PDF and its writing deleted from the account', 30000);
      assert.equal(await two.page.locator('.note-item').count(), 0, 'the list is empty');
      await two.close();
      two = null;

      // the students' copy has no such button
      student = await openSite(browser, site, fakeAccounts(), { signedInAs: 'user-2' });
      await importPdf(student.page, 'theirs.pdf', pdf);
      await openFileNote(student.page, 'theirs');
      await student.page.waitForSelector('[data-action="download-file"]');
      assert.equal(await student.page.locator('[data-action="write-on-pdf"]').count(), 0);
    } finally { await one.close().catch(() => {}); if (two) await two.close(); if (student) await student.close(); }
  });

  await test('write on a PDF: if the PDF is gone but its writing is still in the account, the writing is listed as a whiteboard and opens with the reason', async () => {
    const acct = fakeAccounts();
    const pdf = makePdf([{ width: 595, height: 842, color: PAGE_COLOURS[0] }]);
    const one = await openSite(browser, site, acct, { path: '/owner.html', signedInAs: 'user-1' });
    let two = null;
    try {
      const { page } = one;
      await importPdf(page, 'gone paper.pdf', pdf);
      await openFileNote(page, 'gone paper');
      await page.click('[data-action="write-on-pdf"]');
      await page.waitForSelector('[data-action="add-page"]');
      const W = await page.locator('.board-scroll').evaluate((e) => e.clientWidth);
      await drag(page, [0.25 * W, 0.45 * W], [0.8 * W, 0.6 * W]);
      await until(() => savedBoard(acct)?.data.items.length === 1, 'the stroke saved', 30000);
      await one.close();
      // the PDF's row and file go (deleted by an older page, or by hand); the writing stays
      const [key, row] = [...acct.db.rows.entries()].find(([, r]) => r.kind === 'file');
      acct.db.rows.delete(key);
      acct.db.files.delete(row.file_path);
      two = await openSite(browser, site, acct, { path: '/owner.html', signedInAs: 'user-1' });
      await two.page.waitForSelector('.note-item[data-kind="board"]');
      assert.equal(await two.page.locator('.note-item').count(), 1, 'the writing is listed, on its own');
      assert.equal(await two.page.locator('.note-item .note-written').count(), 0, 'as a whiteboard, not as a PDF written on');
      await two.page.click('.note-item[data-kind="board"]');
      await two.page.waitForSelector('[data-action="add-page"]');
      await until(async () => /PDF/.test(await two.page.locator('.board-pdfnote').textContent()), 'the board to say its PDF is gone');
      await until(async () => (await inkAt(two.page, 0.52)) > 50, 'the writing still shows');
      noErrors(two);
    } finally { await one.close().catch(() => {}); if (two) await two.close(); }
  });

} finally {
  await browser.close();
  await site.close();
}
done();
