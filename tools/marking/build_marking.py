"""Cuts the marking instructions PDFs listed in spec.py into the strips in m/ and writes where each question's rows are.

    python3 tools/marking/build_marking.py --pdfs DIR [--out m] [--inject] [paper-id ...]

Needs: pdfplumber, numpy, Pillow (pip install pdfplumber numpy pillow) and pdftoppm from poppler-utils.
Reads the site's papers and question numbers from index.html (the DATA line), cuts every paper in spec.py (or only the ids named at
the end), writes <out>/<paper>.webp or <out>/<paper>-<n>.webp, and with --inject replaces the MARKING_PICTURES and WORKED_MARKING lines of index.html.
A paper is written only when every question the spec asks for is found, in order (a paper may take its questions from more than one file). tools/marking/report.json lists, per paper, the
questions whose marks added up from the Max mark column are fewer than the site's marks (the marks are a check, not a cut).
"""
import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
import cut_marking as cm
import cut_free as cf
import cut_manual as cmn
from spec import SPEC, MANUAL


def site_papers(index_html):
    text = open(index_html, encoding='utf-8').read()
    m = re.search(r'^const DATA = (\{.+\}|\{\n[\s\S]*?\n\});$', text, re.M)
    if not m:
        sys.exit('no DATA block in index.html')
    return {p['id']: p for p in json.loads(m.group(1))['papers']}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--pdfs', required=True, help='folder holding the marking instructions PDFs named in spec.py')
    ap.add_argument('--out', default=os.path.join(ROOT, 'm'))
    ap.add_argument('--index', default=os.path.join(ROOT, 'index.html'))
    ap.add_argument('--table', help='also write the table of pictures (what --inject would write) to this JSON file')
    ap.add_argument('--inject', action='store_true', help='write the result into the MARKING_PICTURES and WORKED_MARKING lines of index.html')
    ap.add_argument('only', nargs='*', help='only these paper ids (or PDF names)')
    a = ap.parse_args()
    if a.inject and a.only:
        sys.exit('--inject needs a run over every paper in spec.py, so leave the paper ids out')
    papers = site_papers(a.index)
    os.makedirs(a.out, exist_ok=True)
    # Everything cut for a paper is gathered first, because one paper can take its questions from more than one file (Mechanics 2004 and 2011).
    images = {i: {} for i in papers}     # paper id -> { index of the question in the paper's list: picture }
    wanted = {i: set() for i in papers}  # the indexes the spec says this paper should end up with
    flags = {i: [] for i in papers}
    sources = {i: [] for i in papers}    # [(file, cutter)] in the order they were used
    worked = {i: set() for i in papers}  # indexes whose picture is a worked solution from another source, not the official marking instructions
    for entry in SPEC:
        f, ids = entry[0], entry[1]
        opts = entry[2] if len(entry) > 2 else {}
        if a.only and not any(o == f or o in ids for o in a.only):
            continue
        path = os.path.join(a.pdfs, f)
        if not os.path.exists(path):
            print('MISSING FILE', f)
            continue
        only = opts.get('only')
        items = [(i, j) for i in ids for j, q in enumerate(papers[i]['questions']) if only is None or q['n'] in only]
        for i, j in items:
            wanted[i].add(j)
        exp = [papers[i]['questions'][j]['n'] for i, j in items]
        if opts.get('free'):
            cutter = cf
            res = cf.analyse(path, exp, start_re=opts.get('start_re'), end_re=opts.get('end_re'), ocr=bool(opts.get('ocr')),
                          page_per_question=bool(opts.get('page_per_question')))
        else:
            cutter = cm
            res = cm.analyse(path, exp, **{k: v for k, v in opts.items() if k in ('fill', 'continuation', 'letters')})
        if len(res['site_idx']) != len(exp):
            print('SKIP', f, res['problems'][:1])
            continue
        imgs = cutter.cut_questions(path, res)
        for i in ids:
            if any(ii == i for ii, _ in items):
                sources[i].append((f, 'free' if opts.get('free') else 'table'))
        for k, (i, j) in enumerate(items):
            pq = papers[i]['questions'][j]
            idx = res['site_idx'][k]
            if idx not in imgs:
                flags[i].append(f"{pq['n']}: no image")
                continue
            images[i][j] = imgs[idx]
            counted = res['questions'][idx]['marks']
            if cutter is cm and pq['marks'] is not None and counted < pq['marks']:
                flags[i].append(f"{pq['n']}: counted {counted} of {pq['marks']}")
            if imgs[idx].height < 80 or imgs[idx].height > 6000:
                flags[i].append(f"{pq['n']}: height {imgs[idx].height}")
    # Handwritten worked solutions, cut from regions written down by hand (cut_manual.py). Worked, not official.
    for f, i, look, regions in MANUAL:
        if a.only and not (f in a.only or i in a.only):
            continue
        path = os.path.join(a.pdfs, f)
        if not os.path.exists(path):
            print('MISSING FILE', f)
            continue
        by_label = {q['n']: j for j, q in enumerate(papers[i]['questions'])}
        unknown = [n for n in regions if n not in by_label]
        if unknown:
            sys.exit(f'{f}: {unknown} are not questions of {i}')
        for n in regions:
            wanted[i].add(by_label[n])
        got = cmn.cut_pieces(path, regions, look)
        sources[i].append((f, 'manual'))
        for n, img in got.items():
            j = by_label[n]
            images[i][j] = img
            worked[i].add(j)
            if img.height < 80 or img.height > 6000:
                flags[i].append(f'{n}: height {img.height}')
    table, report, worked_table = {}, {}, {}
    for i, qs in ((i, papers[i]['questions']) for i in papers):
        mine = images[i]
        if not mine and not wanted[i]:
            continue
        if len(mine) != len(wanted[i]):
            print('SKIP paper', i, 'missing', [qs[j]['n'] for j in sorted(wanted[i] - set(mine))], flags[i])
            continue
        for old in os.listdir(a.out):  # strips of an earlier run with more parts
            if old == f'{i}.webp' or re.fullmatch(re.escape(i) + r'-\d+\.webp', old):
                os.remove(os.path.join(a.out, old))
        parts, spots = cm.make_strips(mine, a.out, i)
        table[i] = dict(parts=parts, q={qs[j]['n']: spots[j] for j in sorted(spots)})
        if worked[i]:
            worked_table[i] = True if worked[i] == set(mine) else [qs[j]['n'] for j in sorted(worked[i])]
        size = sum(os.path.getsize(os.path.join(a.out, x)) for x in os.listdir(a.out)
                   if x == f'{i}.webp' or re.fullmatch(re.escape(i) + r'-\d+\.webp', x))
        files = [f for f, _ in sources[i]]
        report[i] = dict(file=' + '.join(files), cutter='+'.join(dict.fromkeys(c for _, c in sources[i])), questions=len(mine), of=len(qs),
                         parts=parts, bytes=size, flags=flags[i], **({'worked': worked_table[i]} if i in worked_table else {}))
        note = f'  worked: {worked_table[i]}' if i in worked_table else ''
        print(f"{i:24} {len(mine):2}q/{len(qs):2} parts={parts} {size / 1e6:5.2f} MB  flags={len(flags[i])} {'; '.join(flags[i][:4])}{note}")
    if not a.only:
        json.dump(report, open(os.path.join(HERE, 'report.json'), 'w'), indent=1, sort_keys=True)
    print('papers', len(table), 'total MB %.1f' % (sum(r['bytes'] for r in report.values()) / 1e6))
    if a.table:
        json.dump({k: table[k] for k in sorted(table)}, open(a.table, 'w'), separators=(',', ':'))
    if a.inject:
        text = open(a.index, encoding='utf-8').read()
        for name, value in (('MARKING_PICTURES', {k: table[k] for k in sorted(table)}), ('WORKED_MARKING', {k: worked_table[k] for k in sorted(worked_table)})):
            line = f'const {name} = ' + json.dumps(value, separators=(',', ':')) + ';'
            text, n = re.subn(rf'^const {name} = .*;$', lambda _: line, text, flags=re.M)
            if n != 1:
                sys.exit(f'expected exactly one {name} line in index.html')
        open(a.index, 'w', encoding='utf-8').write(text)
        print('MARKING_PICTURES and WORKED_MARKING written to index.html')


if __name__ == '__main__':
    main()
