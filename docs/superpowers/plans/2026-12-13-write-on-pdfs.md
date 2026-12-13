# Write on a PDF, and add pages: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (done inline, in one session). Steps use checkbox syntax.

**Goal:** a PDF note gets a "Write on this PDF" button (owner copy) that opens the PDF as the paper of a whiteboard, with Add page.

**Architecture:** the whiteboard's drawing file gains an optional `pdf` part (a page list); the board draws PDF page pictures behind its ink canvas; the link from a PDF note to its board is the board's file name. No database change.

**Tech Stack:** the single `index.html` (sections `whiteboard.js`, `pdfReader.js`, `boardUi.js`, `notesUi.js`), PDF.js already in `vendor/pdfjs-6.5.438/`, Node tests (`tests/*.test.mjs`) and Playwright (`tests/browser/notes-ui.mjs`).

**Spec:** `docs/superpowers/specs/2026-12-13-write-on-pdfs-design.md`

## Global Constraints

- Owner copy only: everything user-visible is behind `OWNER_COPY` (`SITE_VARIANT === 'owner'`).
- No SQL change. A board file with a `pdf` part is `"v": 2`; plain boards stay `"v": 1` and byte-for-byte as before.
- Board limits unchanged (3 MiB file, 200,000 points) except a PDF board may hold 12,000 items and is as tall as its pages (at most 400 board widths, 500 pages).
- `node tools/build-owner.mjs` after every `index.html` edit; every existing test keeps passing.
- sw.js must not contain the word "owner".

## Review Focus

- A PDF that is missing or unreadable (deleted note, offline, password): the board still opens, writing still shows, and nothing is saved over the page list.
- A hostile or damaged `pdf` part (huge page count, NaN aspect, bad note id): ignored or clamped, never a hang.
- Add page then undo, then redo: ink below moves down, back up, down again, exactly.
- Opening "Write on this PDF" twice, or on a second device, opens the same board.
- A PDF board dropped by "blank note" cleanup before anything is drawn: must be kept.

---

### Task 1: The model (pure, in `whiteboard.js`)

**Files:** Modify `index.html` (section whiteboard.js); Test `tests/whiteboard.test.mjs`.

**Interfaces:**
- Produces (all pure): `PDF_BOARD = { version: 2, maxPages: 500, maxUnits: 400, items: 12000, gap: 0.02, blankAspect: 1.4142, minAspect: 0.2, maxAspect: 5 }`; `pdfBoardLayout(pages) -> { rows: [{ top, bottom }], total }`; `pdfPageAt(layout, y) -> index` (nearest page above when `y` is in a gap, clamped to the ends); `pdfBlankPage(aspect, paper) -> page`; `pdfInsertPage(board, afterIndex, page) -> { index, dy, fromY }` (moves items lying wholly below page `afterIndex` down by `page.a + gap`, updates `board.maxUnits`); `pdfRemovePage(board, index) -> void` (exact inverse); `pdfBoardFileName(noteId) -> string`; `pdfNoteIdFromFileName(name) -> string | null`.
- Changes: `createBoard(pdf = null)`; `makeStroke`/`makeShape` accept `maxY`; `parseBoard` reads and validates `pdf` (v1 or v2; a `pdf` part on v1 is ignored); `serializeBoard` writes `v: 2` plus `pdf` when present; `boardAdd` allows `PDF_BOARD.items` on a PDF board; `board.maxUnits` is 24 for plain boards and the layout total for PDF boards.

- [ ] Write failing tests: layout numbers for 3 pages; `pdfPageAt` in page, gap, above, below; insert after page 0 shifts only items wholly below it and undo-by-remove restores them exactly; round trip of a PDF board; plain board file is unchanged (same text as before); hostile parts (501 pages, aspect NaN/0/99, note id `../x`, `pages` not an array) are ignored without throwing and keep the ink; file-name link round trip and rejection of other names.
- [ ] Run, see them fail. Implement. Run, see them pass; run all whiteboard tests.
- [ ] Commit.

### Task 2: A page source from PDF.js (`pdfReader.js`)

**Files:** Modify `index.html` (section pdfReader.js); Test `tests/browser/notes-ui.mjs` (later task) and `tests/pdfreader.test.mjs` for the pure bit.

**Interfaces:**
- Produces: `pdfDocumentOptions(bytes) -> object` (the `getDocument` options, shared with `createPdfReader`); `openPdfPages(bytes) -> Promise<{ count, aspects(): Promise<number[]>, render(n, cssWidth, dpr): Promise<HTMLCanvasElement>, destroy() }>`.
- `render` uses `pdfRenderScale` with `maxPixels` 6e6 and returns a canvas the caller owns (it must set `width = 0` when done with it).

- [ ] Test (pure): `pdfDocumentOptions` has the vendored URLs ending in `/` and `isEvalSupported: false`.
- [ ] Implement; make `createPdfReader` use `pdfDocumentOptions`; run `tests/pdfreader.test.mjs` and the reader browser checks.
- [ ] Commit.

### Task 3: The board draws PDF pages and can add one (`boardUi.js`)

**Files:** Modify `index.html` (boardUi.js + CSS); Test `tests/browser/notes-ui.mjs`.

**Interfaces:**
- Consumes: Task 1 and 2 functions; `mountBoard({ note, store, say })` as it is.
- Behaviour: on `load()` a board with `pdf` fetches the PDF note's file through `store.getFile(pdf.note)`, opens it with `openPdfPages`, fills `pdf.pages` from `aspects()` when it is empty (and marks the board dirty). `draw()` paints a grey backdrop, then per visible page a white sheet with shadow and either the page picture (cache of 4, `${n}@${widthPx}`), a blank sheet with its own paper, or a placeholder; the ink canvas is unchanged. `grow()` makes the sheet `layout.total` tall. New toolbar buttons (PDF boards only): `Add page` (`data-action="add-page"`) appends a blank page at the end, and `Insert page here` (`data-action="insert-page"`) inserts after the page most in view (via `pdfPageAt`); both are undoable (`{ op: 'page', index, dy, fromY, page }`), and scrolls to the new page. `Save PNG` is hidden on PDF boards. The paper select sets the paper of the next added page. `hasContent()` is true for a PDF board. When the PDF cannot be fetched or opened and pages are known, placeholders show with a one-line message; when pages are unknown the board shows the message with Try again.

- [ ] Browser test (owner copy) first, failing: open a board made for a 3-page PDF, see page 1's colour on the paper canvas, draw across the page 1/2 boundary with the mouse, `Add page`, the ink below moves, undo/redo, reopen, a missing PDF still shows the ink.
- [ ] Implement; run; commit.

### Task 4: The button on a PDF note (`notesUi.js`)

**Files:** Modify `index.html` (notesUi.js); Test `tests/browser/notes-ui.mjs`.

**Interfaces:**
- Produces: in `fileBody`, a `Write on this PDF` button (`data-action="write-on-pdf"`, owner copy and `application/pdf` only; text `Open the annotated copy` when `findPdfBoard` finds one). It calls an `openNoteById(id)` callback passed down from the notes screen. `findPdfBoard(notes, pdfNoteId) -> note | null` (pure; in `whiteboard.js`) matches `kind === 'board'` and `file.name === pdfBoardFileName(id)`.
- Creating: `store.create({ kind: 'board', subject, unit, category from the PDF note })`, title `"<PDF heading> (annotated)"`, then `store.setFile(newId, blob of createBoard({ note, pages: [] }) serialised, { name: pdfBoardFileName(pdfId), type: 'application/json' })` before opening it.

- [ ] Tests: `findPdfBoard` unit test; browser test: button visible on owner copy and absent on the student copy; pressing it twice, and on a second device, opens the same board; deleting the PDF note leaves the board readable.
- [ ] Implement; run; commit.

### Task 5: Whole suite, docs, PR

- [ ] `node tools/build-owner.mjs` then `--check`; every `tests/*.test.mjs`; `tests/browser/notes-ui.mjs` and `whatsnew-ui.mjs`.
- [ ] `docs/notes-setup.md` (a "Writing on a PDF" section, limits, owner-only), `docs/owner-and-student-sites.md` (one line), CHANGELOG PR 28 (backstage, not in What's new).
- [ ] Commit, push, open the PR, wait for the green Cloudflare check, ask lo for the go with a decision card, merge, check live.
