# Write on a PDF, and add pages (Notes)

Status: approved by lo on 2026-12-13 (the approach in the thread; "owner copy first" chosen on the decision card).

## Why

lo reads past papers and notes as PDFs in Notes (the page-by-page reader of PR 27 made that work on the tablet). They want to **write on those PDFs with a stylus and add pages**, inside the site, the way they would in a PDF app. The site already has a whiteboard with the stylus handling they use.

## Goals

- A "Write on this PDF" button in a PDF note opens the PDF as the **paper of a whiteboard**: the PDF pages stacked down the board, the existing pen, highlighter, eraser, shapes, ruler, undo and stylus rules on top.
- **Extend the PDF**: `Add page` puts a blank page (plain, squared or lined) at the end, so the document grows and the new pages are for handwriting; `Insert page here` puts one after the page being looked at. Writing below an inserted page moves down with it.
- The writing is saved and synced like any whiteboard. No database change, nothing for lo to run.
- The original PDF is never changed.
- Owner copy only for now (`OWNER_COPY`); opening it to students later is removing one condition.

## Not now (stated so they are not a surprise)

- **Download a PDF with the writing on it** (the next step, its own PR).
- Deleting a page, moving pages, zoom (the board fits the screen width, like every whiteboard), text typed onto a page, selecting text in the PDF.
- Save PNG on a PDF board (it would not include the PDF; the PDF download replaces it).
- More than the whiteboard's limit of writing: one board file is at most 3 MB (about 200,000 pen points), because the database holds it to that. A very heavily annotated 40-page paper could reach it; the board then says it is full.

## Approaches considered

1. **A whiteboard whose paper is the PDF (chosen).** Reuses everything, no database change, original untouched. Cost: the writing is a second note ("<name> (annotated)") linked to the PDF note, not inside it.
2. Ink stored on the PDF note itself. One note, but a note has one file slot, so it needs a database change and a second editor with per-page canvases that repeats the stylus tools.
3. Rewrite the PDF itself. Re-uploads up to 100 MB on every edit, cannot be undone, needs a PDF writer. Rejected.

## How it works

- The drawing file gets an optional `pdf` part: `{ "note": "<PDF note id>", "pages": [ {"s":"p","n":3,"a":1.4142}, {"s":"b","a":1.4142,"paper":"lined"}, ... ] }`. `s:"p"` is page `n` of the PDF, `s:"b"` a blank page, `a` the page's height divided by its width. A board with this part is written as version 2 so that an older copy of the page that does not know it says "damaged" instead of quietly saving the board without its PDF.
- Pages sit one under another in board units (the board is 1 wide, y in widths) with a small gap. Everything else on the board (items, eraser, ruler) is unchanged: strokes are absolute positions. Adding a page after page k moves every item that lies entirely below page k down by the new page's height; undo moves them back.
- The link PDF note -> its board is the board note's **file name** (`pdf-<PDF note id>.json`, a column that already syncs with the note), so "Write on this PDF" finds an existing board instead of making a second one, on any device.
- The board fetches the PDF through the notes store (device or account), opens it with PDF.js, and draws only the pages on screen, from a small cache of page pictures (four at most). A PDF that is missing leaves grey placeholder pages: the writing still shows and can be added to.
- The board's own limits stay, except that a PDF board may hold more items (12,000) and is as tall as its pages.

## Verification

Unit: layout, insertion with item shift, parse/serialise round trip, damaged and hostile `pdf` parts, the file-name link. Browser (headless Chromium, owner copy): import a 3-page PDF, open it for writing, the pages are the PDF's (colours checked), write across a page boundary, add a page, reopen on a second device, write again, open the PDF note and find the same board, student copy has no button. **Not verifiable here:** a real stylus and tablet.
