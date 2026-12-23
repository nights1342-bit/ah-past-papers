# Marking instructions under each question

`m/` holds the official marking instructions, cut into one picture per question, so a question card can show them under the question
(the **Show marking instructions** button). Where the SQA published none for a question, the picture is a worked solution from another
source and the button says **Show worked solution**. `index.html` finds each picture through `MARKING_PICTURES`, a table
`paper id -> { parts, q: { question number: [strip, y, height] } }` shaped like `QUESTION_PICTURES`; the files are
`m/<paper>.webp` or `m/<paper>-<n>.webp`, 1000 px wide, the same strip layout as `q/`. A second table, `WORKED_MARKING`, lists the
questions whose picture is a worked solution (see below).

The same pictures are used by the sketch pad (**Show solution** on a question's sheet) and by the worksheet builder (the *Add the
solutions at the end* option).

## What a picture is

The part of the marking instructions that belongs to one question (the table rows, or the plain solution text for older papers), cut from
the SQA PDF and rendered as an image so the working and the marks stay exactly as printed. A question that runs over several pages is
stitched into one picture. Running headers and footers ("Page 5", the paper's title line) are left out.

## Coverage in this version

All 91 of the site's papers and all 1,297 of its 1,297 questions have a picture: 63.7 MB in 160 files.

| Subject | Papers with pictures | Not covered |
|---|---|---|
| Maths | 35 of 35 (2001 to 2026, the 2016 exemplar and specimen, the 2019 specimen) | none |
| Mechanics | 27 of 27 | none |
| Physics | 29 of 29 (2001 to 2026, both versions of 2013 to 2015, the specimen) | none |

Official marking instructions or a worked solution:

- **Official** for every question except the ones below.
- **Worked solutions** (handwritten, not the SQA's), because the SQA's marking instructions are not on file for them:
  - Mechanics 2002, all 10 questions, from `2002-solutions (1).pdf`.
  - Mechanics 2007, 12 of its 15 questions from `2007-solutions.pdf`; A4, A10 and A11 from the paper's linked `2007-Solutions-F.pdf`, because
    the first file has wrong answers for them (`tools/pictures/recut_spec.py`).
  - Mechanics 2008, all 14 questions, from `2008 Mechanics with worked solutions.pdf`.
  - Mechanics 2011 B1, B3, B5 and B6, from `2011 Mechanics with worked solutions.pdf` (the SQA marking file for 2011 holds Section A only,
    which is cut from it as before).
- **Mechanics 2004**: all from the SQA's `mi_AH_Mathematics-2004.pdf`. D2, D4 and D5 are cut by the second 2004 entry in `spec.py`; C1 to C9
  are cut again by `tools/pictures/recut.py`, because the scan `2004-solutions.pdf` lost the end of C7.

`WORKED_MARKING` in `index.html` (written by `build_marking.py --inject`, like `MARKING_PICTURES`) is `paper id -> true` (every question of
the paper) or `paper id -> [question numbers]`. `isWorkedSolution(paperId, n)` reads it. It decides the button and viewer wording ("worked
solution" or "marking instructions"), the note under the picture, the line under each solution on a worksheet and the extra "Worked
solutions" link on a worksheet's sources page.

`report.json` lists every paper with its cutter, file (or files, joined with `+`), number of questions (`questions` of the site's `of`),
strips and size; `worked` is `true` or the list of question numbers whose picture is a worked solution.

## Mistakes in the originals

Some official marking instructions have a misprint, and a few lines are cut off in the only copy we have (Mechanics 2006). The picture is left as
published; `MARKING_NOTES` in `index.html` (`paper id -> { question number: text }`) says what it should be, and the page shows that text above the
picture (`markingCorrection`). Add one only after working the question through.

## Pictures cut again by hand

`tools/pictures/recut.py` puts right single questions the automatic cutters damaged, for `q/` and `m/`. `recut_spec.py` lists every one, with the reason
and the place on the page. **After a rebuild with `build_marking.py --inject`, run `recut.py` as well**, or those faults come back.

## Four cutters

`build_marking.py` picks one per paper from `spec.py`:

1. **Table cutter** (`cut_marking.py`), for the ruled-table layout used since about 2010 and for the newer papers. It reads the PDF's text
   layer to find each question's first row (its number in the first column, its mark in the Max mark column on the same row) and the
   page's drawn lines to cut on row boundaries, and it keeps the table's heading row on top.
2. **Free-form cutter** (`cut_free.py`), for solutions written as plain text (Maths 2003 to 2016, Mechanics 2003 to 2015, Physics 2003
   to 2009, and so on). It finds each question number in the left margin, detects the running header and footer and drops them, ends a
   picture at the next question, a ruled-table row border, a blank row, or a section heading ("END OF ...", "Section ..."), and trims
   stray hairlines at the top and bottom.
3. **OCR mode** of the free-form cutter, for six scanned PDFs that have no text layer: Maths 2001 and 2002, Mechanics 2004 and 2006,
   Physics 2001 and 2002. It reads the page with `rapidocr-onnxruntime` (150 dpi, cached in a temp folder called `marking-ocr`) and then
   cuts the same way. Physics 2001 and 2002 are one page per question; that mode is accepted only when the number of solution pages
   equals the number of questions and every question number OCR could read agrees.

4. **Manual cutter** (`cut_manual.py`), for handwritten worked solutions (scans or photographs with no text layer, so there is nothing to find
   a question number in). `spec.py` lists `MANUAL`: for each question, the pieces of pages it takes, in reading order, as
   `(page, top, bottom)` in pixels of the page drawn 1000 px wide (`None` is the edge of the page). A number is only a rough place: it
   snaps to the nearest blank band between lines of writing so a cut never goes through a line. Pieces are cleaned to black and white
   (`PENCIL` = faint pencil on squared paper, with the punched-hole rings in the left margin removed; `None` for clean tablet writing),
   trimmed to the ink, stripped of ruled lines at the edges, padded to at least 90 px high and stacked with a small gap. Needs
   numpy, Pillow and `pdftoppm`. Every region in `MANUAL` was chosen by looking at the page and checked against the site's summary of the
   question.

A paper is written only when **every** question on the site's list is found, in order (or every question in the `only` list that
`spec.py` gives for a partial file). Papers that do not pass are skipped and printed as `SKIP`; a missing PDF prints `MISSING`.

The site lists only tagged questions, so a question the site does not list is cut as an optional filler (`fill_labels`) rather than
failing the paper.

## Rebuilding

```
pip install pdfplumber numpy pillow        # and pdftoppm from poppler-utils
pip install rapidocr-onnxruntime           # only for the six scanned papers (SCAN, SCAN_PAGES in spec.py)
python3 -I tools/marking/fix_symbol_font.py old.pdf new.pdf      # first, for Physics 2014 (both) and 2015 (Revised), or their symbols are garbled
python3 tools/marking/build_marking.py --pdfs <folder with the marking PDFs named in spec.py> --inject
python3 tools/pictures/recut.py --pdfs <folder with q/<paper-id>.pdf and m/<paper-id>.pdf>
```

- `spec.py` says which PDF holds which paper (a PDF with Paper 1 and Paper 2 lists both ids in file order) and which options each
  one needs: `TABLE`, `FREE`, `SCAN`, `SCAN_PAGES`, `PHYSICS` (skips the marking-issue pages in front of the Physics solutions with
  `start_re`), `only` for a file that holds just some questions, and `start_re`/`end_re` to pick the pages of a larger file (from the
  first page that matches `start_re` up to the page before the next one that matches `end_re`). A paper can have several entries (for
  example Mechanics 2004 and 2011): `build_marking.py` gathers the pictures of all of them before writing the strips, and a paper
  is still written only if every question is found.
- `--table FILE` also writes the lookup table as JSON, so a trial build can be looked at without touching `index.html`
  (`tests/marking_ink.py` takes that JSON and a strip folder as optional arguments).
- `--inject` rewrites the `MARKING_PICTURES` and `WORKED_MARKING` lines of `index.html` and refuses to run when paper ids are given.
- The marks added up from the Max mark column are a second check, not a cut. `report.json` flags a question when they come out
  lower than the site's marks; each flag in this version was looked at by eye. Marks that add up to *more* than the site's marks are
  normal where a scheme gives an alternative method as well.
- A full rebuild is deterministic: the pictures that were not meant to change are byte-identical afterwards (about 6 minutes).
- If any file in `q/` or `m/` changes, also change `OFFLINE_APPROX_BYTES` in `index.html` (it is the exact total size of `q/`, `m/` and
  `formulae/`; this version has 112157542) and, for files that already existed, `OFFLINE_VERSION` together with `MEDIA_CACHE` in
  `sw.js`. The last change to
  existing pictures made `OFFLINE_VERSION` 4 and `MEDIA_CACHE` `ah-media-v4`: people who saved the site for offline use are asked to save it again.

## Checks

```
node tests/marking.test.mjs     # the table, the files, WORKED_MARKING, the page's own lookup functions; every question has a picture
python3 tests/marking_ink.py    # no picture ends by slicing through a line of text or the heading row
```

`marking_ink.py` skips the scanned papers (the six OCR papers and Mechanics 2004 C1 to C9): a scan has noise and slightly tilted lines that
the ink check reads as cuts, so those were checked by eye instead. Mechanics 2004 D2, D4 and D5 are typeset and are checked
(`TYPESET_IN_SCANNED` in the script). The handwritten pictures of the manual cutter (Mechanics 2002, 2007, 2008, 2011 B) go through the
ink check like the rest, and each one was also looked at by eye against the question's summary.
