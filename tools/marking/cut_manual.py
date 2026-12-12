"""Cuts handwritten worked solutions (scans or photographs, no text layer) into one picture per question.

The marking cutters read a PDF's text layer to find where each question starts. A handwritten page has none, so the places are written down by
hand instead, in spec.py (MANUAL): for each question, the pieces of pages it takes, in the order they are read. A piece is
(page, top, bottom): page counted from 1, top and bottom in pixels of the page drawn 1000 px wide (None for the edge of the page). A top or a bottom
that is a number is only a rough place: it snaps to the middle of the nearest blank band between lines of writing, so a cut never goes through
a line. Everything is then trimmed to the ink, a ruled line left at the top or bottom of a piece (the line a student drew between two questions)
is dropped, and the pieces are stacked with a small gap.

    cut_pieces(pdf, regions, look) -> {label: RGB image, 1000 px wide}

look says how to clean the page: black and white are grey levels; a grey at or below black becomes black and one at or above white becomes
white, so the faint grid of squared paper drops out; holes=True also whitens the faint rings the punched holes leave in the left margin. Leave it out for clean tablet writing.
"""
import os
import re
import subprocess
import tempfile

import numpy as np
from PIL import Image

OUT_W = 1000
INK_BELOW = 150          # after cleaning, a pixel darker than this is ink (a ring left by a punched hole is lighter than that)
MIN_INK_PX = 3           # a row with fewer ink pixels than this is blank (a speck of dust)
SIDE_MARGIN = 70         # the left edge of a scanned page has the punched holes: not looked at when finding blank bands (cleaning removes them from the picture)
SNAP_REACH = 70          # how far from the rough place a cut may move to find a blank band
RULE_BELOW = 230         # a ruled line is pencil too faint to count as writing, so it is looked for at this lighter grey
RULE_THICK = 8           # a ruled line is at most this many rows thick
RULE_SHARE = 0.4         # and runs across at least this share of the page's width
MIN_BAND = 6             # rows a blank band must have to take a cut
PAD = 16                 # white rows kept above and below the ink
PIECE_GAP = 12           # white rows between two pieces of the same question
MIN_HEIGHT = 90          # a one-line solution is given white rows above and below up to this height (the site shows nothing shorter than 80)


def render_pages(pdf, pages, workdir):
    """Draws the given pages (1-based) of pdf 1000 px wide as greyscale arrays. Returns {page: 2-D uint8 array}."""
    out = {}
    for n in sorted(set(pages)):
        prefix = os.path.join(workdir, f'page{n}')
        subprocess.run(['pdftoppm', '-r', '150', '-scale-to-x', str(OUT_W), '-scale-to-y', '-1', '-gray', '-png', '-f', str(n), '-l', str(n), pdf, prefix], check=True)
        hit = [f for f in os.listdir(workdir) if re.fullmatch(re.escape(f'page{n}') + r'-0*' + str(n) + r'\.png', f)]
        if len(hit) != 1:
            raise SystemExit(f'{pdf}: page {n} was not drawn')
        out[n] = np.asarray(Image.open(os.path.join(workdir, hit[0])).convert('L'))
    return out


def erase_hole_rings(gray, edge=110, lo=24, hi=40):
    """Whitens the shaded discs the punched holes of squared paper leave on a scan: a blob 24 to 40 px across, about as wide as tall, in the
    left `edge` px, that is mostly filled (a handwritten O or 0 is a thin line round paper, so it is mostly empty). Returns a copy."""
    g = gray.copy()
    zone = g[:, :edge] < 245
    seen = np.zeros_like(zone)
    h, w = zone.shape
    for y0 in range(h):
        for x0 in np.where(zone[y0] & ~seen[y0])[0]:
            if seen[y0, x0]:
                continue
            stack, cells = [(y0, x0)], []
            seen[y0, x0] = True
            while stack:
                y, x = stack.pop()
                cells.append((y, x))
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        yy, xx = y + dy, x + dx
                        if 0 <= yy < h and 0 <= xx < w and zone[yy, xx] and not seen[yy, xx]:
                            seen[yy, xx] = True
                            stack.append((yy, xx))
            if len(cells) < 200:
                continue
            ys = [c[0] for c in cells]
            xs = [c[1] for c in cells]
            bh, bw = max(ys) - min(ys) + 1, max(xs) - min(xs) + 1
            if lo <= bh <= hi and lo <= bw <= hi and 0.65 <= bh / bw <= 1.3 and len(cells) >= 0.55 * bh * bw:
                y_a, y_b, x_a, x_b = max(0, min(ys) - 2), min(h, max(ys) + 3), max(0, min(xs) - 2), min(edge, max(xs) + 3)
                block = g[y_a:y_b, x_a:x_b]
                g[y_a:y_b, x_a:x_b] = np.where(block >= 130, 255, block)
    return g


def clean(gray, look):
    """Stretches the greys so pencil comes out dark and the paper white. look = {'black': n, 'white': n} or None."""
    if not look:
        return gray
    black, white = float(look['black']), float(look['white'])
    if look.get('holes'):
        gray = erase_hole_rings(gray)
    return np.clip((gray.astype(np.float32) - black) * (255.0 / (white - black)), 0, 255).astype(np.uint8)


def ink_rows(gray):
    return (gray[:, SIDE_MARGIN:] < INK_BELOW).sum(axis=1) >= MIN_INK_PX


def blank_bands(ink):
    """[(first blank row, one past the last)] for each run of at least MIN_BAND blank rows."""
    bands, y, n = [], 0, len(ink)
    while y < n:
        if ink[y]:
            y += 1
            continue
        s = y
        while y < n and not ink[y]:
            y += 1
        if y - s >= MIN_BAND:
            bands.append((s, y))
    return bands


def snap(ink, rough):
    """The middle of the blank band nearest to row rough, or None when there is none within SNAP_REACH."""
    best = None
    for s, e in blank_bands(ink):
        mid = (s + e) // 2
        d = 0 if s <= rough < e else min(abs(mid - rough), abs(s - rough), abs(e - rough))
        if d <= SNAP_REACH and (best is None or d < best[0]):
            best = (d, rough if s <= rough < e else mid)
    return None if best is None else best[1]


def trim(gray):
    """Cuts the white off top and bottom, keeping PAD rows; None when the piece has no ink at all."""
    rows = np.where((gray < INK_BELOW).sum(axis=1) >= MIN_INK_PX)[0]
    if not len(rows):
        return None
    return gray[max(0, rows[0] - PAD): min(len(gray), rows[-1] + 1 + PAD)]


def cut_pieces(pdf, regions, look=None):
    """regions: {label: [(page, top, bottom), ...]}. Returns {label: RGB image}."""
    pages_needed = [p for pieces in regions.values() for p, _, _ in pieces]
    with tempfile.TemporaryDirectory(prefix='marking-manual-') as work:
        raw = render_pages(pdf, pages_needed, work)
    pages = {n: clean(g, look) for n, g in raw.items()}
    inks = {n: ink_rows(g) for n, g in pages.items()}
    out = {}
    for label, pieces in regions.items():
        parts = []
        for page, top, bottom in pieces:
            g, ink = pages[page], inks[page]
            h = g.shape[0]
            y0 = 0 if top is None else snap(ink, top)
            y1 = h if bottom is None else snap(ink, bottom)
            if y0 is None or y1 is None or y1 - y0 < 20:
                raise SystemExit(f'{os.path.basename(pdf)} {label}: no blank band near page {page} rows {top}..{bottom} (cut {y0}..{y1})')
            piece = g[y0:y1]
            # a ruled line the student drew under (or over) a solution is left out
            piece = strip_edge_rules(piece)
            piece = trim(piece)
            if piece is None:
                raise SystemExit(f'{os.path.basename(pdf)} {label}: page {page} rows {y0}..{y1} are empty')
            parts.append(piece)
        height = sum(len(p) for p in parts) + PIECE_GAP * (len(parts) - 1)
        canvas = np.full((height, OUT_W), 255, np.uint8)
        y = 0
        for p in parts:
            canvas[y:y + len(p), :p.shape[1]] = p
            y += len(p) + PIECE_GAP
        if height < MIN_HEIGHT:
            extra = MIN_HEIGHT - height
            canvas = np.vstack([np.full((extra // 2, OUT_W), 255, np.uint8), canvas, np.full((extra - extra // 2, OUT_W), 255, np.uint8)])
        out[label] = Image.fromarray(canvas).convert('RGB')
    return out


def strip_edge_rules(gray):
    """Whitens a long thin line at the very top or bottom of a piece: the line a student drew between two questions belongs to neither."""
    g = gray.copy()
    w = g.shape[1]
    dark = (g < RULE_BELOW).sum(axis=1)
    has = dark >= MIN_INK_PX
    for bottom in (True, False):
        for _ in range(2):
            idx = np.where(has)[0]
            if not len(idx):
                break
            if bottom:
                e = idx[-1]
                s = e
                while s > 0 and has[s - 1]:
                    s -= 1
            else:
                s = idx[0]
                e = s
                while e < len(has) - 1 and has[e + 1]:
                    e += 1
            if e - s + 1 <= RULE_THICK and dark[s:e + 1].max() >= RULE_SHARE * w:
                g[s:e + 1] = 255
                has[s:e + 1] = False
            else:
                break
    return g
