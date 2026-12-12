"""Cut the marking instructions of the older papers, which are printed as plain solutions (no ruled table with a heading row).

Each question's solution starts with its number in bold at the left margin ("1.", "A4.", "A 4"). The text layer gives where every
number sits; the picture of a question runs from its number to the next question's number (across pages), with the running page
header and footer left out. A paper is accepted only when every question on the site's list is found, in order, in one
consistent style (same font, size and left edge), so a numbered list inside a solution is not taken for a question.

    analyse(pdf_path, expected, fill=True) -> dict(ok, problems, questions, site_idx, ...)
    cut_questions(pdf_path, res)          -> {question index: PIL image, 1000 px wide}
"""
import collections
import re
import statistics
import subprocess
import tempfile
import os

import numpy as np
import pdfplumber
from PIL import Image

import cut_marking as cm

OUT_W = cm.OUT_W
PAD_PT = 8.0
LABEL = re.compile(r'^(?:[A-D]\s?)?\d{1,2}\.?(?:\([A-Za-z0-9]{1,4}\))*$')          # '4', '4.', 'A4.', '5.(a)(i)'
LEFT_FRACTION = 0.3             # a question number sits in the left third of the page


def _words(page):
    ws = page.extract_words(keep_blank_chars=False, use_text_flow=False, extra_attrs=['fontname', 'size'])
    return sorted(ws, key=lambda w: (round(w['top']), w['x0']))


_OCR_ENGINE = None
OCR_DPI = 150


def _ocr_engine():
    global _OCR_ENGINE
    if _OCR_ENGINE is None:
        from rapidocr_onnxruntime import RapidOCR          # pip install rapidocr-onnxruntime; only scanned PDFs need it
        _OCR_ENGINE = RapidOCR()
    return _OCR_ENGINE


def _ocr_page(pdf_path, i):
    """A scanned page with no text layer: read it with OCR and return (width pt, height pt, words) shaped like _words().
    Each OCR line becomes words whose x positions are spread over the line's box by character count, which is enough to find the left edge
    of a line (where a question number sits) and its height. Results are cached in the temp folder so a rebuild does not read the scan again."""
    import hashlib, json
    st = os.stat(pdf_path)
    key = hashlib.sha1(f'{os.path.abspath(pdf_path)}|{st.st_size}|{st.st_mtime_ns}|{OCR_DPI}|{i}'.encode()).hexdigest()[:20]
    cache = os.path.join(tempfile.gettempdir(), 'marking-ocr')
    os.makedirs(cache, exist_ok=True)
    cf = os.path.join(cache, key + '.json')
    if os.path.exists(cf):
        d = json.load(open(cf))
        return d['w'], d['h'], d['words']
    with tempfile.TemporaryDirectory() as td:
        subprocess.run(['pdftoppm', '-r', str(OCR_DPI), '-f', str(i + 1), '-l', str(i + 1), '-png', pdf_path, f'{td}/p'], check=True)
        f = [x for x in os.listdir(td) if x.endswith('.png')][0]
        img = Image.open(f'{td}/{f}').convert('RGB')
    k = 72.0 / OCR_DPI
    res, _ = _ocr_engine()(np.asarray(img))
    words = []
    for box, text, conf in (res or []):
        xs, ys = [p[0] for p in box], [p[1] for p in box]
        x0, x1, y0, y1 = min(xs) * k, max(xs) * k, min(ys) * k, max(ys) * k
        toks = text.split()
        if not toks:
            continue
        total = sum(len(t) for t in toks) + len(toks) - 1
        cur = x0
        for t in toks:
            wx = (x1 - x0) * len(t) / total
            words.append(dict(text=t, x0=cur, x1=cur + wx, top=y0, bottom=y1, fontname='ocr', size=y1 - y0))
            cur += (x1 - x0) * (len(t) + 1) / total
    words.sort(key=lambda w: (round(w['top']), w['x0']))
    d = dict(w=img.width * k, h=img.height * k, words=words)
    json.dump(d, open(cf, 'w'))
    return d['w'], d['h'], d['words']



def _norm(text):
    return re.sub(r'\d+', '#', text.lower())


def _wordlike(text):
    """A word that can be part of a running header or footer: three letters or more, or a two-letter capitalised tag such as 'AH'."""
    letters = re.sub(r'[^A-Za-z]', '', text)
    return len(letters) >= 3 or (len(letters) == 2 and letters.isupper())


def running_text(pages):
    """Words that sit in the top or bottom band of many pages (page numbers, the title line, a table's heading row): not part of a solution.
    A top-band word counts when the same word is there on half the pages whatever its exact height (the heading row moves by a few points)."""
    top_count, bottom_count = collections.Counter(), collections.Counter()
    for p in pages:
        top_seen, bottom_seen = set(), set()
        for w in p['words']:
            if w['top'] < p['h'] * 0.14 and _wordlike(w['text']):
                top_seen.add(_norm(w['text']))
            if w['top'] < p['h'] * 0.14 and re.fullmatch(r'\d{4}', w['text']):
                top_seen.add(w['text'])                                  # the year in a title line
            if w['top'] > p['h'] * 0.82 and _wordlike(w['text']):
                bottom_seen.add(_norm(w['text']))
            if w['top'] > p['h'] * 0.9 and re.fullmatch(r'\d{1,3}', w['text']):
                bottom_seen.add('#')                                  # a page number
        top_count.update(top_seen)
        bottom_count.update(bottom_seen)
    need = max(3, int(0.5 * len(pages)))
    return ({k for k, c in top_count.items() if c >= need}, {k for k, c in bottom_count.items() if c >= need})


def candidates(pages):
    """Every word that looks like a question number, with the style it is printed in."""
    out = []
    for p in pages:
        ws = p['words']
        body = [w['x0'] for w in ws if not p['run'](w) and w['x0'] > 10]
        left = min(body) if body else 0          # a question number is the leftmost thing on its page (the table or the text is indented from it)
        for k, w in enumerate(ws):
            if p['run'](w):
                continue
            text, x1 = w['text'], w['x1']
            if w['x0'] > p['w'] * LEFT_FRACTION or w['x0'] > left + 18:
                continue
            if re.fullmatch(r'[A-D]', text) and k + 1 < len(ws):         # 'A' then '4' on the same line
                nxt = ws[k + 1]
                if abs(nxt['top'] - w['top']) < 3 and 0 <= nxt['x0'] - w['x1'] < 14 and re.fullmatch(r'\d{1,2}\.?', nxt['text']):
                    text, x1 = text + nxt['text'], nxt['x1']
                else:
                    continue
            if not LABEL.match(text):
                continue
            label = re.match(r'[A-D]?\d{1,2}', text.replace(' ', '')).group(0)
            style = (text.endswith('.'),)
            out.append(dict(page=p['i'], top=w['top'], x0=w['x0'], label=label, style=style))
    return out


def match_in_order(cands, full):
    """Walk the candidates in page order, taking each one that is the next label expected (see cut_marking.next_label)."""
    got, i = [], 0
    for c in sorted(cands, key=lambda c: (c['page'], c['top'], c['x0'])):
        j = cm.next_label(full, i, c['label'])
        if j is not None:
            got.append((c, j))
            i = j + 1
    return got


def analyse(pdf_path, expected, fill=True, first_page=0, start_re=None, ocr=False, page_per_question=False, end_re=None):
    pdf = pdfplumber.open(pdf_path)
    pages = []
    if ocr:                           # a scan: there is no text layer, so read every page
        for i in range(len(pdf.pages)):
            w, h, words = _ocr_page(pdf_path, i)
            pages.append(dict(i=i, w=w, h=h, words=words, ocr=True))
        if start_re:
            hit = [p['i'] for p in pages if re.search(start_re, ' '.join(x['text'] for x in p['words']), re.I)]
            if not hit:
                return dict(ok=False, problems=[f'no page matches {start_re!r}'], questions=[], site_idx=[])
            first_page = max(first_page, hit[0])
        pages = [p for p in pages if p['i'] >= first_page]
    else:
        if start_re:                       # the solutions begin on the first page whose text matches (earlier pages hold general marking notes)
            hit = [i for i, pg in enumerate(pdf.pages) if re.search(start_re, pg.extract_text() or '', re.I)]
            if not hit:
                return dict(ok=False, problems=[f'no page matches {start_re!r}'], questions=[], site_idx=[])
            first_page = max(first_page, hit[0])
        for i, pg in enumerate(pdf.pages):
            if i < first_page:
                continue
            pages.append(dict(i=i, w=float(pg.width), h=float(pg.height), words=_words(pg)))
    if end_re:                             # the solutions end before the first later page whose text matches (the next section's title page)
        stop = [k for k, p in enumerate(pages) if k > 0 and re.search(end_re, ' '.join(x['text'] for x in p['words']), re.I)]
        if stop:
            pages = pages[:stop[0]]
    if not any(p['words'] for p in pages):
        return dict(ok=False, problems=['no text layer'], questions=[], site_idx=[])
    run_top, run_bottom = running_text(pages)
    for p in pages:
        # "page 3" printed in the foot: the number is running text because the word before it is
        p['page_nos'] = {id(b) for a, b in zip(p['words'], p['words'][1:])
                         if _norm(a['text']) == 'page' and _norm(a['text']) in run_bottom and a['top'] > p['h'] * 0.82
                         and re.fullmatch(r'\d{1,3}', b['text']) and abs(a['top'] - b['top']) < 3}
        # the footer line is the line that holds the word "Page" (sometimes split into 'Pag' + 'e'); table rows can run down to just above it
        p['foot_ys'] = [w['top'] for w in p['words'] if w['top'] > p['h'] * 0.8 and _norm(w['text']) in ('page', 'pag')]
        p['run'] = lambda w, p=p: (id(w) in p['page_nos']
                                   or w['top'] > p['h'] * (0.9 if p.get('ocr') else 0.97)      # a scan's footer is not reliably read as 'Page 3'
                                   or any(abs(w['top'] - y) < 4 for y in p['foot_ys'])
                                   or (w['top'] < p['h'] * 0.14 and (_norm(w['text']) in run_top or w['text'] in run_top))
                                   or (w['top'] > p['h'] * 0.82 and _norm(w['text']) in run_bottom and _wordlike(w['text']))
                                   or (w['top'] > p['h'] * 0.9 and '#' in run_bottom and re.fullmatch(r'\d{1,3}', w['text']) is not None))
    full = cm.fill_labels(expected) if fill else [(lab, True) for lab in expected]
    cands = candidates(pages)
    if page_per_question:
        return _one_page_each(pages, full, cands, expected)
    by_style = collections.defaultdict(list)
    for c in cands:
        by_style[c['style']].append(c)
    best, best_got = None, []
    groups = dict(by_style)
    if len(by_style) > 1:
        groups[('all',)] = list(cands)         # some papers print the numbers with a full stop on early pages and without on later ones
    for style, cs in groups.items():
        # a style may be shared by a numbered list inside the solutions: take the walk that finds most of the site's labels
        got = match_in_order(cs, full)
        score = (sum(1 for _, j in got if full[j][1]), -len(cs))
        if best is None or score > best[0]:
            best, best_got = (score, style), got
    problems = []
    questions = []
    for c, j in best_got:
        questions.append(dict(label=c['label'], page0=c['page'], top=c['top'], site=full[j][1], marks=0))
    site_idx = [k for k, q in enumerate(questions) if q['site']]
    if len(site_idx) != len(expected):
        got_labels = {questions[k]['label'] for k in site_idx}
        problems.append(f"found {len(site_idx)} of {len(expected)} questions; first missing {next((l for l in expected if l not in got_labels), None)!r}")
    return dict(ok=not problems, problems=problems, questions=questions, site_idx=site_idx, pages=pages, style=best[1] if best else None)


def _close(text, vocabulary, cutoff=0.72):
    """Is the OCR'd word close to one of the words of a printed heading? ('auswer' ~ 'Answer', 'alloeation' ~ 'Allocation')"""
    import difflib
    t = re.sub(r'[^A-Za-z]', '', text).lower()
    return len(t) >= 4 and any(difflib.SequenceMatcher(None, t, v.lower()).ratio() >= cutoff for v in vocabulary)


def _one_page_each(pages, full, cands, expected):
    """Some scanned papers put every question on a page of its own, each under the table's heading, and the OCR misses numbers now and then.
    The k-th solution page is then the k-th question. Accepted only when there are exactly as many solution pages as questions, and every
    number that OCR did read on a page agrees with the question expected there."""
    if len(pages) != len(full):
        return dict(ok=False, problems=[f'{len(pages)} solution pages for {len(full)} questions'], questions=[], site_idx=[])
    problems, questions = [], []
    for p, (label, on_site) in zip(pages, full):
        body = [w for w in p['words'] if not p['run'](w)]
        if not body:
            return dict(ok=False, problems=[f'page {p["i"]} has no text'], questions=[], site_idx=[])
        read = sorted([c for c in cands if c['page'] == p['i']], key=lambda c: c['top'])[:1]
        if read and read[0]['label'] != label:
            problems.append(f'page {p["i"]} reads as question {read[0]["label"]} where {label} is expected')
        # the picture starts below the table's heading row ("Sample answer and mark allocation | Notes | Margin"), which OCR reads unevenly
        heading = [w for w in p['words'] if w['top'] < p['h'] * 0.25
                   and (_close(w['text'], ('Notes', 'Margin', 'Marks', 'Sample', 'Answer', 'Allocation', 'Physics', 'Higher', 'Advanced')) or w['text'] in ('AH', 'and'))]
        head_bottom = max([w['bottom'] for w in heading] + [0])
        below = [w for w in body if w['top'] > head_bottom] or body
        questions.append(dict(label=label, page0=p['i'], top=min(w['top'] for w in below), site=on_site, marks=0))
    site_idx = [k for k, q in enumerate(questions) if q['site']]
    if len(site_idx) != len(expected):
        problems.append(f'found {len(site_idx)} of {len(expected)} questions')
    return dict(ok=not problems, problems=problems, questions=questions, site_idx=site_idx, pages=pages, style=('page',))


def _render(pdf_path, page_index, scale):
    with tempfile.TemporaryDirectory() as td:
        subprocess.run(['pdftoppm', '-r', str(72 * scale), '-f', str(page_index + 1), '-l', str(page_index + 1), '-gray', '-png', pdf_path, f'{td}/p'], check=True)
        f = [x for x in os.listdir(td) if x.endswith('.png')][0]
        return np.asarray(Image.open(f'{td}/{f}').convert('L'))


def _snap(gray, y, up=True, reach=26):
    """Nearest completely blank pixel row to y, looking up (or down) at most reach px; y itself when there is none."""
    step = -1 if up else 1
    for d in range(0, reach):
        yy = y + step * d
        if 0 <= yy < gray.shape[0] and (gray[yy] > 200).all():
            return yy
    return y


def _rule_above(gray, y, reach=90, cover=0.8):
    """The pixel row at the nearest solid horizontal line within reach px above row y (the top border of a table row), else None."""
    w = gray.shape[1]
    for yy in range(min(y, gray.shape[0] - 1), max(y - reach, 0), -1):
        if (gray[yy] < 150).sum() >= cover * w:
            while yy + 1 < gray.shape[0] and (gray[yy + 1] < 200).sum() >= cover * w:
                yy += 1
            return yy          # the next picture keeps the line as its top border; the one before it ends at the line
    return None


def _trim_rules(img, min_gap=2, max_thick=5):
    """Drop a full-width hairline that the solutions draw between questions when it ends up at the very top or bottom of a picture."""
    a = np.asarray(img.convert('L'))
    h, w = a.shape
    if h < 40:
        return img
    ruled = (a < 140).sum(axis=1) >= 0.6 * w          # rows that are (part of) a horizontal rule
    ink = (a < 200).sum(axis=1) > 0

    def edge(rows):                                     # rows: indexes from the edge inwards; returns how many rows to drop
        i = 0
        while i < len(rows) and not ink[rows[i]]:
            i += 1
        j = i
        while j < len(rows) and ruled[rows[j]]:
            j += 1
        if j == i or j - i > max_thick:
            return 0
        k = j
        while k < len(rows) and not ink[rows[k]]:
            k += 1
        return k - min(6, k - j) if k - j >= min_gap and k < len(rows) else 0       # leave a little white between the cut and the text

    top = edge(list(range(h)))
    bottom = edge(list(range(h - 1, -1, -1)))
    if top == 0 and bottom == 0:
        return img
    return img.crop((0, top, w, h - bottom)) if h - top - bottom >= 20 else img


def cut_questions(pdf_path, res):
    pages = {p['i']: p for p in res['pages']}
    qs = res['questions']
    first = qs[0]['page0']
    scheme = [i for i in sorted(pages) if i >= first]
    body = {}
    for i in scheme:
        p = pages[i]
        ws = [w for w in p['words'] if not p['run'](w)]
        body[i] = ws
    # lines that end a block of solutions (END OF ... SOLUTIONS / MARKING INSTRUCTIONS / SECTION A) and 'Section' headings: no solution runs
    # across them, and the line itself is not part of any picture
    barrier = collections.defaultdict(list)
    for i in scheme:
        for w in body[i]:
            if w['text'] in ('SECTION', 'Section') and w['x0'] < pages[i]['w'] * 0.4:
                barrier[i].append(w['top'])
            if w['text'].strip('[') == 'END':
                line = sorted([v for v in body[i] if abs(v['top'] - w['top']) < 3 and v['x0'] >= w['x0']], key=lambda v: v['x0'])
                if [v['text'] for v in line[:2]] == [w['text'], 'OF']:
                    barrier[i].append(w['top'])
    last = qs[-1]
    stop_page = scheme[-1]
    for i in scheme:
        if i >= last['page0'] and any(b > (last['top'] if i == last['page0'] else -1) for b in barrier.get(i, [])):
            stop_page = i
            break
    use = [i for i in scheme if i <= stop_page]
    xs0 = [w['x0'] for i in use for w in body[i] if w['x0'] > 20]
    xs1 = [w['x1'] for i in use for w in body[i] if w['x1'] < pages[i]['w'] - 20]
    crop_x0 = min(xs0) - PAD_PT
    crop_x1 = max(xs1) + PAD_PT
    scale = OUT_W / (crop_x1 - crop_x0)
    imgs = {}
    for i in use:
        g = _render(pdf_path, i, scale)
        x0 = int(round(crop_x0 * scale))
        sub = g[:, max(x0, 0): max(x0, 0) + OUT_W]
        if x0 < 0:
            sub = np.pad(sub, ((0, 0), (-x0, 0)), constant_values=255)
        if sub.shape[1] < OUT_W:
            sub = np.pad(sub, ((0, 0), (0, OUT_W - sub.shape[1])), constant_values=255)
        imgs[i] = sub
    def start_of(q):
        """Where a question's picture begins on its first page: (points, pixel row)."""
        ws = body[q['page0']]
        # a tall fraction (or a figure label) on the number's line is drawn higher: start above the highest such word, but not above a bold
        # heading line, then at the first blank pixel row above
        tops = [w['top'] for w in ws if q['top'] - 16 <= w['top'] < q['top'] - 1 and 'bold' not in w['fontname'].lower()]
        y0 = min(tops + [q['top']]) - 3
        gray = imgs[q['page0']]
        rule = _rule_above(gray, int(round(q['top'] * scale)))
        if rule is not None:                      # a ruled table: the question's row begins at the line above its number
            return y0, rule
        return y0, _snap(gray, int(round(y0 * scale)), up=True, reach=10)

    out = {}
    for k, q in enumerate(qs):
        pieces = []
        for i in use:
            if i < q['page0']:
                continue
            sub = imgs[i]
            ws = body[i]
            top_body = min([w['top'] for w in ws] or [0])
            bot_body = max([w['bottom'] for w in ws] or [0])
            nxt = [qq for qq in qs[k + 1:k + 2]]
            if i == q['page0']:
                y0, y0px = start_of(q)
            else:
                # a later page begins below the running heading (the table's heading row), not in the middle of its text
                head = [w['bottom'] for w in pages[i]['words'] if pages[i]['run'](w) and w['top'] < pages[i]['h'] * 0.14]
                y0 = max([top_body - 4] + [h + 2 for h in head if h < top_body])
                y0px = int(round(y0 * scale))
            y1 = bot_body + 4
            stop, by_next = res.get('style') == ('page',), False      # a question with a page of its own ends with the page
            if nxt and nxt[0]['page0'] == i:
                y1 = nxt[0]['top'] - 3
                stop, by_next = True, True
            # a Section heading between this question and the next ends this question's picture
            for b in sorted(barrier.get(i, [])):
                # on the page where the question starts, a heading above the number is not in the way; on a later page any heading ends it
                if (b > y0 + 8 or i != q['page0']) and b - 3 < y1:
                    y1 = b - 3
                    stop, by_next = True, False
                    break
            if by_next:
                # ends at the line above the next question's row, else at the first blank row above its number; when the number sits in
                # the middle of a figure (no blank row), exactly where the next picture begins so that nothing is cut through or shown twice
                n0 = nxt[0]
                rule = _rule_above(sub, int(round(n0['top'] * scale)))
                blank = _snap(sub, int(round(y1 * scale)), up=True)
                y1px = rule if rule is not None else (blank if (sub[blank] > 200).all() else start_of(n0)[1])
            else:
                y1px = _snap(sub, int(round(y1 * scale)), up=True) if stop else int(round(y1 * scale))
            if y1px - y0px >= 10:
                pieces.append(Image.fromarray(sub[max(y0px, 0):y1px]))
            if stop:
                break
        if not pieces:
            continue
        H = sum(pc.height for pc in pieces)
        canvas = Image.new('L', (OUT_W, H), 255)
        y = 0
        for pc in pieces:
            canvas.paste(pc, (0, y)); y += pc.height
        out[k] = _trim_rules(canvas).convert('RGB')
    return out
