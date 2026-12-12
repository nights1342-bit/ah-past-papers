# The marking instructions PDFs to cut, by file name in the folder given to build_marking.py --pdfs, each with the ids of the site's papers
# whose marking it holds, in the order they appear in the file: (file, [paper ids]) or (file, [paper ids], options).
# Options: TABLE (the older ruled tables) and FREE (plain solutions, no table) say which cutter reads the file; see cut_marking.analyse and
# cut_free.analyse. 'only' lists the labels to cut when the file lacks some of the paper's questions. start_re and end_re pick the pages of a
# larger file that hold the solutions (from the first page that matches start_re up to the page before the next one that matches end_re).
# The older scans have no text layer: SCAN reads them with OCR (pip install rapidocr-onnxruntime; the result is cached in the temp folder).
# Mechanics 2002, 2007 and 2008 have no marking instructions on file, only handwritten worked solutions, and 2011 and 2004 have marking
# instructions for one section only. Their missing questions are cut from worked solutions or, for 2004 Section D, from the SQA's solutions
# in a larger file: see MANUAL at the bottom and the second 2004 entry in SPEC.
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
  # Section D of the same paper (the Mathematics for Applied Mathematics questions) is in the SQA's marking instructions for the whole Applied Mathematics paper
  ('mi_AH_Mathematics-2004.pdf', ['mechanics-2004'], dict(free=True, start_re=r'Solutions\s+for\s+Section\s+D', end_re=r'Solutions\s+for\s+Section\s+E|Section\s+E\b', only=['D2', 'D4', 'D5'])),
  ('2006-solutions.pdf', ['mechanics-2006'], SCAN),
  ('2001_ms.pdf', ['physics-2001'], SCAN_PAGES),
  ('2002_ms.pdf', ['physics-2002'], SCAN_PAGES),
]


# Handwritten worked solutions, for questions that have no SQA marking instructions on file (cut_manual.py explains the regions):
# (file, paper id, look, { question: [(page, top, bottom), ...] }). Everything cut this way is a worked solution from another source, and the
# page says so. A top or bottom is a row of the page drawn 1000 px wide; None is the edge of the page.
PENCIL = dict(black=150, white=215, holes=True)    # grey pencil on squared paper: darken the writing, drop the grid and the rings of the punched holes
MANUAL = [
  # Mechanics 2002: question 8 and 9 each have their first page after their second in the file
  ('2002-solutions (1).pdf', 'mechanics-2002', PENCIL, {
    '1': [(1, None, 661)], '2': [(1, 661, 964)], '3': [(1, 964, None)],
    '4': [(2, None, None)],
    '5': [(3, None, 683)], '6': [(3, 683, None)],
    '7': [(4, None, None)],
    '8': [(6, None, None), (5, None, None)],
    '9': [(8, None, None), (7, None, None)],
    '10': [(9, None, None), (10, None, None)],
  }),
  ('2007-solutions.pdf', 'mechanics-2007', PENCIL, {
    'A1': [(1, None, 790)], 'A2': [(1, 790, None)],
    'A3': [(2, None, 612)], 'A4': [(2, 612, None)],
    'A5': [(3, None, None)], 'A6': [(4, None, None)],
    'A7': [(5, None, 888)],
    'A8': [(5, 888, None), (6, None, None), (7, None, 222)],
    'A9': [(7, 240, None), (8, None, None), (9, None, None)],
    'A10': [(10, None, None), (11, None, None)],
    'A11': [(12, None, None), (13, None, None)],
    'B1': [(14, None, 566)], 'B3': [(14, 566, None)],
    'B5': [(15, None, None)], 'B6': [(16, None, None)],
  }),
  # The file holds the question paper first (pages 1 to 7); the worked solutions start on page 8. B1 and B5 are not on the site's list.
  ('2008 Mechanics with worked solutions.pdf', 'mechanics-2008', None, {
    'A1': [(8, None, 335)], 'A2': [(8, 335, 790)], 'A3': [(8, 790, None)],
    'A4': [(9, None, 335)], 'A5': [(9, 335, 620)], 'A6': [(9, 620, None)],
    'A7': [(10, None, 887)],
    'A8': [(10, 887, None), (11, None, 270)],
    'A9': [(11, 270, 1112)],
    'A10': [(11, 1112, None), (12, None, 875)],
    'B2': [(12, 1190, None)],
    'B3': [(13, None, 370)], 'B4': [(13, 370, 620)],
    'B6': [(14, None, None)],
  }),
  # Section B of 2011 (the file's pages 15 to 17 are the end of Section A and then Section B; B2 and B4 are not on the site's list)
  ('2011 Mechanics with worked solutions.pdf', 'mechanics-2011', None, {
    'B1': [(16, 495, 875)],
    'B3': [(17, None, 270)],
    'B5': [(17, 500, 655)], 'B6': [(17, 655, None)],
  }),
]
