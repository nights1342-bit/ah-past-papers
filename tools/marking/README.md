# Marking instructions under each question

`m/` holds the official marking instructions, cut into one picture per question, so a question card can show them under the question
(the **Show marking instructions** button). `index.html` finds each picture through `MARKING_PICTURES`, a table
`paper id -> { parts, q: { question number: [strip, y, height] } }` shaped like `QUESTION_PICTURES`; the files are
`m/<paper>.webp` or `m/<paper>-<n>.webp`, 1000 px wide, the same strip layout as `q/`.

## What a picture is

The rows of the marking table that belong to one question, with the table's heading row (Question / Expected Answer / Max mark ...) on top,
rendered from the SQA PDF so the text stays sharp. A question whose rows run over several pages is stitched into one picture.

## Coverage in this version

48 of the site's 91 papers, 688 of 1,297 questions, 41.0 MB in 100 files.

| Subject | Papers with pictures | Not yet |
|---|---|---|
| Maths | 18 of 35: 2016 to 2019 (one paper each), 2021 to 2026 (Paper 1 and Paper 2), the 2019 specimen (both papers) | 2001 to 2015, the 2016 exemplar and specimen |
| Mechanics | 10 of 27: 2016 to 2019, 2021 to 2026 | 2002 to 2015, the 2015 exemplar and specimen, the specimen |
| Physics | 20 of 29: 2010 to 2019 and 2021 to 2026 (both versions of 2013 to 2015, where the site lists two), the specimen | 2001 to 2009 |

`report.json` lists every covered paper with its file, number of questions, strips and size.

The papers that are not covered have older layouts that the cutter does not read yet (free text rather than a ruled table, or rows
labelled A1, A2 ...). They keep their link to the paper's own marking instructions; their cards simply have no button.

## Rebuilding

```
pip install pdfplumber numpy pillow        # and pdftoppm from poppler-utils
python3 tools/marking/build_marking.py --pdfs <folder with the marking PDFs named in spec.py> --inject
```

- `spec.py` says which PDF holds which paper (a PDF with Paper 1 and Paper 2 lists both ids in file order).
- The cutter (`cut_marking.py`) reads the PDF's text layer to find where each question's rows start (its number in the first column,
  with its mark in the Max mark column on the same row), and the page's drawn lines to cut on row boundaries. A paper is written only
  when **every** question on the site's list is found, in order. Papers that do not pass are skipped and printed as `SKIP`.
- The marks added up from the Max mark column are a second check, not a cut. `report.json` flags a question when they come out lower
  than the site's marks. Seven papers have such a flag; each was looked at by eye and cut correctly (the marks column there is laid out
  differently, or the marks are written as "(12)" under the rows). Marks that add up to *more* than the site's marks are normal where a
  scheme gives an alternative method as well.
- `--inject` rewrites the `MARKING_PICTURES` line of `index.html`. If any file in `m/` changes, also change `OFFLINE_APPROX_BYTES` in
  `index.html` (the test says the new number) and, for files that already existed, `OFFLINE_VERSION` together with `MEDIA_CACHE` in `sw.js`.

## Checks

```
node tests/marking.test.mjs     # the table, the files, the page's own lookup functions
python3 tests/marking_ink.py    # no picture ends by slicing through a line of text or the heading row
```
