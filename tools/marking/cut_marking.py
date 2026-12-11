"""Cut a marking-instructions PDF into one picture per question.

Reads the PDF's text layer to find where each question's marking starts (the question number in the first column) and
the page's rendered pixels to find the table's row lines, then crops each question's rows (with the table's heading row
on top) and stacks them into strips the page can cut again. A paper is accepted only when every question on the
site's list is found, in order, and the marks added up from the Max mark column agree with the site's marks.

Usage as a module:  analyse(pdf_path, papers) -> result dict;  render(result, outdir) -> writes strips and returns spots.
"""
import os, re, subprocess, tempfile, json, statistics
import numpy as np
import pdfplumber
from PIL import Image

OUT_W = 1000
PAD_PT = 6.0
OVERHANG_PT = 25.0         # most a word may hang over the table's edge and still be kept
MAX_STRIP_H = 12000          # webp allows 16383; keep clear of it
GAP = 6                      # white rows between questions in a strip
NUM = re.compile(r'^\d{1,2}\.?$')
LETTER = re.compile(r'^[A-D]$')           # a section letter in the first column, with the question number in the column beside it (Mechanics 2013-2015)


def words_of(page):
    ws = page.extract_words(keep_blank_chars=False, use_text_flow=False, extra_attrs=[])
    return sorted(ws, key=lambda w: (round(w['top'], 0), w['x0']))


def long_lines(edges, minlen=300.0):
    """Row lines of a table. A table's lines are often drawn cell by cell, so edges at the same height are joined first.
    Returns [(y, x0, x1)] for every height whose joined edges span at least minlen."""
    rows = {}
    for e in edges:
        rows.setdefault(round(e['top'] / 1.2), []).append((e['x0'], e['x1'], e['top']))
    out = []
    for k, segs in rows.items():
        segs.sort()
        joined = []
        for a, b, _ in segs:
            if joined and a <= joined[-1][1] + 3:
                joined[-1][1] = max(joined[-1][1], b)
            else:
                joined.append([a, b])
        best = max(joined, key=lambda j: j[1] - j[0])
        if best[1] - best[0] >= minlen:
            out.append((sum(t for _, _, t in segs) / len(segs), joined[0][0], joined[-1][1]))   # the whole row's extent, gaps between cells included
    return sorted(out)


def header_of(ws, edges=()):
    """The table's heading row on a page: the words 'Question' ... 'Max' near the top. Returns (top, bottom, mark_x) or None.
    The bottom is the row line under the words when the page draws one, else a little below the words."""
    # a page title can say "... for each Question" above the table, so take the 'Question' word that has 'Max' on its row
    q, maxw = None, None
    for cand in sorted((w for w in ws if w['text'] == 'Question' and w['top'] < 170), key=lambda w: (w['top'], w['x0'])):
        near = [w for w in ws if w['text'] == 'Max' and abs(w['top'] - cand['top']) < 24 and w['x0'] > cand['x0']]
        if near:
            q, maxw = cand, near[0]
            break
    if q is None:
        return None
    long_edges = [y for y, _, _ in long_lines(edges)]
    low = max(w['bottom'] for w in ws if q['top'] - 14 <= w['top'] <= q['top'] + 20 and w['top'] < 175)
    below = [y for y in long_edges if y > maxw['top'] + 8 and y < q['top'] + 60]
    bottom = below[0] if below else low
    top = min(w['top'] for w in ws if q['top'] - 14 <= w['top'] <= q['top'] + 4 and w['top'] < 175)
    return top, bottom, (maxw['x0'] + maxw['x1']) / 2


def hlines(gray, x0, x1, min_frac=0.88):
    """y positions (px) of horizontal rules spanning most of x0..x1."""
    seg = gray[:, x0:x1] < 150
    need = int((x1 - x0) * min_frac)
    out = []
    run = False
    for y in range(seg.shape[0]):
        row = seg[y]
        # longest dark run in the row
        if row.sum() < need:
            ok = False
        else:
            d = np.diff(np.concatenate(([0], row.view(np.int8), [0])))
            starts, ends = np.where(d == 1)[0], np.where(d == -1)[0]
            ok = bool((ends - starts).max() >= need)
        if ok and not run:
            out.append([y, y])
        elif ok and run:
            out[-1][1] = y
        run = ok
    return [(a + b) / 2 for a, b in out]


def next_label(full, i, label):
    """Index in full of the label found next: the one expected, or a later one when the labels between are not on the site's list."""
    for j in range(i, len(full)):
        if full[j][0] == label:
            return j
        if full[j][1]:
            return None
    return None


def fill_labels(expected):
    """The site lists only the questions it has tagged, but a marking scheme prints every question. Returns [(label, on_site)] in the
    order the scheme prints them: the site's labels with the numbers missing between them (and before the first one) filled in as
    not-on-site, so a question the site leaves out still ends the picture of the one above it. Labels are 'N' or a letter then N."""
    out, prev = [], None
    for lab in expected:
        m = re.fullmatch(r'([A-Za-z]*)(\d+)', lab)
        if m:
            pre, n = m.group(1), int(m.group(2))
            lo = (prev[1] + 1) if prev and prev[0] == pre else 1
            for k in range(lo, n):
                out.append((f'{pre}{k}', False))
            prev = (pre, n)
        else:
            prev = None
        out.append((lab, True))
    return out


def analyse(pdf_path, expected, dpi_hint=None, fill=False, continuation=False, letters=False):
    """expected: list of site labels in order (all the papers in this file, one after another).
    With letters, a section letter (A, B ...) in the first column and the number beside it make the label (A2).
    With continuation, pages after the first heading row that have no heading row of their own (some schemes print it only on the first
    page, or leave it off the last page) are read as more of the table, up to the page that says END OF.
    With fill, numbers the site leaves out are looked for too (see fill_labels); res['site_idx'] lists, for each expected label, its
    index in res['questions'].
    Returns dict(ok, problems, questions=[{label, pieces:[(page, y0_pt, y1_pt)], marks}], pages=..., crop=(x0, x1))."""
    pdf = pdfplumber.open(pdf_path)
    pages = []
    for i, pg in enumerate(pdf.pages):
        ws = words_of(pg)
        edges = [e for e in pg.edges if e['orientation'] == 'h' and (e['x1'] - e['x0']) > 100]
        hd = header_of(ws, edges)
        pages.append(dict(i=i, w=float(pg.width), h=float(pg.height), words=ws, header=hd, edges=edges))
    for p in pages:
        p['head_src'] = p['i']
    if continuation:
        prev, ended = None, False
        for p in pages:
            if p['header']:
                prev = p
                continue
            if prev is None or ended:
                continue
            body = [w for w in p['words'] if 20 < w['top'] and w['bottom'] < p['h'] - 55]
            if not body:
                continue
            t = min(w['top'] for w in body) - 4
            p['header'] = (t, t, prev['header'][2])
            p['head_src'] = prev['head_src']
            if re.search(r'END OF', ' '.join(w['text'] for w in p['words']), re.I):
                ended = True
    scheme = [p for p in pages if p['header']]
    if not scheme:
        return dict(ok=False, problems=['no table heading rows found'], questions=[], site_idx=[])
    # where the question numbers sit: the commonest x of "N." words in the left fifth of scheme pages
    xs = [round(w['x0']) for p in scheme for w in p['words'] if NUM.match(w['text']) and w['x0'] < p['w'] * 0.2 and w['top'] > p['header'][1]]
    if not xs:
        return dict(ok=False, problems=['no question numbers in the first column'], questions=[], site_idx=[])
    modal = statistics.mode(xs)
    for p in scheme:                                     # where the first column's text starts on this page (it can shift a little between pages)
        cand = [w['x0'] for w in p['words'] if w['top'] > p['header'][1] and w['bottom'] < p['h'] - 55 and w['x0'] > 20]
        p['col1'] = min(cand) if cand else modal
    # horizontal extent of the table, page by page: the lines around the heading row span the whole table
    for p in scheme:
        p['lines'] = [l for l in long_lines(p['edges']) if l[0] > p['header'][0] - 10 and l[0] < p['h'] - 50]
        p['ext'] = (min(l[1] for l in p['lines']), max(l[2] for l in p['lines'])) if p['lines'] else None
    exts = [p['ext'] for p in scheme if p['ext']]
    if exts:
        crop = (statistics.median(e[0] for e in exts), statistics.median(e[1] for e in exts))
    else:                                                 # a table without drawn lines: use where the text sits
        lefts, rights = [], []
        for p in scheme:
            body = [w for w in p['words'] if w['top'] >= p['header'][0] - 2 and w['bottom'] < p['h'] - 60]
            if body:
                lefts.append(min(w['x0'] for w in body)); rights.append(max(w['x1'] for w in body))
        crop = (statistics.median(lefts), statistics.median(rights))
    # drawn lines that cover under four fifths of the page are pieces of the table, not the table: use where the text sits instead
    if exts and (crop[1] - crop[0]) < 0.78 * scheme[0]['w']:
        lefts, rights = [], []
        for p in scheme:
            body = [w for w in p['words'] if w['top'] >= p['header'][0] - 2 and w['bottom'] < p['h'] - 60]
            if body:
                lefts.append(min(w['x0'] for w in body) - 6); rights.append(max(w['x1'] for w in body) + 6)
        crop = (statistics.median(lefts), statistics.median(rights))
        for p in scheme: p['lines'] = []
        exts = []
    for p in scheme:
        if not p['ext'] or not exts or abs((p['ext'][1] - p['ext'][0]) - (crop[1] - crop[0])) > 0.08 * (crop[1] - crop[0]):
            p['ext'] = crop                               # a page whose lines do not look like the table's: use the usual extent
    crop = (crop[0] - PAD_PT, crop[1] + PAD_PT)
    for p in scheme:
        left, right = p['ext'][0] - PAD_PT, p['ext'][1] + PAD_PT
        # some schemes let a few words (a mark in brackets, the end of a guidance line) hang over the table's edge: keep them in the picture
        body = [w for w in p['words'] if w['top'] > p['header'][1] and w['bottom'] < p['h'] - 55]
        over_r = [w['x1'] for w in body if right + 1 < w['x1'] <= p['w'] - 10]
        over_l = [w['x0'] for w in body if 10 <= w['x0'] < left - 1]
        if over_r: right = min(max(over_r) + 3, right + OVERHANG_PT)
        if over_l: left = max(min(over_l) - 3, left - OVERHANG_PT)
        p['crop_x0'] = left
        p['crop_w'] = right - left

    questions = []     # dict(label, starts=[(page, top_pt)], marks, pieces)
    cur = None
    exp_i = 0
    full = fill_labels(expected) if fill else [(lab, True) for lab in expected]
    in_notes = False
    in_commonly = False       # 'Commonly Observed Responses' lists numbered cases; it can run over a page break, and ends at the next real question
    problems = []
    seen_labels = []
    for p in scheme:
        hb = p['header'][1]
        mark_x = p['header'][2]
        body = [w for w in p['words'] if w['top'] > hb - 1 and w['top'] < p['h'] - 55]
        p['starts'] = []
        ys = [l[0] for l in p['lines']]
        ruled = len(ys) >= 3                      # a table with drawn row lines: a Notes cell ends at the next line
        band_of = lambda y: sum(1 for v in ys if v <= y + 1)
        notes_band = None
        row_starts = sorted(v['top'] for v in body if 0 <= v['x0'] - p['col1'] <= 9 and (NUM.match(v['text']) or LETTER.match(v['text']) or v['text'].rstrip(':') in ('Notes', 'Commonly')))
        for w in body:
            t = w['text']
            col1 = 0 <= w['x0'] - p['col1'] <= 9
            if letters and col1 and LETTER.match(t):
                mate = [v for v in body if abs(v['top'] - w['top']) < 3 and 0 < v['x0'] - w['x1'] < 30 and NUM.match(v['text'])]
                if not mate:
                    continue
                t = t + mate[0]['text']                            # 'A' and '2' read as the label A2
            if ruled:
                in_notes = notes_band is not None and notes_band == band_of(w['top'])
            if col1 and t == 'Notes:':
                in_notes = True
                notes_band = band_of(w['top'])
                continue
            if col1 and t == 'Commonly':
                in_commonly = True
                if not ruled: in_notes = False
                continue
            # a question's mark sits in the Max mark column on its first row (centred in a tall row, so up to 60 pt below the number), and
            # before the next row-starting word of the first column (another number, Notes, Commonly Observed Responses)
            nxt_start = min([t for t in row_starts if t > w['top'] + 2] or [p['h']])
            mark_limit = max(min(nxt_start - 1, w['top'] + (400 if ruled else 150)), w['top'] + 8)
            on_line = any(w['top'] - 8 <= v['top'] <= mark_limit and abs((v['x0'] + v['x1']) / 2 - mark_x) <= 13 and re.fullmatch(r'\d{1,2}\.?', v['text']) for v in body)
            if col1 and (NUM.match(t) or (letters and re.fullmatch(r'[A-D]\d{1,2}', t))) and ((not in_notes and not in_commonly) or on_line or w['top'] < hb + 30):   # a question's first row carries its mark on the same line; a numbered note does not
                label = t.rstrip('.')
                if cur is not None and label == cur['label']:
                    continue                                    # the same question's row, carried over a page break
                j = next_label(full, exp_i, label)
                if j is not None:
                    cur = dict(label=label, marks=0, pieces=[], page0=p['i'], site=full[j][1])
                    in_commonly = False
                    in_notes = False; notes_band = None
                    questions.append(cur)
                    p['starts'].append((w['top'], len(questions) - 1))
                    exp_i = j + 1
                else:
                    problems.append(f"page {p['i']+1}: unexpected number {label!r} (wanted {full[exp_i][0] if exp_i < len(full) else 'end'})")
                continue
            if cur is not None and not in_notes and abs((w['x0'] + w['x1']) / 2 - mark_x) <= 13 and re.fullmatch(r'\d{1,2}\.?', t):
                cur['marks'] += int(t.rstrip('.'))
    site_idx = [k for k, q in enumerate(questions) if q['site']]
    if len(site_idx) != len(expected):
        got = {questions[k]['label'] for k in site_idx}
        problems.append(f"found {len(site_idx)} of {len(expected)} questions; first missing {next((l for l in expected if l not in got), None)!r}")
    return dict(ok=not problems, problems=problems, questions=questions, site_idx=site_idx, pages=pages, scheme=[p['i'] for p in scheme], crop=crop, modal=modal)


def render_pages(pdf_path, page_idx, width_pt, scale):
    out = {}
    with tempfile.TemporaryDirectory() as td:
        for i in page_idx:
            subprocess.run(['pdftoppm', '-r', str(72 * scale), '-f', str(i + 1), '-l', str(i + 1), '-gray', '-png', pdf_path, f'{td}/p'], check=True)
        for f in os.listdir(td):
            m = re.search(r'-(\d+)\.png$', f)
            out[int(m.group(1)) - 1] = Image.open(f'{td}/{f}').convert('L').copy()
    return out


def cut_questions(pdf_path, res):
    """-> dict label_index -> PIL image (RGB, width OUT_W)."""
    pages = {p['i']: p for p in res['pages']}
    scales = {i: OUT_W / pages[i]['crop_w'] for i in res['scheme']}      # every page is drawn so its table is exactly OUT_W wide
    imgs = {}
    for i in res['scheme']:
        imgs.update(render_pages(pdf_path, [i], pages[i]['w'], scales[i]))
    cx0, cx1 = 0, OUT_W
    # per page: lines inside the crop, header band, bottom limit
    info = {}
    for i, im in imgs.items():
        p = pages[i]
        px = lambda v, _s=scales[i]: v * _s
        g = np.asarray(im)
        left_px = int(round(px(p['crop_x0'])))
        if left_px < 0:
            g = np.pad(g, ((0, 0), (-left_px, 0)), constant_values=255); left_px = 0
        sub = g[:, left_px: left_px + OUT_W]
        if sub.shape[1] < OUT_W:
            sub = np.pad(sub, ((0, 0), (0, OUT_W - sub.shape[1])), constant_values=255)
        lines = hlines(sub, 0, sub.shape[1])
        hb_pt = p['header'][1]
        # header band: the line above the heading words and the line below them, else padding
        ht = px(p['header'][0]) - 5
        hbpx = px(hb_pt) + 6
        above = [y for y in lines if y <= px(p['header'][0]) + 2]
        below = [y for y in lines if y >= px(hb_pt) - 2]
        if above and px(p['header'][0]) - above[-1] < 40: ht = above[-1] - 1
        if below and below[0] - px(hb_pt) < 40: hbpx = below[0] + 2
        body_words = [w for w in p['words'] if w['top'] > hb_pt and w['bottom'] < p['h'] - 55]
        last_word = max([w['bottom'] for w in body_words] or [hb_pt])
        lastpx = px(last_word) + 8
        bl = [y for y in lines if y >= px(last_word) - 2 and y - px(last_word) < 60]
        bottom = (bl[-1] + 2) if bl else lastpx
        # a table's own bottom edge when it ends lower than the last word (an empty Commonly Observed Responses cell)
        later = [y for y in lines if y > bottom - 1 and y < px(p['h'] - 50)]
        if later: bottom = max(bottom, later[-1] + 2)
        info[i] = dict(lines=lines, ht=int(max(ht, 0)), hb=int(hbpx), bottom=int(min(bottom, sub.shape[0])), sub=sub)
    out = {}
    for qi, q in enumerate(res['questions']):
        pieces = []
        # pages from the question's first page until the next question's first page
        nxt_start = {}
        for p in res['pages']:
            if not p.get('starts'): continue
        first_page = q['page0']
        for i in res['scheme']:
            if i < first_page: continue
            p = pages[i]
            starts = sorted(p['starts'])
            mine = [t for t, k in starts if k == qi]
            nxt = [t for t, k in starts if k > qi]
            inf = info[i]
            px = lambda v, _s=scales[i]: v * _s
            def row_top(start_pt, p=p, inf=inf, px=px):
                # where the row that starts with this number begins: the rule above it, else a little above the highest word that sits just over
                # the number (a fraction's numerator is drawn higher than the number beside it)
                t = px(start_pt)
                above = [y for y in inf['lines'] if y <= t + 2 and t - y < 30]
                if above: return above[-1] - 1
                tops = [w['top'] for w in p['words'] if start_pt - 16 <= w['top'] < start_pt - 1 and w['top'] > p['header'][1]]
                return max(px(min(tops + [start_pt])) - 5, inf['hb'])
            if mine:
                y0 = row_top(mine[0])
            elif i == first_page:
                continue
            else:
                y0 = inf['hb']
            if nxt:
                y1 = row_top(nxt[0])
                last = True
            else:
                y1 = inf['bottom']; last = False
            if i != first_page and not mine and not pieces: continue
            y0, y1 = int(round(max(y0, 0))), int(round(y1))
            if y1 - y0 >= 12:
                pieces.append(Image.fromarray(inf['sub'][y0:y1]))
            if nxt:
                break
            if i != first_page and not any(k == qi for _, k in starts) and False:
                break
        if not pieces:
            continue
        head_i = pages[first_page]['head_src']
        hinf = info[head_i]
        header = Image.fromarray(hinf['sub'][hinf['ht']:hinf['hb']])
        H = header.height + sum(pc.height for pc in pieces)
        canvas = Image.new('L', (OUT_W, H), 255)
        y = 0
        for im in [header] + pieces:
            canvas.paste(im, (0, y)); y += im.height
        out[qi] = canvas.convert('RGB')
    return out


def make_strips(images, outdir, name):
    """images: dict index -> RGB image. Packs them (never splitting one) into strips of at most MAX_STRIP_H rows.
    Writes <outdir>/<name>.webp or <name>-<n>.webp. Returns (parts, {index: [part, y, h]})."""
    parts, cur, y, spots = [], [], 0, {}
    for k in sorted(images):
        im = images[k]
        if cur and y + im.height > MAX_STRIP_H:
            parts.append(cur); cur, y = [], 0
        cur.append((k, im, y)); spots[k] = [len(parts), y, im.height]; y += im.height + GAP
    if cur: parts.append(cur)
    os.makedirs(outdir, exist_ok=True)
    for n, items in enumerate(parts):
        H = items[-1][2] + items[-1][1].height
        strip = Image.new('RGB', (OUT_W, H), (255, 255, 255))
        for k, im, yy in items: strip.paste(im, (0, yy))
        fn = f'{name}.webp' if len(parts) == 1 else f'{name}-{n + 1}.webp'
        strip.save(os.path.join(outdir, fn), 'WEBP', quality=78, method=5)
    return len(parts), spots
