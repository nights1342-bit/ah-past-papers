"""Checks the marking pictures themselves: no picture ends by slicing through a line of text or a symbol.

Run with:  python3 tests/marking_ink.py
(To check a trial build instead of the site:  python3 tests/marking_ink.py TABLE.json STRIP_DIR, e.g. the files that
 tools/marking/build_marking.py --table writes next to the strips it was told to write with --out.)
Needs Pillow and NumPy (pip install pillow numpy); without them it says so and exits 0.

Each marking picture ends at a row of the table, so its last pixel row should be white or a table rule. This reads the last rows of every
picture in the strips in m/ and fails when ink that is neither a horizontal rule nor a vertical rule touches the very last row, which is
what a cut through a line of text looks like. It also fails when a picture starts with ink right at its first row that is not the
table's top rule (a heading row cut in half), and when a picture is almost blank.
"""
import json
import os
import re
import sys

try:
    import numpy as np
    from PIL import Image
except ImportError as err:  # the check is optional
    print(f'skipped: {err}. Install pillow and numpy to run it.')
    sys.exit(0)

# Paper pictures cut from scans (read with OCR, see tools/marking/README.md). A scan's table lines are slightly tilted and its paper is
# speckled, so ink at the very edge of a picture is normal there and this test cannot tell it from a cut; those pictures were checked by eye.
SCANNED = {'maths-2001', 'maths-2002', 'mechanics-2004', 'mechanics-2006', 'physics-2001', 'physics-2002'}
# Mechanics 2004 is a scan for Section C only; Section D came from a typeset PDF, so its pictures are checked like any other.
TYPESET_IN_SCANNED = {'mechanics-2004': {'D2', 'D4', 'D5'}}

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
if len(sys.argv) == 3:
    table = json.load(open(sys.argv[1], encoding='utf-8'))
    STRIPS = sys.argv[2]
else:
    html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
    table = json.loads(re.search(r'^const MARKING_PICTURES = (\{.*\});$', html, re.M).group(1))
    STRIPS = os.path.join(ROOT, 'm')
DARK = 150
RULE_RUN = 24      # a dark run this long in one row is a table rule (the narrow marks columns give short ones), not text
TOLERATE = 2       # ink pixels allowed at the edge (anti-aliasing of a rule's end)


def edge_ink(rows):
    """Dark pixels in the last row of `rows` (a few rows, last one is the edge) that are not part of a rule."""
    dark = rows < DARK
    last = dark[-1].copy()
    # vertical rules: columns that are dark through the rows above too
    vertical = dark[:-1].all(axis=0) if dark.shape[0] > 1 else np.zeros_like(last)
    last &= ~vertical
    # horizontal rules: long runs in the row
    padded = np.concatenate(([0], last.view(np.int8), [0]))
    d = np.diff(padded)
    for a, b in zip(np.where(d == 1)[0], np.where(d == -1)[0]):
        if b - a >= RULE_RUN:
            last[a:b] = False
    return int(last.sum())


failures, checked = [], 0
for paper, entry in sorted(table.items()):
    if paper in SCANNED and paper not in TYPESET_IN_SCANNED:
        continue
    strips = {}
    for n, (part, y, h) in entry['q'].items():
        if paper in SCANNED and n not in TYPESET_IN_SCANNED[paper]:
            continue
        name = f'{paper}.webp' if entry['parts'] == 1 else f'{paper}-{part + 1}.webp'
        if name not in strips:
            strips[name] = np.array(Image.open(os.path.join(STRIPS, name)).convert('L'))
        img = strips[name][y:y + h]
        checked += 1
        ink = edge_ink(img[-4:])
        if ink > TOLERATE:
            failures.append(f'{paper} Q{n}: {ink} ink pixels on the last row, so a line of text may be cut')
        top = img[:4][::-1]  # same test, reading the first row as the edge
        ink = edge_ink(top)
        if ink > TOLERATE:
            failures.append(f'{paper} Q{n}: {ink} ink pixels on the first row, so the heading row may be cut')
        if (img < DARK).mean() < 0.004:
            failures.append(f'{paper} Q{n}: almost blank')

if failures:
    print('\n'.join(failures))
    print(f'\n{len(failures)} problems in {checked} marking pictures')
    sys.exit(1)
print(f'{checked} marking pictures checked, ok')
