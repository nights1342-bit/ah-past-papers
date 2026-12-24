# Grade A Challenge

120 long questions for a student aiming at nearly full marks: 2 for every topic of `DATA.topics`, in `maths.txt`, `physics.txt` and `mechanics.txt`. They are the second set in the site's Past Paper Style Questions book. They were written for this site, in the style of an Advanced Higher paper. None is copied from a past paper, a textbook or another site, and none repeats a question of `tools/style/`; keep it that way.

Every question stays inside the course specification. It is made hard in the ways the exam does it: an unfamiliar context, a result to prove before it is used, no hint about the method, algebra in place of numbers, two topics or subjects in one question, or a part that asks for a reason. `W` says which, and names the course report where one shows that candidates find it difficult. Check a report before naming it.

## Changing them

1. Change the text file, or a drawing in `figures.mjs`.
2. `python3 tools/hard/check.py` works out the answers that have a check (it needs `sympy`). Explanations and derivations have none: read them through.
3. `node tools/build-hard.mjs <topic id>` draws the pictures in `hard/` and writes `HARD_QUESTIONS` in `index.html`. It needs Playwright with Chromium and the font Carlito. With no topic it draws them all, in under a minute.
4. `node tools/build-owner.mjs`, then `node tests/hard.test.mjs`.

`node tools/build-hard.mjs --pdf <folder>` writes the questions and the marking instructions of each subject as PDFs to print.

A student's marks and working are kept under the topic and the number of the question, so change a question in place and add new ones at the end of a topic.

## Layout of the text

As in `tools/style/README.md` (`==`, `Q`, parts, `T`, `$...$`, `$$...$$`, `A`, `C`), with these differences:

```
P 1                              maths only: 1 is a question without a calculator, 2 with one
X conservation of energy         the other topics it uses (printed as "Also uses")
W In 2025 few candidates ...     why it is hard, printed under the marking instructions
FIG orbit                        a drawing from figures.mjs, where it stands in the question
CAP A                            its caption: Figure 1A in question 1, Figure 2A in question 2
& Copy the graph and ...         more text of the part above, after a drawing or a formula
(c) (i) ...                      a part inside a part
c.ii> what earns the mark ;; $working$
AFIG name                        a drawing under the marking instructions
```

Every line of the marking instructions is worth one mark, so the marks beside the parts are counted, never typed.
