# Past Paper Style Questions

The questions and mark schemes of the site's **Past Paper Style Questions** book: 10 for every topic of `DATA.topics`, in `maths.txt`, `physics.txt` and `mechanics.txt`. They were written for this site, in the style of an Advanced Higher paper. None is copied from a past paper, a textbook or another site; keep it that way.

## Changing them

1. Change the text file. The layout is below.
2. `python3 tools/style/check.py` works the answers out again (it needs `sympy`).
3. `node tools/build-style.mjs <topic id>` draws the pictures in `style/` and writes `STYLE_QUESTIONS` in `index.html`. It needs Playwright with Chromium and the font Carlito. With no topic it draws them all, in about a minute.
4. `node tools/build-owner.mjs`, then `node tests/style.test.mjs`.

A student's marks and working are kept under the topic and the number of the question, so change a question in place and add new ones at the end of a topic.

## Layout of the text

```
== m-diff-rules                  a topic
Q Product rule with a power      a question: its short title, shown in search and in the Failed list
Given $f(x)=x^3e^{2x}$, find:    the text. $...$ is maths in a line, $$...$$ maths on its own line (KaTeX)
(a) $f'(x)$.                     a part
T Time (s) ;; 0 ;; 5             a row of a table; the first cell is its heading
FIG incline 30                   a drawing: incline <degrees>, or beam <length> ;; up <at> <label> ;; down <at> <label>
A                                the mark scheme follows
a> use the product rule ;; $3x^2e^{2x}+\dots$     one mark of part (a): what earns it ;; the working
> factorise ;; $x^2e^{2x}(3+2x)$                  the same in a question with no parts
PLOT -6 5 -9 6 ;; x*x/(x+1) ;; v -1 ;; l 1 -1 ;; pt 0 0      a graph under the mark scheme: ranges, curve, asymptotes, points
C same(diff(x**2,x), 2*x)        a check for check.py, never shown
```

Every line of a mark scheme is worth one mark, so the marks beside the parts are counted, never typed.
