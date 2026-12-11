# Marking instructions under each question

`m/` holds the official marking instructions, cut into one picture per question, so a question card can show them under the question
(the **Show marking instructions** button). `index.html` finds each picture through `MARKING_PICTURES`, a table
`paper id -> { parts, q: { question number: [strip, y, height] } }` shaped like `QUESTION_PICTURES`; the files are
`m/<paper>.webp` or `m/<paper>-<n>.webp`, 1000 px wide, the same strip layout as `q/`.

## What a picture is

The part of the marking instructions that belongs to one question (the table rows, or the plain solution text for older papers), cut from
the SQA PDF and rendered as an image so the working and the marks stay exactly as printed. A question that runs over several pages is
stitched into one picture. Running headers and footers ("Page 5", the paper's title line) are left out.

## Coverage in this version

88 of the site's 91 papers, 1,251 of 1,297 questions, 61.9 MB in 156 files.

| Subject | Papers with pictures | Not covered |
|---|---|---|
| Maths | 35 of 35 (2001 to 2026, the 2016 exemplar and specimen, the 2019 specimen) | none |
| Mechanics | 24 of 27 | 2002, 2007 and 2008 (see below); parts of 2004 and 2011 |
| Physics | 29 of 29 (2001 to 2026, both versions of 2013 to 2015, the specimen) | none |

Not covered, and why:

- **Mechanics 2002, 2007, 2008** (39 questions): the only files for these years are handwritten worked solutions, not marking
  instructions. They keep their link to the paper's own PDF; their cards have no button.
- **Mechanics 2011**: the marking file holds Section A only, so only A1 to A10 have pictures (B1, B3, B5, B6 do not).
- **Mechanics 2004**: the marking file holds Section C only, so only C1 to C9 have pictures (D2, D4, D5 do not).

The other Mechanics papers are covered in full. `report.json` lists every covered paper with its cutter, file, number of questions
(`questions` of the site's `of`), strips and size.

## Three cutters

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

A paper is written only when **every** question on the site's list is found, in order (or every question in the `only` list that
`spec.py` gives for a partial file). Papers that do not pass are skipped and printed as `SKIP`; a missing PDF prints `MISSING`.

The site lists only tagged questions, so a question the site does not list is cut as an optional filler (`fill_labels`) rather than
failing the paper.

## Rebuilding

```
pip install pdfplumber numpy pillow        # and pdftoppm from poppler-utils
pip install rapidocr-onnxruntime           # only for the six scanned papers (SCAN, SCAN_PAGES in spec.py)
python3 tools/marking/build_marking.py --pdfs <folder with the marking PDFs named in spec.py> --inject
```

- `spec.py` says which PDF holds which paper (a PDF with Paper 1 and Paper 2 lists both ids in file order) and which options each
  one needs: `TABLE`, `FREE`, `SCAN`, `SCAN_PAGES`, `PHYSICS` (skips the marking-issue pages in front of the Physics solutions with
  `start_re`), and `only` for a file that holds just some questions.
- `--table FILE` also writes the lookup table as JSON, so a trial build can be looked at without touching `index.html`
  (`tests/marking_ink.py` takes that JSON and a strip folder as optional arguments).
- `--inject` rewrites the `MARKING_PICTURES` line of `index.html` and refuses to run when paper ids are given.
- The marks added up from the Max mark column are a second check, not a cut. `report.json` flags a question when they come out
  lower than the site's marks; each flag in this version was looked at by eye. Marks that add up to *more* than the site's marks are
  normal where a scheme gives an alternative method as well.
- The pictures of the 48 papers that existed before the older papers were added are byte-identical after a rebuild.
- If any file in `m/` changes, also change `OFFLINE_APPROX_BYTES` in `index.html` (it is the exact total size of `q/`, `m/` and
  `formulae/`; this version has 110029832) and, for files that already existed, `OFFLINE_VERSION` together with `MEDIA_CACHE` in
  `sw.js`. This version only added files, so neither was changed.

## Checks

```
node tests/marking.test.mjs     # the table, the files, the page's own lookup functions (knows the two partial papers)
python3 tests/marking_ink.py    # no picture ends by slicing through a line of text or the heading row
```

`marking_ink.py` skips the six scanned papers: a scan has noise and slightly tilted lines that the ink check reads as cuts, so those
were checked by eye instead.
