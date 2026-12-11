# The marking instructions PDFs to cut, by file name in the folder given to build_marking.py --pdfs, each with the ids of the site's papers
# whose marking it holds, in the order they appear in the file: (file, [paper ids]) or (file, [paper ids], options).
# Options: TABLE (the older ruled tables) and FREE (plain solutions, no table) say which cutter reads the file; see cut_marking.analyse and
# cut_free.analyse. 'only' lists the labels to cut when the file lacks some of the paper's questions.
# The older scans have no text layer: SCAN reads them with OCR (pip install rapidocr-onnxruntime; the result is cached in the temp folder).
# Not listed: Mechanics 2002, 2007, 2008, whose only files are handwritten worked solutions rather than marking instructions.
TABLE = dict(fill=True, continuation=True, letters=True)
FREE = dict(free=True)
SCAN = dict(free=True, ocr=True)
PHYSICS = dict(free=True, start_re=r'Sample\s+answers?\s+and\s+mark\s+allocation')       # skips the marking-issues pages that come first
SPEC = [
  ('2026-AH-Maths-2026-MS.pdf', ['maths-2026-p1', 'maths-2026-p2']),
  ('2025-AH-Maths-MS.pdf', ['maths-2025-p1', 'maths-2025-p2']),
  ('2024-AH-Maths-MS.pdf', ['maths-2024-p1', 'maths-2024-p2']),
  ('2023-AH-MS.pdf', ['maths-2023-p1', 'maths-2023-p2']),
  ('AH-2022-Marking-Scheme.pdf', ['maths-2022-p1', 'maths-2022-p2']),
  ('2021-AH-MS.pdf', ['maths-2021-p1', 'maths-2021-p2']),
  ('mi_NAH_Mathematics_mi_2019.pdf', ['maths-2019']),
  ('mi_NAH_Mathematics_mi_2018.pdf', ['maths-2018']),
  ('mi_NAH_Mathematics_mi_2017.pdf', ['maths-2017']),
  ('mi_NAH_Mathematics_mi_2016.pdf', ['maths-2016']),
  ('AH-MS-2019-Specimen.pdf', ['maths-specimen-p1', 'maths-specimen-p2']),
  ('AH-Exemplar-Jan-2016-Marking-Scheme.pdf', ['maths-exemplar-2016'], TABLE),
  ('AH-Specimen-Jan-2016-Marking-Scheme.pdf', ['maths-specimen-2016'], TABLE),
  ('mi_NAH_Mathematics-of-Mechanics_mi_2026.pdf', ['mechanics-2026']),
  ('mi_NAH_Mathematics-of-Mechanics_mi_2025.pdf', ['mechanics-2025']),
  ('mi_NAH_Mathematics-of-Mechanics_mi_2024.pdf', ['mechanics-2024']),
  ('mi_NAH_Mathematics-of-Mechanics_mi_2023.pdf', ['mechanics-2023']),
  ('mi_NAH_Mathematics-of-Mechanics_mi_2022.pdf', ['mechanics-2022']),
  ('Advanced Higher Mechanics marking instructions 2021 (1).pdf', ['mechanics-2021']),
  ('mi_NAH_Mathematics-of-Mechanics_mi_2019.pdf', ['mechanics-2019']),
  ('mi_NAH_Mathematics-of-Mechanics_mi_2018.pdf', ['mechanics-2018']),
  ('mi_NAH_Mathematics-of-Mechanics_mi_2017.pdf', ['mechanics-2017']),
  ('mi_NAH_Mathematics-of-Mechanics_mi_2016.pdf', ['mechanics-2016']),
  ('mi_AH_Applied-Mathematics_Mechanics_2015 (1).pdf', ['mechanics-2015'], TABLE),
  ('mi_AH_Mathematics_mi_2015.pdf', ['maths-2015'], TABLE),
  ('mi_AH_Mathematics_all_2014.pdf', ['maths-2014'], TABLE),
  ('mi_AH_Mathematics_all_20131.pdf', ['maths-2013'], TABLE),
  ('mi_AH_Mathematics_all_2012.pdf', ['maths-2012'], FREE),
  ('mi_AH_Mathematics_all_2011.pdf', ['maths-2011'], FREE),
  ('mi_AH_Mathematics_all_2010.pdf', ['maths-2010'], FREE),
  ('2009-mi-MathsAH.pdf', ['maths-2009'], FREE),
  ('2008-mi-Maths-AH.pdf', ['maths-2008'], FREE),
  ('07miMathsAH.pdf', ['maths-2007'], FREE),
  ('06miMathsAH.pdf', ['maths-2006'], FREE),
  ('mi_AH_Mathematics-2005.pdf', ['maths-2005'], FREE),
  ('04miMathsAH.pdf', ['maths-2004'], FREE),
  ('AH-MI-2003.pdf', ['maths-2003'], FREE),
  ('AHSQPMathematicsofMechanics.pdf', ['mechanics-specimen'], TABLE),
  ('MathematicsofMechanicsEQPAH-1 (2).pdf', ['mechanics-exemplar-2015'], TABLE),
  ('MathsMechanicsSQPAH-specimen (2).pdf', ['mechanics-specimen-2015'], TABLE),
  ('2014-solutions (1).pdf', ['mechanics-2014'], TABLE),
  ('2013-solutions.pdf', ['mechanics-2013'], TABLE),
  ('2012-solutions.pdf', ['mechanics-2012'], FREE),
  ('2011-solutions (1).pdf', ['mechanics-2011'], dict(free=True, only=['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10'])),   # the file has Section A only
  ('2010-solutions (1).pdf', ['mechanics-2010'], FREE),
  ('2009-solutions (1).pdf', ['mechanics-2009'], FREE),
  ('2005-solutions.pdf', ['mechanics-2005'], FREE),
  ('2003_solutions (1).pdf', ['mechanics-2003'], FREE),
] + [(f'{y}_ms.pdf', [f'physics-{y}']) for y in (2026, 2025, 2024, 2023, 2022, 2019, 2018, 2017, 2016, 2012, 2011, 2010)] + [
  ('2020_ms.pdf', ['physics-2021']), ('ah-sqp-physics.pdf', ['physics-specimen']),
  ('2013_ms.pdf', ['physics-2013-old']), ('2013_ms (2).pdf', ['physics-2013']),
  ('2014_ms.pdf', ['physics-2014-old']), ('2014_ms (2).pdf', ['physics-2014']),
  ('2015_ms.pdf', ['physics-2015-old']), ('2015_ms (2).pdf', ['physics-2015']),
]
SPEC += [(f'{y}_ms.pdf', [f'physics-{y}'], PHYSICS) for y in (2009, 2008, 2007, 2006, 2005, 2004, 2003)]
SCAN_PAGES = dict(free=True, ocr=True, page_per_question=True, start_re=r'Sample\s+\w+\s+and\s+mark')       # every question has a page of its own
SPEC += [
  ('2001-AH-Mark-scheme.pdf', ['maths-2001'], SCAN),
  ('AH-MI-2002.pdf', ['maths-2002'], SCAN),
  ('2004-solutions.pdf', ['mechanics-2004'], dict(SCAN, only=[f'C{n}' for n in range(1, 10)])),       # the file holds Section C only
  ('2006-solutions.pdf', ['mechanics-2006'], SCAN),
  ('2001_ms.pdf', ['physics-2001'], SCAN_PAGES),
  ('2002_ms.pdf', ['physics-2002'], SCAN_PAGES),
]
