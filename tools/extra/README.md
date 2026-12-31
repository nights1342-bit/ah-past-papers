# Extra Questions: adding a batch of PDFs

Extra Questions are PDF question sets, booklets and revision notes kept apart from the past paper questions. They live in `extra/<subject>/<category>/`, and the list the page shows is
built into `index.html` (section `extraQuestions.js`, between the `extra-data` markers). Both come from one manifest per subject,
`tools/extra/<subject>.json` (`maths`, `physics` and `mechanics` are there).

## The manifest (what you write)

```json
{
  "subject": "maths",
  "skipped": [{ "from": "folder/copy (1).pdf", "reason": "a byte-for-byte copy of ..." }],
  "groups": [
    { "unit": "Calculus", "categories": [
      { "id": "differentiation", "name": "Differentiation", "files": [
        { "from": "questions by topic/Differentiation/Basic-Differentiation-Q-A-F.pdf", "title": "Basic differentiation", "kind": "qa" }
      ] }
    ] }
  ]
}
```

- `unit` is the heading a group of categories is shown under (a topic category uses the course unit the topic list already has).
- `id` is a plain lower-case id (it becomes the folder name and the address `#<subject>/extra/<id>`); `name` is what the card says.
- `from` is the file's path inside the folder you were given. `title` is what the list shows: write it from the PDF's own cover and say no
  more than the cover does. `kind` is `q` (questions only), `qa` (questions with answers or worked solutions in the same PDF), `ws` (worked
  solutions on their own), `ms` (marking instructions on their own, as a marking scheme prints them) or `notes` (teaching or revision notes).
  The same title may appear twice in a category with different kinds (a homework sheet and its solutions share a title).
- A source that is not a PDF (a Word file, say) has to be converted first, outside the repository, and the converted PDF put in the folder you
  pass to `add`. Give its entry a `convertedFrom` note saying what it was and how it was converted; it is then the one kind of file that is not a
  byte-for-byte copy, and `tests/extra.test.mjs` lists the converted files by name, so a new one needs that list updated.
- A file that is a byte-for-byte copy of another goes under `skipped`, not in a category. Every PDF in the folder must be in a category or in
  `skipped`, or `add` stops and lists the ones that are not.

## Commands

```
node tools/build-extra.mjs add <subject> "<folder of PDFs>"   # copy the PDFs, fill in pages/bytes/sha256, write the list into index.html
node tools/build-owner.mjs                                    # owner.html is made from index.html
node tools/build-extra.mjs --check                            # nothing out of date, missing, changed or unlisted?
node tests/extra.test.mjs && node tests/browser/extra-ui.mjs
```

`add` also draws the first page of each new PDF into `covers/extra/`, which is the picture on its card; `node tools/build-extra.mjs covers` does only that (with `--force`, for every PDF).
A PDF of worked solutions gets no card of its own when a PDF of questions in its category has the same title: it is on that PDF's page.

`add` needs `pdfinfo` and `pdftoppm` (poppler-utils) to count pages and draw the pictures. The PDFs are copied exactly as they are; their checksums are recorded, and `--check` (and
the unit test) fails if a file under `extra/` changes, goes missing or is added without being listed.

The pages a student works through one at a time, and the question book (owner copy), need three more things for a new PDF, written by hand in `index.html` next to `EXTRA_TOPICS`:
`EXTRA_TOPICS` has the topics of each page. `EXTRA_ANSWERS` has the pages that are only answers, which get no numbered box, and the page
where the answers to each page of questions start. `EXTRA_CUTS` has, for a page that mixes topics, the strips of the page (in thousandths of its height, from the
top) and the topics of each strip. `node tests/questionbook.test.mjs` checks that they agree with each other, but not that a strip is in the right place: look at the page.

Mechanics was added the same way (`tools/extra/mechanics.json` is the example for a folder whose homework sets mix topics: each set is filed under
the topic it mostly covers, and its title lists what is in it). Its Question bank is one PDF that cannot
be split by topic, so it sits in one category with the five handwritten solution scans, each titled with the question numbers it covers. Extra Questions keep no past papers or sets of past paper questions: Mechanics' Homework 7 (a scan of the 2003 Advanced Higher paper), four
physics "Past Paper Homework" sets and two maths "older SQA questions" booklets were taken out (manifest entries and PDFs deleted, the lists rebuilt). Take a file out the same way: delete its entries (and the category if it empties), delete the
PDFs under `extra/`, then run `node tools/build-extra.mjs covers`, `node tools/build-extra.mjs` and `node tools/build-owner.mjs`. A non-PDF
in the folder (Mechanics had a text file holding a link to a question generator site) is not copied and is not in the manifest. A subject whose list
is empty shows "Nothing added yet" on its card and "No extra questions yet" on its page by themselves; every subject has questions now, so no test
covers that wording in a browser (the unit test still checks that an unknown subject has no categories).
