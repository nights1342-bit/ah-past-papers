# Extra Questions: adding a batch of PDFs

Extra Questions are PDF question sets that are not from past papers. They live in `extra/<subject>/<category>/`, and the list the page shows is
built into `index.html` (section `extraQuestions.js`, between the `extra-data` markers). Both come from one manifest per subject,
`tools/extra/<subject>.json` (`maths` is there; `physics` and `mechanics` come next).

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
  solutions on their own) or `notes` (teaching notes with examples). The same title may appear twice in a category with different kinds.
- A file that is a byte-for-byte copy of another goes under `skipped`, not in a category. Every PDF in the folder must be in a category or in
  `skipped`, or `add` stops and lists the ones that are not.

## Commands

```
node tools/build-extra.mjs add <subject> "<folder of PDFs>"   # copy the PDFs, fill in pages/bytes/sha256, write the list into index.html
node tools/build-owner.mjs                                    # owner.html is made from index.html
node tools/build-extra.mjs --check                            # nothing out of date, missing, changed or unlisted?
node tests/extra.test.mjs && node tests/browser/extra-ui.mjs
```

`add` needs `pdfinfo` (poppler-utils) to count pages. The PDFs are copied exactly as they are; their checksums are recorded, and `--check` (and
the unit test) fails if a file under `extra/` changes, goes missing or is added without being listed.

Physics and Mechanics: when their first PDFs arrive, the same steps apply. The card on the subject's page and the Extra Questions page
switch from "Nothing added yet" to the categories by themselves as soon as the subject's list is not empty.
