// Checks the pure parts of the page-by-page PDF reader without a browser: which browsers get the built-in viewer instead of the browser's
// own, how big each page is drawn, which pages stay drawn while scrolling, which page the indicator names, and that the files the reader
// loads are really in the repository. The drawing itself is covered by tests/browser/notes-ui.mjs. Run with:  node tests/pdfreader.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runSections, counter, root } from './_sections.mjs';

const { test, done } = counter();
const api = runSections(['pdfReader'], ['PDF_LIBRARY', 'PDF_READER', 'canShowPdfInline', 'pdfRenderScale', 'pagesToKeep', 'mostVisiblePage', 'nextPdfZoom', 'pdfFailText', 'pdfDocumentOptions'], { URL });
const plain = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const same = (a, b, m) => assert.deepEqual(plain(a), plain(b), m);

const windowsChrome = { pdfViewerEnabled: true, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', platform: 'Win32', maxTouchPoints: 0 };

await test('which browsers use the browser\'s own PDF viewer: desktop browsers that have one do; tablets, phones and old browsers get the built-in reader', () => {
  assert.equal(api.canShowPdfInline(windowsChrome), true);
  assert.equal(api.canShowPdfInline({ ...windowsChrome, platform: 'Win32', maxTouchPoints: 10 }), true, 'a touch laptop is still a laptop');
  assert.equal(api.canShowPdfInline({ ...windowsChrome, platform: 'MacIntel', maxTouchPoints: 0 }), true, 'a Mac');
  assert.equal(api.canShowPdfInline({ ...windowsChrome, pdfViewerEnabled: false }), false, 'Chrome on Android says it has no PDF viewer');
  const { pdfViewerEnabled, ...noFlag } = windowsChrome;
  assert.equal(api.canShowPdfInline(noFlag), false, 'a browser too old to say');
  assert.equal(api.canShowPdfInline({ ...windowsChrome, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', platform: 'iPhone', maxTouchPoints: 5 }), false, 'iPhone');
  assert.equal(api.canShowPdfInline({ ...windowsChrome, userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', platform: 'iPad', maxTouchPoints: 5 }), false, 'iPad');
  assert.equal(api.canShowPdfInline({ ...windowsChrome, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 }), false, 'an iPad asking for the desktop site');
  assert.equal(api.canShowPdfInline(null), false);
  assert.equal(api.canShowPdfInline(undefined), false);
  assert.equal(api.canShowPdfInline({}), false);
});

await test('page size: a page fills the reader\'s width, zoom widens it, the screen\'s pixel density sharpens it', () => {
  same(api.pdfRenderScale({ pageWidth: 612, pageHeight: 792, boxWidth: 612, zoom: 1, dpr: 1, maxPixels: 8e6 }), { cssWidth: 612, cssHeight: 792, scale: 1, width: 612, height: 792 });
  same(api.pdfRenderScale({ pageWidth: 612, pageHeight: 792, boxWidth: 306, zoom: 1, dpr: 1, maxPixels: 8e6 }), { cssWidth: 306, cssHeight: 396, scale: 0.5, width: 306, height: 396 });
  same(api.pdfRenderScale({ pageWidth: 612, pageHeight: 792, boxWidth: 612, zoom: 1, dpr: 2, maxPixels: 8e6 }), { cssWidth: 612, cssHeight: 792, scale: 2, width: 1224, height: 1584 }, 'twice the pixels, same size on screen');
  same(api.pdfRenderScale({ pageWidth: 612, pageHeight: 792, boxWidth: 612, zoom: 2, dpr: 1, maxPixels: 8e6 }), { cssWidth: 1224, cssHeight: 1584, scale: 2, width: 1224, height: 1584 }, 'zoom makes the page wider than the box');
  same(api.pdfRenderScale({ pageWidth: 595.28, pageHeight: 841.89, boxWidth: 595.28, zoom: 1, dpr: 1, maxPixels: 8e6 }).cssWidth, 595.28, 'A4 is not a whole number of points');
});

await test('page size: one page never gets more pixels than the cap, but its size on screen is kept', () => {
  const big = api.pdfRenderScale({ pageWidth: 612, pageHeight: 792, boxWidth: 800, zoom: 3, dpr: 3, maxPixels: 8e6 });
  assert.ok(big.width * big.height <= 8e6, `${big.width} x ${big.height}`);
  assert.ok(big.width * big.height > 7e6, 'and not needlessly small');
  assert.ok(Math.abs(big.cssWidth - (800 * 3)) < 1e-6, 'on screen it is still three times the box');
  assert.ok(Math.abs(big.cssHeight / big.cssWidth - 792 / 612) < 1e-9, 'same shape');
  const huge = api.pdfRenderScale({ pageWidth: 14400, pageHeight: 14400, boxWidth: 600, zoom: 1, dpr: 2, maxPixels: 8e6 });
  assert.ok(huge.width * huge.height <= 8e6);
  assert.ok(huge.width >= 1 && huge.height >= 1);
  const tiny = api.pdfRenderScale({ pageWidth: 10, pageHeight: 10, boxWidth: 1, zoom: 1, dpr: 1, maxPixels: 8e6 });
  assert.ok(tiny.width >= 1 && tiny.height >= 1, 'never a zero-pixel canvas');
});

await test('page size: nonsense numbers give nothing instead of a broken canvas', () => {
  for (const bad of [{ pageWidth: 0 }, { pageHeight: 0 }, { pageWidth: -5 }, { pageWidth: NaN }, { pageHeight: Infinity }, { boxWidth: 0 }, { boxWidth: NaN }, { zoom: 0 }, { zoom: -1 }, { dpr: 0 }, { dpr: NaN }, { maxPixels: 0 }, { maxPixels: NaN }]) {
    assert.equal(api.pdfRenderScale({ pageWidth: 612, pageHeight: 792, boxWidth: 612, zoom: 1, dpr: 1, maxPixels: 8e6, ...bad }), null, JSON.stringify(bad));
  }
  assert.equal(api.pdfRenderScale(null), null);
  assert.equal(api.pdfRenderScale({}), null);
});

await test('which pages stay drawn: the ones on screen and one either side; the rest are let go so a long PDF does not fill the memory', () => {
  same(api.pagesToKeep([3, 4], 10, { margin: 1, max: 8 }), [2, 3, 4, 5]);
  same(api.pagesToKeep([1], 10, { margin: 1, max: 8 }), [1, 2], 'nothing before page 1');
  same(api.pagesToKeep([10], 10, { margin: 1, max: 8 }), [9, 10], 'nothing after the last page');
  same(api.pagesToKeep([], 10, { margin: 1, max: 8 }), [], 'nothing on screen, nothing to keep');
  same(api.pagesToKeep([5], 1, { margin: 1, max: 8 }), [], 'a page that does not exist is not kept');
  same(api.pagesToKeep([2, 2, 3], 10, { margin: 1, max: 8 }), [1, 2, 3, 4], 'repeats do not matter');
  same(api.pagesToKeep([3, 4], 10, { margin: 0, max: 8 }), [3, 4]);
  same(api.pagesToKeep([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 30, { margin: 1, max: 6 }), [3, 4, 5, 6, 7, 8], 'never more than max, the ones around the middle of what is on screen win');
  assert.ok(api.pagesToKeep([1], 400, api.PDF_READER).length <= api.PDF_READER.max);
});

await test('page indicator: names the page that fills most of the window, the upper one when two fill it equally', () => {
  const rects = [{ top: 0, bottom: 100 }, { top: 110, bottom: 210 }, { top: 220, bottom: 320 }];
  assert.equal(api.mostVisiblePage(rects, 0, 100), 1);
  assert.equal(api.mostVisiblePage(rects, 60, 160), 2, 'page 2 has 50 showing, page 1 only 40');
  assert.equal(api.mostVisiblePage(rects, 100, 120), 2, 'a sliver of page 2 beats the gap');
  assert.equal(api.mostVisiblePage(rects, 55, 155), 1, 'an equal split (45 and 45 showing) goes to the upper page');
  assert.equal(api.mostVisiblePage(rects, 215, 400), 3);
  assert.equal(api.mostVisiblePage(rects, 400, 500), 0, 'scrolled past everything');
  assert.equal(api.mostVisiblePage([], 0, 100), 0);
  assert.equal(api.mostVisiblePage(rects, 100, 100), 0, 'an empty window shows nothing');
});

await test('zoom buttons: step through fixed sizes and stop at each end', () => {
  const steps = api.PDF_READER.zoomSteps;
  assert.equal(steps[0], 1, 'the first step is page width');
  assert.ok(steps.every((z, i) => i === 0 || z > steps[i - 1]), 'steps get bigger');
  assert.equal(api.nextPdfZoom(1, 1), steps[1]);
  assert.equal(api.nextPdfZoom(steps[steps.length - 1], 1), steps[steps.length - 1], 'cannot go past the biggest');
  assert.equal(api.nextPdfZoom(1, -1), 1, 'cannot go below page width');
  assert.equal(api.nextPdfZoom(steps[2], -1), steps[1]);
  assert.equal(api.nextPdfZoom(1.2, 1), steps.find((z) => z > 1.2), 'a size between steps goes to the next one up');
  assert.equal(api.nextPdfZoom(1.2, -1), 1, '... or the next one down');
  assert.equal(api.nextPdfZoom(NaN, 1), steps[1], 'nonsense counts as page width');
});

await test('when the reader cannot open a file it says why in plain words: a password, a damaged file, or anything else', () => {
  const password = api.pdfFailText({ name: 'PasswordException' });
  const damaged = api.pdfFailText({ name: 'InvalidPDFException' });
  const other = api.pdfFailText(new Error('boom'));
  assert.match(password, /password/i);
  assert.match(damaged, /valid PDF|damaged/i);
  assert.equal(new Set([password, damaged, other]).size, 3, 'three different messages');
  for (const t of [password, damaged, other, api.pdfFailText(null), api.pdfFailText(undefined)]) {
    assert.match(t, /Download the file/, 'every message points to the way out');
    assert.ok(!/boom|Exception/.test(t), 'no code names for a student to read');
  }
});

await test('how a document is opened: the bytes, web addresses of the wasm and font folders that end in a slash, and nothing that runs code from the file', () => {
  const bytes = new Uint8Array([1, 2, 3]);
  const o = api.pdfDocumentOptions(bytes, 'https://example.org/site/index.html?x=1#notes');
  assert.equal(o.data, bytes);
  assert.equal(o.wasmUrl, 'https://example.org/site/vendor/pdfjs-6.5.438/wasm/');
  assert.equal(o.standardFontDataUrl, 'https://example.org/site/vendor/pdfjs-6.5.438/standard_fonts/');
  assert.equal(o.isEvalSupported, false);
  assert.equal(o.enableXfa, false);
  assert.equal(api.pdfDocumentOptions(bytes, 'http://127.0.0.1:8080/owner.html').wasmUrl, 'http://127.0.0.1:8080/vendor/pdfjs-6.5.438/wasm/');
});

await test('the reader\'s files: every path the page loads is a real file in the repository, with its licence beside it', () => {
  const lib = api.PDF_LIBRARY;
  for (const key of ['module', 'worker']) {
    assert.ok(fs.existsSync(path.join(root, lib[key])), `${lib[key]} is missing`);
    assert.ok(/\.mjs$/.test(lib[key]), `${lib[key]} should be a module file so servers send it as JavaScript`);
  }
  for (const key of ['wasm', 'fonts']) {
    assert.ok(lib[key].endsWith('/'), `${key} must end with a slash: pdf.js adds the file name to it`);
    assert.ok(fs.statSync(path.join(root, lib[key])).isDirectory(), `${lib[key]} is missing`);
  }
  for (const f of ['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm']) assert.ok(fs.existsSync(path.join(root, lib.wasm, f)), `${f} is missing`);
  assert.ok(fs.readdirSync(path.join(root, lib.fonts)).length > 5, 'the standard fonts are missing');
  const folder = path.posix.dirname(lib.module);
  assert.equal(path.posix.dirname(lib.worker), folder, 'the module and its worker come from one folder');
  assert.ok(lib.wasm.startsWith(`${folder}/`) && lib.fonts.startsWith(`${folder}/`));
  assert.ok(fs.existsSync(path.join(root, folder, 'LICENSE')), 'the licence must travel with the library');
  const readme = fs.readFileSync(path.join(root, folder, 'README.md'), 'utf8');
  assert.match(readme, /pdfjs-dist/);
  const version = /pdfjs-(\d+\.\d+\.\d+)$/.exec(folder);
  assert.ok(version, `the folder name carries the version: ${folder}`);
  assert.ok(readme.includes(`**${version[1]}**`), 'the README names the same version as the folder');
});

done();
