"""Repairs a marking PDF whose Greek letters and signs come out as boxes or wrong letters.

    python3 -I tools/marking/fix_symbol_font.py in.pdf out.pdf

Physics 2014 (both versions) and 2015 (Revised) name the font Symbol without holding a copy of it, and say its letters are in the ordinary
Windows order. pdftoppm believes that, and draws theta, pi or a multiplication sign as something else. This takes the wrong order away, so the
font's own order is used. Run it on the three files before build_marking.py. Needs pypdf.
"""
import sys

from pypdf import PdfReader, PdfWriter
from pypdf.generic import NameObject

writer = PdfWriter(clone_from=PdfReader(sys.argv[1]))
fixed = 0
for obj in writer._objects:
    if not isinstance(obj, dict) or obj.get('/Type') != '/Font' or obj.get('/Subtype') != '/TrueType':
        continue
    if 'Symbol' not in str(obj.get('/BaseFont')) or '/Encoding' not in obj:
        continue
    descriptor = obj.get('/FontDescriptor')
    if descriptor is not None and '/FontFile2' in descriptor.get_object():
        continue
    del obj['/Encoding']
    obj[NameObject('/Subtype')] = NameObject('/Type1')
    fixed += 1
writer.write(sys.argv[2])
print(f'{fixed} font(s) repaired')
