# The marking instructions PDFs to cut, by file name in the folder given to build_marking.py --pdfs, each with the ids of the site's papers
# whose marking it holds, in the order they appear in the file: (file, [paper ids]).
# Not listed because their layouts are not read yet: Maths 2001-2015, the 2016 Maths exemplar and specimen, Mechanics 2002-2015 and
# Physics 2001-2009.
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
  ('AH-Exemplar-Jan-2016-Marking-Scheme.pdf', ['maths-exemplar-2016']),
  ('AH-Specimen-Jan-2016-Marking-Scheme.pdf', ['maths-specimen-2016']),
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
  ('mi_AH_Applied-Mathematics_Mechanics_2015 (1).pdf', ['mechanics-2015']),
] + [(f'{y}_ms.pdf', [f'physics-{y}']) for y in (2026, 2025, 2024, 2023, 2022, 2019, 2018, 2017, 2016, 2012, 2011, 2010)] + [
  ('2020_ms.pdf', ['physics-2021']), ('ah-sqp-physics.pdf', ['physics-specimen']),
  ('2013_ms.pdf', ['physics-2013-old']), ('2013_ms (2).pdf', ['physics-2013']),
  ('2014_ms.pdf', ['physics-2014-old']), ('2014_ms (2).pdf', ['physics-2014']),
  ('2015_ms.pdf', ['physics-2015-old']), ('2015_ms (2).pdf', ['physics-2015']),
]
