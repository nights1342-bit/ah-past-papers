"""Checks the marking pictures themselves: no picture ends by slicing through a line of text or a symbol.

Run with:  python3 tests/marking_ink.py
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

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
table = json.loads(re.search(r'^const MARKING_PICTURES = (\{.*\});$', html, re.M).group(1))
DARK = 150
RULE_RUN = 40      # a dark run this long in one row is a table rule, not text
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
    strips = {}
    for n, (part, y, h) in entry['q'].items():
        name = f'{paper}.webp' if entry['parts'] == 1 else f'{paper}-{part + 1}.webp'
        if name not in strips:
            strips[name] = np.array(Image.open(os.path.join(ROOT, 'm', name)).convert('L'))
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
