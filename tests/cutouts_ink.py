"""Checks the question pictures themselves: no cut slices through a mark (a bracket, fraction bar, exponent, limit).

Run with:  python3 tests/cutouts_ink.py
Needs Pillow, NumPy and OpenCV (pip install pillow numpy opencv-python-headless); without them it says so and exits 0.

A cut is the row where one question's picture ends and the next one starts inside a strip. The old cuts were made a few points
above each question number, which sliced through anything taller than the number: the top of a fraction or matrix stayed at the
bottom of the question above, and the question itself started with half a symbol. This finds those cuts: it joins the dark
pixels of each strip into marks and fails if one mark has pixels on both sides of a cut.
"""
import json
import os
import re
import sys

try:
    import cv2
    import numpy as np
    from PIL import Image
except ImportError as err:  # the check is optional
    print(f'skipped: {err}. Install pillow, numpy and opencv-python-headless to run it.')
    sys.exit(0)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
pictures = json.loads(re.search(r'const QUESTION_PICTURES = (\{.*?\});\n', html).group(1))
SPECK = 6  # marks smaller than this many pixels are scanner dust, not ink (only judged on scanned, grey-paper strips)


def marks_crossing(path, cuts):
    """Marks of the strip that have dark pixels both just above and at a cut. Returns [(cut, top, bottom)]."""
    grey = np.array(Image.open(path).convert('L'))
    background = float(np.median(grey))
    dark = grey < min(160, background - 40)
    # a rule that runs most of the strip (the answer margin, a scan border) is not part of a question
    columns = dark.mean(axis=0) < 0.25
    columns[:12] = False
    columns[-12:] = False
    dark[:, ~columns] = False
    count, labels, stats, _ = cv2.connectedComponentsWithStats(dark.astype(np.uint8), connectivity=8)
    found = []
    for i in range(1, count):
        top = int(stats[i, cv2.CC_STAT_TOP])
        bottom = top + int(stats[i, cv2.CC_STAT_HEIGHT]) - 1
        if background < 240 and stats[i, cv2.CC_STAT_AREA] < SPECK:
            continue
        for cut in cuts:
            if top <= cut - 1 and bottom >= cut:
                found.append((cut, top, bottom))
    return found


failures = []
checked = 0
for paper, entry in sorted(pictures.items()):
    by_part = {}
    for n, (part, y, h) in entry['q'].items():
        by_part.setdefault(part, []).append((y, h, n))
    for part, items in by_part.items():
        items.sort()
        name = f'{paper}.webp' if entry['parts'] == 1 else f'{paper}-{part + 1}.webp'
        cuts = {y: n for y, h, n in items[1:]}  # where each question after the first starts
        # a cut that follows a question the site does not list is also a start
        cuts.update({y + h: None for (y, h, n), (y2, h2, n2) in zip(items, items[1:]) if y + h != y2})
        for cut, top, bottom in marks_crossing(os.path.join(ROOT, 'q', name), list(cuts)):
            failures.append(f'{paper} Q{cuts[cut]}: a mark from row {top} to {bottom} crosses the cut at row {cut}')
        checked += len(cuts)

print(f'{checked} cuts checked')
for line in failures:
    print('FAIL', line)
if failures:
    print(f'{len(failures)} cuts slice through a mark')
    sys.exit(1)
print('ok: no cut slices through a mark')
