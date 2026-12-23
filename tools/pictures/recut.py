"""Cuts single questions again, by hand-written places, where the automatic cutters lost something.

The question pictures (q/) and marking pictures (m/) were cut by programs that look for question numbers and blank bands. On some pages they cut
through a diagram, a formula or the edge of a column, or ran on into the next question. recut_spec.py lists those questions with the right places,
found by looking at the page. This program cuts them from the official PDF and puts each one back in its picture strip; every other question in
the strip keeps its picture.

    python3 tools/pictures/recut.py --pdfs DIR [--only TEXT] [--dry DIR]

DIR holds q/<paper-id>.pdf (question papers) and m/<paper-id>.pdf (marking schemes or worked solutions), downloaded from the links in DATA.
--dry DIR writes each cut as DIR/<q|m>_<paper>_<question>.png and changes nothing else. Without it, the strips in q/ and m/ and the tables
QUESTION_PICTURES and MARKING_PICTURES in index.html are changed. Then follow tools/marking/README.md: the offline size and version, build-owner, tests.

A place is (page, top, bottom) or (page, top, bottom, left, right): page counted from 1, the rest in pixels of that page drawn 1000 px wide.
Needs numpy, Pillow and pdftoppm (poppler-utils).
"""
import argparse
import io
import json
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recut_spec import EDGES, MOVED_EDGES, RECUT, TRIM  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT_W = 1000
DRAWN_W = 2000          # pages are drawn at twice the final width, then made smaller
MAX_GAP = 44            # a blank band taller than this is shortened to it (space left for the answer)
PAD = 12
BETWEEN = {"q": 0, "m": 6}   # white rows between two questions of a strip
INK = 200               # darker than this counts as writing
QUALITY = 84


def draw(pdf, page, folder):
    base = os.path.join(folder, f'p{page}')
    if not os.path.exists(base + '.png'):
        subprocess.run(['pdftoppm', '-scale-to-x', str(DRAWN_W), '-scale-to-y', '-1', '-gray', '-png', '-singlefile', '-f', str(page), '-l', str(page), pdf, base], check=True)
    return Image.open(base + '.png').convert('L')


def close_gaps(a):
    """Shortens blank bands, and trims the blank rows at the top and bottom."""
    ink = (a < INK).sum(1) > 0
    rows = np.flatnonzero(ink)
    if not len(rows):
        raise SystemExit('nothing drawn in this place')
    keep, blank = [], 0
    for y in range(rows[0], rows[-1] + 1):
        blank = 0 if ink[y] else blank + 1
        if blank <= MAX_GAP:
            keep.append(y)
    white = np.full((PAD, a.shape[1]), 255, np.uint8)
    return np.vstack([white, a[keep], white])


def cut(pdf, places, folder, side, look):
    pieces = []
    for place in places:
        page, top, bottom, left, right = (tuple(place) + side)[:5] if len(place) == 3 else place
        img = draw(pdf, page, folder)
        k = DRAWN_W / 1000
        img = img.crop((round(left * k), round(top * k), round(right * k), round(min(bottom * k, img.height))))
        img = img.resize((OUT_W, round(img.height * OUT_W / img.width)), Image.LANCZOS)
        a = np.asarray(img)
        if look:            # pencil: darken the writing, drop the paper
            a = np.clip((a.astype(np.float32) - look[0]) * 255 / (look[1] - look[0]), 0, 255).astype(np.uint8)
        pieces.append(close_gaps(a))
    return Image.fromarray(np.vstack(pieces)).convert('RGB')


def mend(old, pdf, folder, edge, rows, place, white_before=0):
    """The picture with `rows` rows at its top or bottom edge replaced by the same print, whole, from the page."""
    page, top, bottom, left, right = place
    k = DRAWN_W / 1000
    new = draw(pdf, page, folder).crop((round(left * k), round(top * k), round(right * k), round(bottom * k)))
    new = new.resize((OUT_W, round(new.height * OUT_W / new.width)), Image.LANCZOS).convert('RGB')
    new.paste('white', (0, 0, white_before, new.height))
    kept = old.crop((0, rows, OUT_W, old.height)) if edge == 'top' else old.crop((0, 0, OUT_W, old.height - rows))
    out = Image.new('RGB', (OUT_W, kept.height + new.height + PAD // 2), 'white')
    out.paste(new, (0, PAD // 2 if edge == 'top' else kept.height))
    out.paste(kept, (0, new.height + PAD // 2 if edge == 'top' else 0))
    return out


def table_of(html, name):
    m = re.search(rf'^const {name} = (\{{.*\}});', html, re.M)
    return json.loads(m[1]), m


def strip_name(paper, table, n):
    return f'{paper}.webp' if table[paper]['parts'] == 1 else f'{paper}-{n + 1}.webp'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pdfs', required=True)
    ap.add_argument('--only', default='')
    ap.add_argument('--dry')
    args = ap.parse_args()
    index = os.path.join(ROOT, 'index.html')
    html = open(index, encoding='utf8').read()
    tables = {'q': 'QUESTION_PICTURES', 'm': 'MARKING_PICTURES'}
    data = {k: table_of(html, v)[0] for k, v in tables.items()}
    new = {}
    with tempfile.TemporaryDirectory() as tmp:
        for (kind, paper), spec in RECUT.items():
            if args.only and args.only not in f'{kind}/{paper}':
                continue
            folder = os.path.join(tmp, f'{kind}_{paper}')
            os.makedirs(folder, exist_ok=True)
            pdf = os.path.join(args.pdfs, kind, f'{paper}.pdf')
            for q, places in spec['cuts'].items():
                img = cut(pdf, places, folder, tuple(spec['side']), spec.get('look'))
                new.setdefault((kind, paper), {})[q] = img
                print(f'{kind}/{paper} {q}: {img.height} px high')
                if args.dry:
                    os.makedirs(args.dry, exist_ok=True)
                    img.save(os.path.join(args.dry, f'{kind}_{paper}_{q}.png'))
        # Run once: an edge that has been mended must not be mended again, so EDGES needs --only with the paper that is being changed.
        for (kind, paper), edges in EDGES.items():
            if not args.only or args.only != f'{kind}/{paper}':
                continue
            folder = os.path.join(tmp, f'{kind}_{paper}')
            os.makedirs(folder, exist_ok=True)
            for q, how in edges.items():
                part, y, h = data[kind][paper]['q'][q]
                old = Image.open(os.path.join(ROOT, kind, strip_name(paper, data[kind], part))).convert('RGB').crop((0, y, OUT_W, y + h))
                img = mend(old, os.path.join(args.pdfs, kind, f'{paper}.pdf'), folder, *how)
                new.setdefault((kind, paper), {})[q] = img
                print(f'{kind}/{paper} {q}: {img.height} px high, {how[0]} edge mended')
                if args.dry:
                    os.makedirs(args.dry, exist_ok=True)
                    img.save(os.path.join(args.dry, f'{kind}_{paper}_{q}.png'))
    if args.dry:
        return
    # A formula that stands taller than its line had its top left at the foot of the question before: move the edge between the two.
    for (kind, paper), moves in MOVED_EDGES.items():
        if args.only and args.only not in f'{kind}/{paper}':
            continue
        spots = data[kind][paper]['q']
        for (above, below), row in moves.items():
            (s, y, _), (s2, y2, h2) = spots[above], spots[below]
            if s != s2 or not y < row < y2 + h2:
                raise SystemExit(f'{kind}/{paper} {above}/{below}: row {row} is not between the two questions')
            spots[above], spots[below] = [s, y, row - y], [s, row, y2 + h2 - row]
    for (kind, paper), trims in TRIM.items():
        for q, rows in trims.items():
            s, y, h = data[kind][paper]['q'][q]
            data[kind][paper]['q'][q] = [s, y, min(h, rows)]
            if h > rows and (not args.only or args.only in f'{kind}/{paper}'):
                new.setdefault((kind, paper), {})      # writes the strip again without the rows that were trimmed
    for (kind, paper), cuts in new.items():
        entry = data[kind][paper]
        folder = os.path.join(ROOT, kind)
        for part in range(entry['parts']):
            here = sorted((v[1], q) for q, v in entry['q'].items() if v[0] == part)
            if not any(q in cuts or q in TRIM.get((kind, paper), {}) for _, q in here):
                continue
            path = os.path.join(folder, strip_name(paper, data[kind], part))
            old = Image.open(path).convert('RGB')
            imgs = [cuts.get(q) or old.crop((0, y, OUT_W, y + entry['q'][q][2])) for y, q in here]
            strip = Image.new('RGB', (OUT_W, sum(i.height for i in imgs) + BETWEEN[kind] * (len(imgs) - 1)), 'white')
            y = 0
            for (_, q), img in zip(here, imgs):
                strip.paste(img, (0, y))
                entry['q'][q] = [part, y, img.height]
                y += img.height + BETWEEN[kind]
            out = io.BytesIO()
            strip.save(out, 'WEBP', quality=QUALITY, method=5)
            open(path, 'wb').write(out.getvalue())
            print(f'{os.path.relpath(path, ROOT)}: {strip.height} px high')
    for kind, name in tables.items():
        _, m = table_of(html, name)
        html = html[:m.start(1)] + json.dumps(data[kind], separators=(',', ':'), ensure_ascii=False) + html[m.end(1):]
    open(index, 'w', encoding='utf8').write(html)


if __name__ == '__main__':
    main()
