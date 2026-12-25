// The drawing tools of the whiteboard and the sketch pad in a real browser (headless Chromium): both have the same tools (pen, highlighter, eraser,
// shapes, ruler, hand) on the same black page, the same colours, and the sketch pad draws shapes, uses the
// ruler, redoes, and has paper like the whiteboard. The keyboard shortcuts of the sketch pad are checked too.
// Needs Playwright (npm i playwright, or the Claude Code on the web image). Run with:  node tests/browser/draw-ui.mjs
// ONLY="shapes" node tests/browser/draw-ui.mjs runs just the checks whose name contains that text. Skips with a message when Playwright is not
// installed. A real stylus or finger on a real tablet is not covered: the touch checks send the same pointer events a touch screen sends.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { counter } from '../_sections.mjs';
import { ROOT, playwright, serveSite, fakeAccounts, openSite } from './harness.mjs';

const pw = playwright();
if (!pw) { console.log('Playwright is not installed: browser checks skipped.'); process.exit(0); }

const { test: runTest, done } = counter();
const test = (name, fn) => (process.env.ONLY && !name.includes(process.env.ONLY) ? undefined : runTest(name, fn));
const site = await serveSite();
const browser = await pw.chromium.launch();
const fake = fakeAccounts();
const noErrors = (s) => assert.deepEqual(s.errors, [], `the page reported errors:\n${s.errors.join('\n')}`);
const VIEW = { width: 1100, height: 1900 }; // tall, so the whole pad is inside the window for the mouse

const WB = { name: 'whiteboard', ink: '.board-ink', over: '.board-over', root: '.board-editor' };
const SK = { name: 'sketch pad', ink: '#sketch-canvas', over: '.pad-over', root: '#sketch-root' };
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));

async function openBoard(opts = {}) {
  const s = await openSite(browser, site, fake, { viewport: VIEW, ...opts });
  await s.page.click('#note-new-board');
  await s.page.waitForSelector('.board-ink');
  await s.page.waitForFunction(() => { const c = document.querySelector('.board-ink'); return c && c.width > 0; });
  await s.page.click('[data-action="more"]'); // every colour, the hex box and the sizes
  return s;
}
async function openSketch(opts = {}) {
  const s = await openSite(browser, site, fake, { viewport: VIEW, goToNotes: false, ...opts });
  await s.page.evaluate(() => { window.location.hash = '#sketch'; });
  await s.page.waitForSelector('#sketch-canvas');
  await s.page.waitForSelector('#sketch-root .board-bar');
  await s.page.waitForFunction(() => { const c = document.querySelector('#sketch-canvas'); return c && c.width > 0; });
  await s.page.click('[data-action="more"]');
  return s;
}

// The colour (and see-through-ness) of the pixel at x, y (CSS pixels from the top left of the canvas), and whether anything is drawn within r pixels of it.
const pixel = (page, sel, x, y) => page.evaluate(async ([sel, x, y]) => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const c = document.querySelector(sel);
  const k = c.width / c.getBoundingClientRect().width;
  return [...c.getContext('2d').getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data];
}, [sel, x, y]);
const inkNear = (page, sel, x, y, r = 3) => page.evaluate(async ([sel, x, y, r]) => {
  await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
  const c = document.querySelector(sel);
  const k = c.width / c.getBoundingClientRect().width;
  const x0 = Math.max(0, Math.round((x - r) * k));
  const y0 = Math.max(0, Math.round((y - r) * k));
  const w = Math.max(1, Math.round(2 * r * k));
  const d = c.getContext('2d').getImageData(x0, y0, w, w).data;
  let best = 0;
  for (let i = 3; i < d.length; i += 4) best = Math.max(best, d[i]);
  return best > 60;
}, [sel, x, y, r]);
// The strongest colour of the ink around a point, so a line's centre can be read without caring about half a pixel.
const colourNear = (page, sel, x, y, r = 2) => page.evaluate(async ([sel, x, y, r]) => {
  await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
  const c = document.querySelector(sel);
  const k = c.width / c.getBoundingClientRect().width;
  const d = c.getContext('2d').getImageData(Math.max(0, Math.round((x - r) * k)), Math.max(0, Math.round((y - r) * k)), Math.max(1, Math.round(2 * r * k)), Math.max(1, Math.round(2 * r * k))).data;
  let best = [0, 0, 0, 0];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > best[3]) best = [d[i], d[i + 1], d[i + 2], d[i + 3]];
  return best;
}, [sel, x, y, r]);
const bounds = (page, sel) => page.evaluate(async (sel) => {
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const c = document.querySelector(sel);
  const k = c.width / c.getBoundingClientRect().width;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1, n = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 0) { n++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  return { n, minX: minX / k, maxX: maxX / k, minY: minY / k, maxY: maxY / k };
}, sel);
async function drag(page, sel, from, to, steps = 12, hold = null) {
  const box = await page.locator(sel).boundingBox();
  await page.mouse.move(box.x + from[0], box.y + from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + to[0], box.y + to[1], { steps });
  if (hold) await hold();
  await page.mouse.up();
}
const TOOLS = ['pen', 'hi', 'er', 'shape', 'ruler', 'hand'];
const TOOL_NAMES = ['Pen', 'Highlighter', 'Eraser', 'Shapes', 'Ruler', 'Hand (scrolls the page)'];
const paperNow = (page) => page.locator('#sketch-root [data-action="paper"]').getAttribute('data-paper');
async function pickPaper(page, want) { for (let i = 0; i < 3 && (await paperNow(page)) !== want; i++) await page.click('#sketch-root [data-action="paper"]'); assert.equal(await paperNow(page), want); }
const tool = (page, name) => page.click(`[data-tool="${name}"]`);
const pressed = (page, sel) => page.locator(sel).getAttribute('aria-pressed');
const squares = (page, root) => page.locator(`${root} .colour-square`);
const square = (page, root, name) => page.locator(`${root} .colour-square[aria-label="${name}"]`);
const hexBox = (page, root) => page.locator(`${root} input.colour-hex`);
const RED = [255, 92, 122];
const BLUE = [95, 176, 255];
const near = (got, want, what, tol = 6) => assert.ok(got[3] > 200 && want.every((v, i) => Math.abs(got[i] - v) <= tol), `${what}: got rgba(${got.join(', ')}), wanted rgb(${want.join(', ')})`);

try {
  // ---------------------------------------------------------------- the toolbar
  await test('whiteboard: the tools are Pen, Highlighter, Eraser, Shapes, Ruler and Hand', async () => {
    const s = await openBoard();
    try {
      const { page } = s;
      assert.deepEqual(await page.locator('.board-bar [data-tool]').evaluateAll((els) => els.map((e) => e.dataset.tool)), TOOLS);
      assert.deepEqual(await page.locator('.board-bar [data-tool]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))), TOOL_NAMES);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('sketch pad: the toolbar is the whiteboard’s: the same tools in the same groups, Undo and Redo, paper, and the extras the pad has on top', async () => {
    const s = await openSketch();
    try {
      const { page } = s;
      assert.deepEqual(await page.locator('#sketch-root .board-bar [data-tool]').evaluateAll((els) => els.map((e) => e.dataset.tool)), TOOLS);
      assert.deepEqual(await page.locator('#sketch-root .board-bar [data-tool]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))), TOOL_NAMES);
      assert.equal(await pressed(page, '[data-tool="pen"]'), 'true');
      assert.ok(await page.locator('#sketch-root .board-bar').evaluate((el) => el.classList.contains('pad-bar')), 'it is the same toolbar class as the whiteboard');
      for (const sel of ['[data-action="paper"]', '[data-action="fingers"]', '[data-action="undo"]', '[data-action="redo"]', '[data-action="clear"]', '[data-action="save-png"]', 'input[aria-label="Line width"]', '[data-action="fullscreen"]']) {
        assert.equal(await page.locator(`#sketch-root .board-bar ${sel}`).count(), 1, sel);
      }
      assert.equal(await page.locator('#sketch-root .board-bar select[aria-label="Shape"]').isVisible(), false, 'the shape list shows when Shapes is chosen');
      assert.equal(await page.locator('#sketch-root .board-bar [data-action="hide-ruler"]').isVisible(), false);
      assert.equal(await page.locator('#sketch-root .board-bar input[aria-label="Eraser size"]').isVisible(), false);
      await tool(page, 'shape');
      assert.equal(await page.locator('#sketch-root select[aria-label="Shape"]').isVisible(), true);
      assert.deepEqual(await page.locator('#sketch-root select[aria-label="Shape"] option').allTextContents(), ['Line', 'Arrow', 'Rectangle', 'Oval', 'Triangle']);
      assert.equal(await page.locator('#sketch-root [data-action="snap"]').isVisible(), true);
      await tool(page, 'er');
      assert.equal(await page.locator('#sketch-root input[aria-label="Eraser size"]').isVisible(), true);
      assert.equal(await page.locator('#sketch-root input[aria-label="Line width"]').isVisible(), false);
      assert.equal(await page.locator('#sketch-root button:has-text("Keyboard shortcuts")').count(), 1, 'the pad keeps its own extras');
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- the colour grid
  for (const T of [WB, SK]) {
    await test(`${T.name}: a colour grid of 24 squares and a hex box take the place of the coloured circles`, async () => {
      const s = T === WB ? await openBoard() : await openSketch();
      try {
        const { page } = s;
        assert.equal(await page.locator(`${T.root} .swatch`).count(), 0, 'no coloured circles are left');
        assert.equal(await squares(page, T.root).count(), 24);
        assert.deepEqual(await squares(page, T.root).evaluateAll((els) => els.slice(0, 5).map((e) => e.getAttribute('aria-label'))), ['White', 'Blue', 'Red', 'Green', 'Yellow']);
        assert.equal(await page.locator(`${T.root} .colour-picker[role="group"]`).count(), 1);
        assert.equal(await hexBox(page, T.root).count(), 1);
        assert.equal(await hexBox(page, T.root).getAttribute('aria-label'), 'Colour as a hex code');
        assert.equal(await hexBox(page, T.root).inputValue(), '#f5f5f7', 'it starts on white');
        assert.equal(await pressed(page, `${T.root} .colour-square[aria-label="White"]`), 'true');
        // the squares are real squares, big enough to hit
        const b = await squares(page, T.root).first().boundingBox();
        assert.ok(Math.abs(b.width - b.height) < 1 && b.width >= 20, `a square of ${b.width} by ${b.height}`);
        const colours = await squares(page, T.root).evaluateAll((els) => els.map((e) => [e.dataset.colour, getComputedStyle(e).backgroundColor]));
        assert.equal(new Set(colours.map((c) => c[0])).size, 24);
        // the keyboard: one Tab stop for the whole grid, arrow keys move inside it, Enter chooses
        assert.equal(await page.locator(`${T.root} .colour-square[tabindex="0"]`).count(), 1, 'one Tab stop, not 24');
        assert.equal(await square(page, T.root, 'White').getAttribute('tabindex'), '0', 'on the colour in use');
        await square(page, T.root, 'White').focus();
        await page.keyboard.press('ArrowRight');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Blue');
        await page.keyboard.press('ArrowDown');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Sky blue', 'down is the next row');
        for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Teal', 'left from the start of a row goes on to the end of the row above');
        await page.keyboard.press('ArrowUp');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Teal', 'up from the top row stays where it is');
        await page.keyboard.press('End');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Orange');
        await page.keyboard.press('Home');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        assert.equal(await hexBox(page, T.root).inputValue(), '#7dd3fc', 'Enter on Sky blue chooses it');
        assert.equal(await square(page, T.root, 'Sky blue').getAttribute('tabindex'), '0', 'and the Tab stop follows the colour');
        assert.equal(await page.locator(`${T.root} .colour-square[tabindex="0"]`).count(), 1);
        noErrors(s);
      } finally { await s.close(); }
    });

    await test(`${T.name}: choosing a square draws in that colour, and the hex box shows it`, async () => {
      const s = T === WB ? await openBoard() : await openSketch();
      try {
        const { page } = s;
        await square(page, T.root, 'Red').click();
        assert.equal(await pressed(page, `${T.root} .colour-square[aria-label="Red"]`), 'true');
        assert.equal(await pressed(page, `${T.root} .colour-square[aria-label="White"]`), 'false');
        assert.equal(await hexBox(page, T.root).inputValue(), '#ff5c7a');
        await drag(page, T.ink, [100, 120], [300, 120]);
        near(await colourNear(page, T.ink, 200, 120), RED, 'a stroke in the colour that was chosen');
        await square(page, T.root, 'Blue').click();
        await drag(page, T.ink, [100, 160], [300, 160]);
        near(await colourNear(page, T.ink, 200, 160), BLUE, 'and the next one in the next colour');
        near(await colourNear(page, T.ink, 200, 120), RED, 'the first one keeps its colour');
        noErrors(s);
      } finally { await s.close(); }
    });

    await test(`${T.name}: a hex code typed in the box is used at once, a short one when Enter is pressed, and a wrong one is refused without changing the colour`, async () => {
      const s = T === WB ? await openBoard() : await openSketch();
      try {
        const { page } = s;
        const box = hexBox(page, T.root);
        await box.fill('#00ff00');
        assert.equal(await box.getAttribute('aria-invalid'), 'false');
        assert.equal(await squares(page, T.root).evaluateAll((els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').length), 0, 'a colour that is not in the grid leaves every square unpressed');
        await drag(page, T.ink, [100, 120], [300, 120]);
        near(await colourNear(page, T.ink, 200, 120), [0, 255, 0], 'the typed colour');
        // without the #, and in capitals
        await box.fill('5FB0FF');
        await drag(page, T.ink, [100, 160], [300, 160]);
        near(await colourNear(page, T.ink, 200, 160), BLUE, 'without the #');
        assert.equal(await pressed(page, `${T.root} .colour-square[aria-label="Blue"]`), 'true', 'a typed colour that is in the grid presses its square');
        // a short code waits for Enter (while it is typed it might be the start of a longer one)
        const sample = () => page.locator(`${T.root} .colour-sample`).evaluate((e) => getComputedStyle(e).backgroundColor);
        await box.fill('f0f');
        assert.equal(await sample(), 'rgb(95, 176, 255)', 'f0f is not used yet: it might be the start of a longer code');
        await box.press('Enter');
        assert.equal(await box.inputValue(), '#ff00ff', 'the box shows the six digits');
        assert.equal(await sample(), 'rgb(255, 0, 255)');
        await drag(page, T.ink, [100, 240], [300, 240]);
        near(await colourNear(page, T.ink, 200, 240), [255, 0, 255], 'after Enter');
        // pressing on the drawing area leaves the box, which takes a short code that was waiting and gives the keys back
        await box.fill('abc');
        await drag(page, T.ink, [100, 200], [300, 200]);
        near(await colourNear(page, T.ink, 200, 200), [170, 187, 204], 'the code that was waiting is used for the very stroke that left the box');
        assert.equal(await box.inputValue(), '#aabbcc');
        assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('colour-hex')), false, 'the box no longer has the keyboard');
        // a wrong code: marked, the colour stays, and leaving the box puts the colour back in it
        await box.fill('#12');
        await box.fill('purple');
        assert.equal(await box.getAttribute('aria-invalid'), 'true');
        await drag(page, T.ink, [100, 280], [300, 280]);
        near(await colourNear(page, T.ink, 200, 280), [170, 187, 204], 'the colour did not change');
        await page.locator(`${T.root} .colour-square[aria-label="White"]`).focus();
        assert.equal(await box.inputValue(), '#aabbcc', 'the wrong text is put right when the box is left');
        assert.equal(await box.getAttribute('aria-invalid'), 'false');
        // clicking into the box and out again with nothing changed must not change the tool
        await tool(page, 'er');
        await box.focus();
        await page.keyboard.press('Tab');
        assert.equal(await pressed(page, '[data-tool="er"]'), 'true', 'the eraser is still the tool');
        await tool(page, 'hand');
        await box.focus();
        await box.press('Enter');
        assert.equal(await pressed(page, '[data-tool="pen"]'), 'true', 'but Enter in the box means "use this colour", so it goes back to drawing');
        noErrors(s);
      } finally { await s.close(); }
    });
  }

  await test('sketch pad: the keys 1 to 5 pick the first five squares, and typing in the hex box does not trigger a shortcut', async () => {
    const s = await openSketch();
    try {
      const { page } = s;
      await page.locator('body').click({ position: { x: 5, y: 5 } });
      await page.keyboard.press('3');
      assert.equal(await pressed(page, '#sketch-root .colour-square[aria-label="Red"]'), 'true');
      await drag(page, '#sketch-canvas', [100, 120], [300, 120]);
      near(await colourNear(page, '#sketch-canvas', 200, 120), RED, 'the key 3 is the third square');
      await page.keyboard.press('e');
      assert.equal(await pressed(page, '[data-tool="er"]'), 'true');
      await page.keyboard.press('2');
      assert.equal(await pressed(page, '[data-tool="pen"]'), 'true', 'a colour key goes back to drawing');
      assert.equal(await pressed(page, '#sketch-root .colour-square[aria-label="Blue"]'), 'true');
      const hints = await page.locator('#sketch-root .ink-colour[data-key]').evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.dataset.key}`));
      assert.deepEqual(hints, ['White=1', 'Blue=2', 'Red=3', 'Green=4', 'Yellow=5'], 'the five colours on the toolbar show their key');
      // typing a hex code is typing, not shortcuts: e and the digits stay in the box, the tool does not change
      await hexBox(page, '#sketch-root').fill('');
      await hexBox(page, '#sketch-root').focus();
      await page.keyboard.type('e1d4ed8');
      assert.equal(await hexBox(page, '#sketch-root').inputValue(), 'e1d4ed8');
      assert.equal(await pressed(page, '[data-tool="pen"]'), 'true', 'e typed in the box did not pick the eraser');
      assert.equal(await pressed(page, '[data-tool="er"]'), 'false');
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- shapes on the sketch pad
  await test('sketch pad: shapes. A rectangle, an oval, a triangle, an arrow and a line are drawn where they were dragged, with the length or sides shown while dragging', async () => {
    const s = await openSketch();
    try {
      const { page } = s;
      const ink = '#sketch-canvas';
      await tool(page, 'shape');
      const pick = (v) => page.selectOption('#sketch-root select[aria-label="Shape"]', v);
      // rectangle from (100,100) to (300,220)
      await pick('rect');
      await drag(page, ink, [100, 100], [300, 220], 8, async () => assert.match(await page.locator('#sketch-root .board-readout').textContent(), /Width \d+\.\d · Height \d+\.\d/));
      assert.ok(await inkNear(page, ink, 200, 100) && await inkNear(page, ink, 200, 220) && await inkNear(page, ink, 100, 160) && await inkNear(page, ink, 300, 160), 'all four sides');
      assert.equal(await inkNear(page, ink, 200, 160), false, 'the inside is empty');
      assert.equal(await inkNear(page, ink, 94, 94, 2), false, 'outside the corner is empty');
      const corner = await colourNear(page, ink, 300, 220, 1);
      assert.ok(corner[3] > 200, 'a corner in the middle of the path is filled in, it is not rounded off');
      await page.click('[data-action="undo"]');
      assert.equal((await bounds(page, ink)).n, 0, 'the whole rectangle is one step of Undo');
      await page.click('[data-action="redo"]');
      assert.ok(await inkNear(page, ink, 200, 100), 'and Redo brings the whole of it back');
      await page.click('[data-action="undo"]');
      // oval in the same box
      await pick('oval');
      await drag(page, ink, [100, 100], [300, 220]);
      assert.ok(await inkNear(page, ink, 300, 160) && await inkNear(page, ink, 100, 160) && await inkNear(page, ink, 200, 100) && await inkNear(page, ink, 200, 220), 'it touches the four sides of the box');
      assert.equal(await inkNear(page, ink, 200, 160), false, 'the inside is empty');
      assert.equal(await inkNear(page, ink, 104, 104, 3), false, 'and the corners of the box are not drawn');
      await page.click('[data-action="undo"]');
      // triangle
      await pick('triangle');
      await drag(page, ink, [100, 100], [300, 220]);
      assert.ok(await inkNear(page, ink, 200, 100) && await inkNear(page, ink, 150, 220) && await inkNear(page, ink, 250, 220) && await inkNear(page, ink, 150, 160), 'the point at the top, the base, and a slanted side');
      assert.equal(await inkNear(page, ink, 104, 104, 3), false, 'the top left corner of the box is outside the triangle');
      await page.click('[data-action="undo"]');
      // arrow: a line with a head at the end it was dragged to
      await pick('arrow');
      await drag(page, ink, [100, 160], [300, 160]);
      assert.ok(await inkNear(page, ink, 200, 160), 'the line');
      const head = await bounds(page, ink);
      assert.ok(head.maxY - head.minY > 10, `the head makes it taller than a line (${head.maxY - head.minY}px)`);
      assert.ok(head.maxX < 303 && head.minX > 97, 'and the head does not stick out past the tip');
      await page.click('[data-action="undo"]');
      // line, with and without Snap
      await pick('line');
      await drag(page, ink, [100, 100], [300, 118], 6, async () => assert.match(await page.locator('#sketch-root .board-readout').textContent(), /Length \d+\.\d · Angle -?\d+\.\d°/));
      const slanted = await bounds(page, ink);
      assert.ok(slanted.maxY - slanted.minY > 12, 'a slanted line stays slanted');
      await page.click('[data-action="undo"]');
      await page.click('#sketch-root [data-action="snap"]');
      assert.equal(await pressed(page, '#sketch-root [data-action="snap"]'), 'true');
      await drag(page, ink, [100, 100], [300, 118], 6);
      const snapped = await bounds(page, ink);
      assert.ok(snapped.maxY - snapped.minY < 9, `Snap turns it to the nearest 15 degrees, so it is flat (${snapped.maxY - snapped.minY}px)`);
      await page.click('[data-action="undo"]');
      // a tap is not a shape
      await drag(page, ink, [150, 150], [150, 150], 1);
      assert.equal((await bounds(page, ink)).n, 0, 'a tap with a shape tool draws nothing');
      assert.equal(await page.locator('[data-action="undo"]').isDisabled(), true, 'and is not a step of Undo');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('sketch pad: a shape is drawn in the colour and width chosen, and the eraser rubs it out like any other ink', async () => {
    const s = await openSketch();
    try {
      const { page } = s;
      const ink = '#sketch-canvas';
      await square(page, '#sketch-root', 'Red').click();
      await tool(page, 'shape');
      await page.selectOption('#sketch-root select[aria-label="Shape"]', 'rect');
      await page.locator('#sketch-root input[aria-label="Line width"]').fill('10'); // 0.0088 of the width of the pad
      await drag(page, ink, [100, 100], [300, 220]);
      near(await colourNear(page, ink, 200, 100, 1), RED, 'red shape');
      assert.ok(await inkNear(page, ink, 200, 103.2, 1), 'the edge is inked more than three pixels below its middle (a medium line would not be)');
      assert.equal(await pressed(page, '[data-tool="shape"]'), 'true', 'choosing a colour keeps the Shapes tool');
      await tool(page, 'er');
      await drag(page, ink, [200, 60], [200, 140], 10);
      assert.equal(await inkNear(page, ink, 200, 100, 1), false, 'the eraser took out the top edge where it crossed it');
      assert.ok(await inkNear(page, ink, 100, 160), 'and left the rest');
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- the ruler
  await test('sketch pad: the ruler can be moved and turned, a pen or shape started on its edge comes out straight along it, and Hide ruler takes it away', async () => {
    const s = await openSketch();
    try {
      const { page } = s;
      const ink = '#sketch-canvas';
      assert.equal((await bounds(page, '.pad-over')).n, 0, 'no ruler to begin with');
      await tool(page, 'ruler');
      assert.match(await page.locator('#sketch-root .board-hint').textContent(), /Ruler:/);
      const ruler = await bounds(page, '.pad-over');
      assert.ok(ruler.n > 1000, 'the ruler is drawn on the overlay');
      assert.equal((await bounds(page, ink)).n, 0, 'and not on the ink: it is never part of the drawing');
      const edge = ruler.minY + 1;
      await tool(page, 'pen');
      await drag(page, ink, [ruler.minX + 80, edge + 2], [ruler.maxX - 120, edge + 70]);
      const snapped = await bounds(page, ink);
      assert.ok(snapped.maxY - snapped.minY < 9, `drawn along the ruler it is straight (${snapped.maxY - snapped.minY}px tall)`);
      assert.ok(snapped.maxX - snapped.minX > ruler.maxX - ruler.minX - 260, 'and runs the whole way');
      assert.match(await page.locator('#sketch-root .board-readout').textContent(), /Angle 0\.0°/);
      await page.click('[data-action="undo"]');
      await drag(page, ink, [ruler.minX + 80, edge + 40], [ruler.maxX - 120, edge + 110]);
      assert.ok((await bounds(page, ink)).maxY - (await bounds(page, ink)).minY > 40, 'a line that starts well away from the ruler is a free line');
      await page.click('[data-action="undo"]');
      // a shape along the edge too
      await tool(page, 'shape');
      await page.selectOption('#sketch-root select[aria-label="Shape"]', 'line');
      await drag(page, ink, [ruler.minX + 80, edge + 2], [ruler.maxX - 120, edge + 70]);
      assert.ok((await bounds(page, ink)).maxY - (await bounds(page, ink)).minY < 9, 'a line from the Shapes tool follows the edge as well');
      await page.click('[data-action="undo"]');
      // turn it by its round end, move it by its body
      await tool(page, 'ruler');
      const again = await bounds(page, '.pad-over');
      await drag(page, ink, [again.maxX - 18, (again.minY + again.maxY) / 2], [again.maxX - 18, again.minY - 150], 10);
      assert.match(await page.locator('#sketch-root .board-readout').textContent(), /Ruler angle -?\d+\.\d°/);
      assert.doesNotMatch(await page.locator('#sketch-root .board-readout').textContent(), /angle 0\.0°/, 'the ruler turned');
      const rotated = await bounds(page, '.pad-over');
      assert.ok(rotated.maxY - rotated.minY > again.maxY - again.minY + 100, 'and it is drawn turned');
      const cx = (rotated.minX + rotated.maxX) / 2;
      const cy = (rotated.minY + rotated.maxY) / 2;
      await drag(page, ink, [cx, cy], [cx + 60, cy + 40], 6);
      assert.ok(Math.abs((await bounds(page, '.pad-over')).minX - rotated.minX - 60) < 4, 'dragging its body moves it');
      assert.equal((await bounds(page, ink)).n, 0, 'moving and turning the ruler draws nothing');
      assert.equal(await page.locator('[data-action="undo"]').isDisabled(), true, 'and is not a step of Undo');
      // the Ruler button again, and Hide ruler, both take it away
      await page.click('#sketch-root [data-action="hide-ruler"]');
      assert.equal((await bounds(page, '.pad-over')).n, 0);
      assert.equal(await page.locator('#sketch-root .board-hint').textContent(), '');
      assert.equal(await pressed(page, '[data-tool="pen"]'), 'true', 'the pen is back');
      await tool(page, 'ruler');
      assert.ok((await bounds(page, '.pad-over')).n > 1000, 'the Ruler tool brings it back');
      await tool(page, 'ruler');
      assert.equal((await bounds(page, '.pad-over')).n, 0, 'and pressing it again puts it away');
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- undo and redo, clear
  await test('sketch pad: Undo and Redo, with the buttons and with Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z; drawing something new ends the Redo; Clear wipes the sheet and can be undone', async () => {
    const s = await openSketch();
    try {
      const { page } = s;
      const ink = '#sketch-canvas';
      const undo = page.locator('[data-action="undo"]');
      const redo = page.locator('[data-action="redo"]');
      assert.equal(await undo.isDisabled(), true);
      assert.equal(await redo.isDisabled(), true);
      await drag(page, ink, [100, 100], [300, 100]);
      await drag(page, ink, [100, 160], [300, 160]);
      await drag(page, ink, [100, 220], [300, 220]);
      assert.equal(await undo.isDisabled(), false);
      assert.equal(await redo.isDisabled(), true);
      await undo.click();
      await undo.click();
      assert.equal(await redo.isDisabled(), false);
      assert.equal(await inkNear(page, ink, 200, 160), false, 'the second line is gone');
      assert.ok(await inkNear(page, ink, 200, 100));
      await redo.click();
      assert.ok(await inkNear(page, ink, 200, 160), 'Redo gives the second line back first');
      assert.equal(await inkNear(page, ink, 200, 220), false);
      await page.locator('body').click({ position: { x: 5, y: 5 } });
      await page.keyboard.press('Control+Z');
      assert.equal(await inkNear(page, ink, 200, 160), false, 'Ctrl+Z');
      await page.keyboard.press('Control+Y');
      assert.ok(await inkNear(page, ink, 200, 160), 'Ctrl+Y');
      await page.keyboard.press('Control+Z');
      await page.keyboard.press('Control+Shift+Z');
      assert.ok(await inkNear(page, ink, 200, 160), 'Ctrl+Shift+Z is Redo too');
      await page.keyboard.press('Control+Z');
      await drag(page, ink, [100, 300], [300, 300]);
      assert.equal(await redo.isDisabled(), true, 'a new stroke ends the Redo');
      // Clear
      await page.click('[data-action="clear"]');
      assert.equal((await bounds(page, ink)).n, 0, 'one press wipes it');
      assert.equal(await redo.isDisabled(), true);
      await undo.click();
      assert.ok(await inkNear(page, ink, 200, 100), 'and Undo brings it back');
      await undo.click();
      assert.ok(await inkNear(page, ink, 200, 100) && !(await inkNear(page, ink, 200, 300)), 'then goes on one stroke at a time');
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- paper
  await test('sketch pad: paper. Squared and lined paper show behind the ink, plain is blank, and Save PNG puts the paper in the picture', async () => {
    const s = await openSketch();
    try {
      const { page } = s;
      assert.equal(await paperNow(page), 'lined');
      await pickPaper(page, 'plain');
      await frames(page);
      const paper = '.pad-paper'; // the paper layer is see-through except for its lines, the page behind it is black
      const lit = async () => (await bounds(page, paper)).n;
      const whiteOrClear = await lit();
      assert.equal(whiteOrClear, 0, 'plain paper has no lines');
      await pickPaper(page, 'grid');
      await frames(page);
      const grid = await lit();
      assert.ok(grid > whiteOrClear + 500, `squared paper has lines (${grid} marked pixels against ${whiteOrClear})`);
      assert.equal((await bounds(page, '#sketch-canvas')).n, 0, 'the paper is not part of the drawing, so the eraser cannot rub it out');
      await pickPaper(page, 'lined');
      await frames(page);
      const lined = await lit();
      assert.ok(lined > whiteOrClear && lined !== grid, 'lined paper has fewer lines than squared paper');
      await pickPaper(page, 'plain');
      await frames(page);
      assert.equal(await lit(), whiteOrClear, 'plain paper is blank again');
      // the saved picture has the paper in it
      await pickPaper(page, 'grid');
      await drag(page, '#sketch-canvas', [100, 100], [300, 100]);
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="save-png"]')]);
      const bytes = (await import('node:fs')).readFileSync(await download.path());
      const info = await page.evaluate(async (b64) => {
        const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
        const bmp = await createImageBitmap(blob);
        const c = document.createElement('canvas');
        c.width = bmp.width; c.height = bmp.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(bmp, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let faint = 0, white = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i] === 255 && d[i + 1] === 255 && d[i + 2] === 255) white++; else if (d[i] > 150 && d[i + 2] > 200) faint++; }
        return { w: c.width, h: c.height, faint, white };
      }, bytes.toString('base64'));
      assert.ok(info.faint > 200, `the saved picture has the pale blue lines of the squared paper (${info.faint} pixels)`);
      assert.ok(info.white > info.faint, 'on a white page');
      noErrors(s);
    } finally { await s.close(); }
  });


  // ---------------------------------------------------------------- a question's own sheet
  await test('sketch pad: every sheet keeps its own paper, ruler, strokes and Redo, the picture of the question stays on its sheet, and Save PNG names the question', async () => {
    const s = await openSketch();
    try {
      const { page } = s;
      const ink = '#sketch-canvas';
      await page.evaluate(() => { location.hash = '#maths/topics/m-diff-rules'; });
      await page.waitForSelector('.pad-add');
      await page.locator('.pad-add').first().click();
      await page.waitForFunction(() => /Added, with/.test(document.querySelector('.pad-actions [role="status"]').textContent), null, { timeout: 15000 });
      await page.evaluate(() => { location.hash = '#sketch'; });
      await page.waitForSelector('#sketch-root .tray-btn:has-text("Q1")');
      await page.waitForSelector('#sketch-root .q-image');
      await page.waitForFunction(() => { const c = document.querySelector('#sketch-canvas'); return c && c.width > 0; });
      // on the question's sheet: squared paper, a ruler, a rectangle, and one stroke taken back
      await pickPaper(page, 'grid');
      await tool(page, 'shape');
      await page.selectOption('#sketch-root select[aria-label="Shape"]', 'rect');
      await drag(page, ink, [100, 500], [300, 620]);
      await drag(page, ink, [400, 500], [600, 620]);
      await page.click('[data-action="undo"]');
      await tool(page, 'ruler');
      assert.ok((await bounds(page, '.pad-over')).n > 1000);
      assert.equal(await page.locator('[data-action="redo"]').isDisabled(), false);
      assert.ok(await page.locator('#sketch-root .q-image').count() === 1, 'the picture of the question is on the sheet');
      // the free sketch has none of it
      await page.click('#sketch-root .tray-btn:has-text("Free sketch")');
      assert.equal(await paperNow(page), 'lined');
      assert.equal((await bounds(page, '.pad-over')).n, 0, 'no ruler on the free sketch');
      assert.equal((await bounds(page, ink)).n, 0);
      assert.equal(await page.locator('[data-action="redo"]').isDisabled(), true, 'and nothing to redo');
      assert.equal(await page.locator('#sketch-root .board-bar [data-action="hide-ruler"]').isVisible(), false);
      assert.equal(await page.locator('#sketch-root .q-image').count(), 0, 'the picture belongs to the question’s sheet');
      // back again: everything as it was left
      await page.click('#sketch-root .tray-btn:has-text("Q1")');
      assert.equal(await paperNow(page), 'grid');
      assert.ok((await bounds(page, '.pad-over')).n > 1000, 'the ruler is back');
      assert.ok((await bounds(page, '.pad-paper')).n > 500, 'and the squares');
      assert.ok(await inkNear(page, ink, 200, 500), 'and the first rectangle');
      assert.equal(await inkNear(page, ink, 500, 500), false, 'and not the one that was taken back');
      assert.equal(await page.locator('[data-action="redo"]').isDisabled(), false);
      await page.click('[data-action="redo"]');
      assert.ok(await inkNear(page, ink, 500, 500), 'Redo puts it back');
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="save-png"]')]);
      assert.match(download.suggestedFilename(), /^sketch-.*-q1\.png$/);
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- shortcuts
  await test('sketch pad: the keys. L picks Shapes and again goes to the next shape, R shows and hides the ruler, and the shortcuts window lists the new ones under the toolbar’s own names', async () => {
    const s = await openSketch();
    try {
      const { page } = s;
      await page.locator('body').click({ position: { x: 5, y: 5 } });
      await page.keyboard.press('l');
      assert.equal(await pressed(page, '[data-tool="shape"]'), 'true');
      assert.equal(await page.locator('#sketch-root select[aria-label="Shape"]').inputValue(), 'line');
      await page.keyboard.press('l');
      assert.equal(await page.locator('#sketch-root select[aria-label="Shape"]').inputValue(), 'arrow', 'L again is the next shape');
      for (let i = 0; i < 5; i++) await page.keyboard.press('l');
      assert.equal(await page.locator('#sketch-root select[aria-label="Shape"]').inputValue(), 'arrow', 'and round again after the last');
      await page.keyboard.press('r');
      assert.equal(await pressed(page, '[data-tool="ruler"]'), 'true');
      assert.ok((await bounds(page, '.pad-over')).n > 1000, 'R shows the ruler');
      await page.keyboard.press('r');
      assert.equal((await bounds(page, '.pad-over')).n, 0, 'R again puts it away');
      await page.keyboard.press('p');
      assert.equal(await pressed(page, '[data-tool="pen"]'), 'true');
      assert.equal(await page.locator('#sketch-root [data-tool="shape"]').getAttribute('data-key'), 'L');
      assert.equal(await page.locator('#sketch-root [data-tool="ruler"]').getAttribute('data-key'), 'R');
      assert.equal(await page.locator('#sketch-root [data-action="redo"]').getAttribute('data-key'), 'Ctrl+Y');
      await page.click('#sketch-root button:has-text("Keyboard shortcuts")');
      await page.waitForSelector('.keys-dialog[open]');
      const rows = await page.locator('.keys-dialog .keys-label').allTextContents();
      for (const want of ['Shapes', 'Ruler (show or hide it)', 'Redo', 'Colour 1 (White)', 'Colour 5 (Yellow)']) assert.ok(rows.includes(want), `${want} is listed (${rows.join(' | ')})`);
      const groups = await page.locator('.keys-dialog .keys-group').allTextContents();
      assert.ok(groups.includes('Colour') && !groups.includes('Pen colour'), groups.join(', '));
      noErrors(s);
    } finally { await s.close(); }
  });

  // ---------------------------------------------------------------- a finger on a touch screen
  await test('sketch pad on a touch screen: a finger draws a shape, moves the ruler, and a second finger landing at once scrolls instead and leaves no shape behind', async () => {
    const s = await openSketch({ viewport: { width: 1100, height: 900 }, hasTouch: true });
    try {
      const { page } = s;
      const ink = '#sketch-canvas';
      await page.waitForFunction(() => document.documentElement.classList.contains('pad-full'));
      const send = (type, id, x, y) => page.evaluate(([type, id, x, y]) => {
        const c = document.querySelector('#sketch-canvas');
        const r = c.getBoundingClientRect();
        c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: r.left + x, clientY: r.top + y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
      }, [type, id, x, y]);
      await tool(page, 'shape');
      await page.selectOption('#sketch-root select[aria-label="Shape"]', 'rect');
      await send('pointerdown', 1, 100, 100);
      for (let i = 1; i <= 6; i++) await send('pointermove', 1, 100 + i * 30, 100 + i * 18);
      await send('pointerup', 1, 280, 208);
      assert.ok(await inkNear(page, ink, 190, 100) && await inkNear(page, ink, 280, 150), 'a finger drew the rectangle');
      await page.click('[data-action="undo"]');
      // two fingers landing together: the pad scrolls and no rectangle is left behind
      await send('pointerdown', 1, 100, 100);
      await send('pointerdown', 2, 140, 100);
      for (let i = 1; i <= 4; i++) { await send('pointermove', 1, 100, 100 - i * 10); await send('pointermove', 2, 140, 100 - i * 10); }
      await send('pointerup', 1, 100, 60);
      await send('pointerup', 2, 140, 60);
      assert.equal((await bounds(page, ink)).n, 0, 'nothing was drawn by a two-finger scroll');
      assert.equal((await bounds(page, '.pad-over')).n, 0, 'and no half-drawn shape is left on the overlay');
      // the ruler, moved by a finger
      await tool(page, 'ruler');
      const before = await bounds(page, '.pad-over');
      const cx = (before.minX + before.maxX) / 2 - 60;
      const cy = (before.minY + before.maxY) / 2;
      await send('pointerdown', 1, cx, cy);
      for (let i = 1; i <= 4; i++) await send('pointermove', 1, cx + i * 10, cy + i * 20);
      await send('pointerup', 1, cx + 40, cy + 80);
      const after = await bounds(page, '.pad-over');
      assert.ok(Math.abs(after.minY - before.minY - 80) < 6, `a finger moved the ruler (${after.minY - before.minY}px down)`);
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('sketch pad: the How the sketch pad works box is out of the way in full screen, on a touch screen and with a mouse, and is back when full screen is left', async () => {
    for (const touch of [true, false]) {
      const s = await openSketch(touch ? { viewport: { width: 1100, height: 900 }, hasTouch: true } : {});
      try {
        const { page } = s;
        const help = page.locator('#sketch-root > .pad-help');
        const fullButton = page.locator('#sketch-root [data-action="fullscreen"]');
        assert.equal(await help.count(), 1);
        if (touch) await page.waitForFunction(() => document.documentElement.classList.contains('pad-full')); // a touch screen opens it in full screen by itself
        else { assert.equal(await help.isVisible(), true, 'with a mouse the pad opens on the page, and the box is there'); await fullButton.click(); }
        assert.equal(await help.isVisible(), false, `${touch ? 'touch' : 'mouse'}: hidden in full screen`);
        await fullButton.click();
        await page.waitForFunction(() => !document.querySelector('#sketch-root.pad-full'));
        assert.equal(await help.isVisible(), true, `${touch ? 'touch' : 'mouse'}: and back when full screen is left`);
        noErrors(s);
      } finally { await s.close(); }
    }
  });

  // ---------------------------------------------------------------- the question page, and one pad everywhere
  const openQuestion = async (opts = {}) => {
    const s = await openSite(browser, site, fake, { viewport: { width: 1100, height: 1500 }, goToNotes: false, ...opts });
    await s.page.evaluate(() => { window.location.hash = '#maths/practice/maths-2025-p2/3'; });
    await s.page.waitForSelector('.q-card .q-canvas');
    await s.page.waitForFunction(() => /Saves|Saved/.test(document.querySelector('.ink-saved').textContent));
    return s;
  };

  await test('one pad: the question page, the Sketch tab and a whiteboard have the same tools in the same order on a black page, and share the pen', async () => {
    const s = await openQuestion();
    try {
      const { page } = s;
      const look = () => page.evaluate(() => [...document.querySelectorAll('.pad-main > button')].map((b) => b.dataset.action || b.getAttribute('aria-label')));
      const question = await look();
      assert.ok(question.length >= 22, question.join(', '));
      await page.click('.ink-colour[aria-label="Green"]');
      await tool(page, 'hi');
      await page.evaluate(() => { window.location.hash = '#sketch'; });
      await page.waitForSelector('#sketch-canvas');
      assert.deepEqual(await look(), question, 'the Sketch tab');
      assert.equal(await pressed(page, '.ink-colour[aria-label="Green"]'), 'true', 'the colour picked on the question page');
      assert.equal(await pressed(page, '[data-tool="hi"]'), 'true', 'and the tool');
      assert.equal(await page.locator('.pad-layer').evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(10, 10, 12)');
      await page.evaluate(() => { window.location.hash = '#notes'; });
      await page.click('#note-new-board');
      await page.waitForFunction(() => { const c = document.querySelector('.board-ink'); return c && c.width > 0; });
      assert.deepEqual(await look(), question, 'a whiteboard');
      assert.deepEqual((await pixel(page, '.board-paper', 5, 5)), [10, 10, 12, 255], 'a black page');
      assert.equal(await page.locator('.mark-card').count(), 0, 'the student copy has no marking');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('question page: shapes, the ruler, the highlighter, the hand, full screen and saving a picture', async () => {
    const s = await openQuestion();
    try {
      const { page } = s;
      const ink = '.ink-canvas';
      await tool(page, 'shape');
      await page.selectOption('.pad-bar select[aria-label="Shape"]', 'rect');
      await drag(page, ink, [100, 60], [300, 160]);
      assert.ok(await inkNear(page, ink, 200, 60) && await inkNear(page, ink, 300, 110), 'a rectangle');
      assert.equal(await inkNear(page, ink, 200, 110), false);
      await page.click('[data-action="undo"]');
      assert.equal((await bounds(page, ink)).n, 0);
      await tool(page, 'ruler');
      const r = await bounds(page, ink);
      assert.ok(r.n > 1000, 'the ruler is out');
      await tool(page, 'pen');
      await drag(page, ink, [r.minX + 80, r.minY + 2], [r.maxX - 120, r.minY + 60]);
      await page.click('[data-action="hide-ruler"]');
      const line = await bounds(page, ink);
      assert.ok(line.n > 0 && line.maxY - line.minY < 9, 'a pen on its edge is straight, and the ruler itself is not part of the working');
      await page.click('[data-action="undo"]');
      await tool(page, 'hi');
      await drag(page, ink, [100, 60], [300, 60]);
      const see = await colourNear(page, ink, 200, 60);
      assert.ok(see[3] > 60 && see[3] < 120, `see-through (${see[3]})`);
      await tool(page, 'hand');
      const y = await page.evaluate(() => window.scrollY);
      await drag(page, ink, [100, 200], [100, 120]);
      assert.ok(await page.evaluate(() => window.scrollY) >= y, 'the hand scrolls');
      await page.click('[data-action="fullscreen"]');
      await tool(page, 'pen');
      const box = await page.locator('.q-work').boundingBox();
      assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, 1100, 1500]);
      const view = await page.locator('.ink-scroll').boundingBox();
      await drag(page, ink, [100, view.height - 40], [300, view.height - 40]);
      assert.ok(await inkNear(page, ink, 200, view.height - 40), 'it can be written on to the bottom of the screen');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.q-work.is-full').count(), 0);
      const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-action="save-png"]')]);
      assert.equal(download.suggestedFilename(), 'working-maths-2025-p2-q3.png');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('owner copy: feedback full of LaTeX and # is shown as proper maths and headings, and the handwriting check as plain text', async () => {
    const s = await openQuestion({ path: '/owner.html', signedInAs: 'owner-1', whoami: { status: 200, body: { owner: true, provider: 'workers-ai' } } });
    try {
      const { page } = s;
      const feedback = fs.readFileSync(path.join(ROOT, 'tests/fixtures/marker-feedback.txt'), 'utf8');
      let asked = 0;
      await page.route(/workers\.dev\/mark$/, (route) => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
        asked++;
        const text = asked === 1 ? '1. $g(x) = \\frac{x^3}{f(x)}$' : `${feedback}\nBroken: $\\frac{1}{$ and $x^2$`;
        const pieces = text.match(/[\s\S]{1,7}/g).map((d) => JSON.stringify({ t: 'text', d }));
        return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: `${pieces.join('\n')}\n{"t":"done"}\n` });
      });
      await page.waitForSelector('.practice .mark-card:visible');
      await tool(page, 'pen');
      await drag(page, '.ink-canvas', [100, 260], [300, 300]);
      await page.click('.mark-card .btn.primary:text-is("Mark my working")');
      await page.waitForSelector('.mark-step textarea:visible');
      assert.equal(await page.locator('.mark-step textarea').first().inputValue(), '1. g(x) = x³/(f(x))');
      await page.click('.mark-card .btn.primary:text-is("Yes, mark it")');
      await page.waitForFunction(() => document.querySelectorAll('.mark-out h4').length === 5 && document.querySelector('.mark-out .katex .mfrac') && /Broken/.test(document.querySelector('.mark-out').textContent));
      const seen = await page.evaluate(() => {
        const box = document.querySelector('.mark-out').cloneNode(true);
        const errors = box.querySelectorAll('.katex-error').length;
        const maths = box.querySelectorAll('.katex').length;
        box.querySelectorAll('.katex').forEach((k) => k.remove());
        return { words: box.textContent, errors, maths };
      });
      assert.ok(!/[#$\\{}]/.test(seen.words), seen.words);
      assert.equal(seen.errors, 0);
      assert.equal(seen.maths, 19, 'every formula is drawn, and the one that cannot be is written in ordinary characters');
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(await page.evaluate(() => { const b = document.querySelector('.mark-out'); return b.getBoundingClientRect().right <= window.innerWidth && b.scrollWidth <= b.clientWidth; }), 'on a phone the feedback is no wider than the screen');
      noErrors(s);
    } finally { await s.close(); }
  });

  await test('owner copy: Mark my working is under every pad, reads the white pen as dark ink on white, and sends the picture of the question', async () => {
    const s = await openQuestion({ path: '/owner.html', signedInAs: 'owner-1', whoami: { status: 200, body: { owner: true, provider: 'workers-ai' } } });
    try {
      const { page } = s;
      const sent = [];
      await page.route(/workers\.dev\/mark$/, (route) => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
        sent.push(JSON.parse(route.request().postData()));
        return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: `${JSON.stringify({ t: 'text', d: sent.length % 2 ? 'x = 1' : 'Marks: 3 out of 3' })}\n{"t":"done"}\n` });
      });
      // how much of a sent picture is white, and how dark its darkest pixel is
      const look = (img) => page.evaluate(async (i) => {
        const data = i.data || i.source?.data;
        const bmp = await createImageBitmap(await (await fetch(`data:${i.media_type || i.mediaType || i.type || 'image/png'};base64,${data}`)).blob());
        const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
        const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let white = 0; let dark = 255;
        for (let k = 0; k < d.length; k += 4) { if (d[k] > 245) white++; dark = Math.min(dark, d[k]); }
        return { white: white / (d.length / 4), dark };
      }, img);
      const mark = async (ink, card, images) => {
        await page.waitForSelector(`${card} .mark-card:visible`);
        await tool(page, 'pen');
        await page.click('.ink-colour[aria-label="White"]');
        await drag(page, ink, [100, 260], [300, 300]);
        const before = sent.length;
        await page.click('[data-action="to-marking"]');
        await page.click('.mark-card .btn.primary:text-is("Mark my working")');
        await page.click('.mark-card .btn.primary:text-is("Yes, mark it")');
        await page.waitForFunction(() => /3 out of 3/.test(document.querySelector('.mark-out').textContent));
        assert.equal(sent.length, before + 2, 'the handwriting check, then the marking');
        const got = sent[sent.length - 1].images;
        assert.equal(got.length, images);
        const working = await look(got[got.length - 1]);
        assert.ok(working.white > 0.9 && working.dark < 60, `dark ink on a white page (${JSON.stringify(working)})`);
        return sent[sent.length - 1];
      };
      const asked = await mark('.ink-canvas', '.practice', 2);
      assert.match(JSON.stringify(asked.turns), /question 3|Question 3|question number.{0,6}3/i, 'it says which question');
      const pad = await page.locator('.ink-sheet').boundingBox();
      const card = await page.locator('.mark-card').boundingBox();
      assert.ok(card.y >= pad.y + pad.height && card.y - pad.y - pad.height < 40, 'straight under the pad');
      await page.keyboard.press('Escape');
      await page.evaluate(() => document.activeElement.blur());
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('.mark-out').isVisible(), false, 'the next question has no feedback');
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(() => /3 out of 3/.test(document.querySelector('.mark-out').textContent) && !document.querySelector('.mark-out').hidden);
      // the free sketch and a whiteboard: the question is typed
      await page.evaluate(() => { window.location.hash = '#sketch'; });
      await page.waitForFunction(() => { const c = document.querySelector('#sketch-canvas'); return c && c.width > 0; });
      await page.waitForSelector('#sketch-root .mark-card:visible');
      await page.locator('.mark-card textarea').first().fill('Differentiate x squared');
      await mark('#sketch-canvas', '#sketch-root', 1);
      await page.evaluate(() => { window.location.hash = '#notes'; });
      await page.click('#note-new-board');
      await page.waitForFunction(() => { const c = document.querySelector('.board-ink'); return c && c.width > 0; });
      await page.waitForSelector('.board-editor .mark-card:visible');
      await page.locator('.mark-card textarea').first().fill('Differentiate x squared');
      await mark('.board-ink', '.board-editor', 1);
      // from full screen the button leads out to the card
      await page.click('[data-action="fullscreen"]');
      assert.equal(await page.locator('.mark-card').isVisible(), false);
      await page.click('[data-action="to-marking"]');
      assert.equal(await page.locator('.mark-card').isVisible(), true);
      noErrors(s);
    } finally { await s.close(); }
  });
} finally {
  await browser.close();
  site.close();
}
done();
