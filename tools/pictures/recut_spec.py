"""Which questions recut.py cuts again, and where. Read recut.py first.

RECUT:       {(kind, paper): {'side': (left, right), 'look': (black, white), 'cuts': {question: [place, ...]}}}
TRIM:        {(kind, paper): {question: rows to keep}}, for a picture that ran on into the next question's marking
MOVED_EDGES: {(kind, paper): {(question, next question): row of the strip where the next question starts}}, for a formula whose
             top was left at the foot of the question before it
EDGES:       {(kind, paper): {question: (edge, rows, place)}}, for a line of print sliced by the first ('top') or last ('bottom') row of
             a picture: that many rows are taken off that edge and the place from the page is put there instead. A fourth number is a
             column of the picture: the place is left white before it, where the page's footer stands beside the total
kind is q (question picture) or m (marking picture). Rows and columns are pixels of a page drawn 1000 px wide.
"""

RECUT = {
    # the marks for each part, in the right margin, were outside the picture
    ('q', 'mechanics-2018'): {'side': (80, 960), 'cuts': {
        '1': [(3, 270, 553)],
        '2': [(3, 553, 808)],
        '3': [(3, 808, 1074)],
        '4': [(3, 1074, 1244)],
        '5': [(4, 117, 731)],
        '6': [(4, 731, 1311)],
        '7': [(5, 117, 449)],
        '8': [(5, 449, 729)],
        '9': [(5, 729, 1192)],
        '10': [(6, 117, 851)],
        '11': [(6, 851, 1311)],
        '12': [(7, 117, 937)],
        '13': [(7, 937, 1109)],
        '14': [(7, 1109, 1295)],
        '15': [(8, 117, 682)],
        '16': [(8, 682, 1118)],
        '17': [(8, 1118, 1311)],
    }},
    # the marks for each part, in the right margin, were outside the picture
    ('q', 'mechanics-2019'): {'side': (80, 960), 'cuts': {
        '1': [(3, 282, 466)],
        '2': [(3, 466, 654)],
        '3': [(3, 654, 812)],
        '4': [(3, 812, 986)],
        '5': [(3, 986, 1257)],
        '6': [(4, 117, 675)],
        '7': [(4, 675, 896)],
        '8': [(4, 896, 1311)],
        '9': [(5, 117, 792)],
        '10': [(5, 792, 997)],
        '11': [(5, 997, 1285)],
        '12': [(6, 117, 1311)],
        '13': [(7, 117, 417)],
        '14': [(7, 417, 1149)],
        '15': [(8, 117, 484)],
        '16': [(8, 484, 1137)],
        '17': [(8, 1137, 1290)],
    }},
    # the marks for each part, in the right margin, were outside the picture
    ('q', 'mechanics-2023'): {'side': (80, 960), 'cuts': {
        '1': [(3, 282, 744)],
        '2': [(3, 744, 864)],
        '3': [(3, 864, 1228)],
        '4': [(4, 117, 347)],
        '5': [(4, 347, 480)],
        '6': [(4, 480, 789)],
        '7': [(4, 789, 1311)],
        '8': [(5, 117, 481)],
        '9': [(5, 481, 692)],
        '10': [(5, 692, 1004)],
        '11': [(5, 1004, 1268)],
        '12': [(6, 117, 320)],
        '13': [(6, 320, 528)],
        '14': [(6, 528, 777)],
        '15': [(6, 777, 1311)],
        '16': [(7, 117, 767)],
        '17': [(7, 767, 1009)],
        '18': [(8, 117, 547)],
        '19': [(8, 547, 930)],
    }},
    # the marks for each part, in the right margin, were outside the picture
    ('q', 'mechanics-2024'): {'side': (80, 960), 'cuts': {
        '1': [(3, 283, 695)],
        '2': [(3, 695, 948)],
        '3': [(3, 948, 1210)],
        '4': [(4, 117, 243)],
        '5': [(4, 243, 465)],
        '6': [(4, 465, 630)],
        '7': [(4, 630, 1311)],
        '8': [(5, 117, 621)],
        '9': [(5, 621, 817)],
        '10': [(5, 817, 1247)],
        '11': [(6, 117, 377)],
        '12': [(6, 377, 704)],
        '13': [(6, 704, 924)],
        '14': [(6, 924, 1311)],
        '15': [(7, 117, 544)],
        '16': [(7, 544, 698)],
        '17': [(7, 698, 1063)],
        '18': [(8, 117, 665)],
        '19': [(8, 665, 1311)],
        '20': [(9, 117, 560)],
    }},
    # the marks for each part, in the right margin, were outside the picture
    ('q', 'mechanics-2026'): {'side': (80, 960), 'cuts': {
        '1': [(3, 285, 658)],
        '2': [(3, 658, 793)],
        '3': [(3, 793, 1001)],
        '4': [(3, 1001, 1311)],
        '5': [(4, 117, 412)],
        '6': [(4, 412, 545)],
        '7': [(4, 545, 1076)],
        '8': [(4, 1076, 1311)],
        '9': [(5, 117, 564)],
        '10': [(5, 564, 1166)],
        '11': [(6, 117, 413)],
        '12': [(6, 413, 538)],
        '13': [(6, 538, 1311)],
        '14': [(7, 117, 344)],
        '15': [(7, 344, 482)],
        '16': [(7, 482, 790)],
        '17': [(7, 790, 1024)],
        '18': [(8, 117, 842)],
        '19': [(8, 842, 1311)],
        '20': [(9, 117, 1056)],
    }},
    # the marks for each part, in the right margin, were outside the picture
    ('q', 'mechanics-2014'): {'side': (95, 965), 'cuts': {
        'A1': [(2, 320, 490)],
        'A2': [(2, 490, 705)],
        'A3': [(2, 705, 905)],
        'A4': [(3, 116, 560)],
        'A5': [(3, 560, 815)],
        'A6': [(3, 815, 985)],
        'A7': [(3, 985, 1230)],
        'A8': [(4, 116, 780)],
        'A9': [(5, 116, 795)],
        'A10': [(6, 116, 590)],
        'B1': [(7, 205, 335)],
        'B3': [(7, 675, 752)],
        'B6': [(8, 116, 620)],
    }},
    # the marks for each part, in the right margin, were outside the picture
    ('q', 'mechanics-2015'): {'side': (75, 960), 'cuts': {
        'A1': [(2, 312, 745)],
        'A2': [(2, 745, 960)],
        'A3': [(2, 960, 1335)],
        'A4': [(3, 113, 675)],
        'A5': [(3, 675, 985)],
        'A6': [(4, 113, 495)],
        'A7': [(4, 495, 680)],
        'A8': [(4, 680, 1010)],
        'A9': [(5, 113, 680)],
        'A10': [(6, 113, 745)],
        'B1': [(7, 190, 262)],
        'B3': [(7, 425, 595)],
        'B5': [(7, 765, 885)],
        'B6': [(7, 900, 1070)],
    }},
    # the marks for each part, in the right margin, were outside the picture
    ('q', 'mechanics-2021'): {'side': (95, 945), 'cuts': {
        '1': [(3, 295, 530)],
        '2': [(3, 530, 700)],
        '3': [(3, 700, 1000)],
        '4': [(4, 146, 670)],
        '5': [(4, 670, 795)],
        '6': [(4, 795, 1050)],
        '7': [(5, 146, 545)],
        '8': [(5, 545, 880)],
        '9': [(5, 880, 1220)],
        '10': [(6, 139, 350)],
        '11': [(6, 350, 860)],
        '12': [(6, 860, 1060)],
        '13': [(7, 146, 590)],
        '14': [(8, 146, 800)],
        '15': [(9, 290, 560)],
        '16': [(9, 560, 960)],
        '17': [(10, 195, 665)],
        '18': [(10, 665, 1195)],
    }},
    # scan, one question to a page: whole tables, because the first rows of 6 and 7, the diagrams of 1 and the edges of others were lost
    ('m', 'physics-2001'): {'side': (55, 1000), 'cuts': {
        '1': [(3, 125, 1205)],
        '2': [(4, 125, 1245)],
        '3': [(5, 125, 1115)],
        '4': [(6, 125, 1000)],
        '5': [(7, 125, 1197)],
        '6': [(8, 125, 1217)],
        '7': [(9, 125, 1222)],
        '8': [(10, 125, 980)],
        '9': [(11, 125, 1000)],
        '10': [(12, 125, 932)],
        '11': [(13, 125, 985)],
    }},
    # scan, one question to a page: whole tables, because the ends of 6 and 8 and the outer columns were lost
    ('m', 'physics-2002'): {'side': (75, 1000), 'cuts': {
        '2': [(6, 80, 945)],
        '3': [(7, 80, 1085)],
        '4': [(8, 80, 1202)],
        '5': [(9, 80, 588)],
        '6': [(10, 80, 1022)],
        '7': [(11, 80, 1348)],
        '8': [(12, 80, 1348)],
        '9': [(13, 80, 702)],
        '10': [(14, 80, 980)],
        '11': [(15, 80, 1078)],
    }},
    # the diagram in part (c) was cut in half
    ('m', 'physics-2003'): {'side': (80, 920), 'cuts': {
        '1': [(3, 85, 1330), (4, 85, 1330)],
    }},
    # the diagram in part (c)(iii) was cut in half
    ('m', 'physics-2004'): {'side': (15, 1000), 'cuts': {
        '7': [(11, 85, 1357), (12, 205, 955)],
    }},
    # the page is wider than the others and its first column was sliced
    ('m', 'physics-2013-old'): {'side': (40, 955), 'cuts': {
        '5': [(20, 70, 1040), (21, 95, 1260), (22, 70, 860)],
    }},
    # the page is wider than the others and its first or last column was sliced
    ('m', 'physics-2013'): {'side': (28, 965), 'cuts': {
        '10': [(34, 95, 1135), (35, 110, 1065), (36, 95, 1212), (37, 95, 597)],
        '11': [(38, 95, 1257), (39, 95, 1033)],
        '15': [(46, 118, 832), (47, 118, 828), (48, 95, 965)],
        '16': [(49, 115, 880)],
    }},
    # the page is wider than the others and its last column was sliced
    ('m', 'physics-2014-old'): {'side': (28, 965), 'cuts': {
        '7': [(15, 70, 1207), (16, 95, 1272)],
    }},
    # the graphs in the last column were sliced
    ('m', 'physics-2016'): {'side': (75, 945), 'cuts': {
        '16': [(17, 85, 1070), (18, 85, 467)],
    }},
    # the lower half of the circle was lost
    ('m', 'maths-2011'): {'side': (100, 910), 'cuts': {
        '10': [(7, 1082, 1343)],
    }},
    # the last line was cut through
    ('m', 'maths-2002'): {'side': (95, 870), 'cuts': {
        'A6': [(3, 768, 1152)],
    }},
    # Section C from the SQA's typeset file instead of a scan of it that cut off the end of C7
    ('m', 'mechanics-2004'): {'side': (85, 920), 'cuts': {
        'C1': [(21, 222, 528)],
        'C2': [(21, 528, 900)],
        'C3': [(21, 900, 1270)],
        'C4': [(22, 105, 778)],
        'C5': [(22, 778, 1160)],
        'C6': [(23, 110, 497)],
        'C7': [(23, 497, 1270)],
        'C8': [(24, 105, 860)],
        'C9': [(25, 105, 1130)],
    }},
    # the marking of 11(b), which the SQA numbered 12(b), was with question 12
    ('m', 'mechanics-specimen-2015'): {'side': (45, 925), 'cuts': {
        '11': [(17, 95, 170), (17, 1137, 1310), (18, 172, 421)],
        '12': [(18, 95, 170), (18, 424, 1072)],
    }},
    # handwritten: the solutions in 2007-Solutions-F, because the ones shown before for these three questions had wrong answers
    ('m', 'mechanics-2007'): {'side': (15, 700), 'look': (140, 235), 'cuts': {
        'A4': [(3, 435, 990)],
        'A10': [(9, 15, 990), (10, 0, 810)],
        'A11': [(11, 0, 905), (12, 0, 915)],
    }},
}

TRIM = {
    ('m', 'physics-2012'): {'9': 1278},
    ('m', 'physics-2015-old'): {'9': 777},
    ('m', 'mechanics-2010'): {'B4': 318},
    ('m', 'mechanics-2013'): {'B3': 1052},
    ('q', 'mechanics-2009'): {'A11': 752},   # half of the line "END OF SECTION A"
    ('q', 'mechanics-2011'): {'B1': 175},    # the top of the matrix in B2, which is not listed
}

MOVED_EDGES = {
    ('q', 'maths-2007'): {('8', '9'): 1081, ('13', '14'): 2053},
    ('q', 'maths-2008'): {('12', '13'): 1872},
    ('q', 'maths-2009'): {('13', '14'): 1830},
    ('q', 'maths-2011'): {('5', '6'): 930},
    ('q', 'maths-2017'): {('5', '6'): 793, ('2', '3'): 243},
    ('q', 'maths-2019'): {('6', '7'): 2043},
    ('q', 'maths-2022-p2'): {('3', '4'): 248},
    ('q', 'maths-2023-p1'): {('6', '7'): 729},
    ('q', 'maths-2023-p2'): {('9', '10'): 1462, ('11', '12'): 2490},
    ('q', 'maths-2025-p2'): {('9', '10'): 1266},
    ('q', 'maths-2026-p1'): {('2', '3'): 386},
    ('q', 'mechanics-specimen-2015'): {('9', '10'): 1761, ('10', '11'): 1833},
    ('q', 'maths-2002'): {('A7', 'A8'): 842},
    ('q', 'maths-2003'): {('A8', 'A9'): 1351},
    ('q', 'mechanics-2006'): {('B5', 'B6'): 4127},
    ('q', 'mechanics-exemplar-2015'): {('3', '4'): 635},
    ('q', 'maths-2004'): {('11', '12'): 1327},
    ('q', 'mechanics-specimen'): {('7', '8'): 2460, ('12', '13'): 4463},
    ('q', 'physics-2010'): {('4', '5'): 2545},
}

# mostly the question's total, such as (13), which stands alone on the last line. Measured on the copies at jabchem.org.uk.
EDGES = {
    ('q', 'physics-2002'): {'4': ('bottom', 22, (6, 1303.1, 1328.9, 56.3, 978.3))},
    ('q', 'physics-2003'): {'4': ('bottom', 22, (8, 1300.5, 1326.7, 46.9, 983.9)), '5': ('bottom', 24, (9, 1286.6, 1314.7, 46.9, 983.9))},
    ('q', 'physics-2004'): {'12': ('bottom', 22, (17, 1308.1, 1334.2, 51, 984))},
    ('q', 'physics-2005'): {'1': ('top', 28, (3, 98.7, 130.0, 61.4, 981.4))},
    ('q', 'physics-2008'): {'7': ('bottom', 22, (12, 1325.8, 1349.8, 71.2, 932.2))},
    ('q', 'physics-2010'): {'4': ('bottom', 22, (9, 1338.1, 1363.9, 40.3, 962.3), 875), '5': ('top', 26, (10, 110.6, 140.2, 40.3, 962.3))},
    ('q', 'physics-2011'): {'5': ('bottom', 22, (9, 1335.5, 1359.6, 71.3, 929.3))},
    ('q', 'physics-2013'): {'4': ('bottom', 22, (7, 1336.1, 1361.6, 60.7, 970.7)), '13': ('bottom', 24, (20, 1334.3, 1361.6, 60.7, 970.7))},
    ('q', 'physics-2014-old'): {'10': ('bottom', 22, (16, 1337.1, 1361.9, 72.4, 959.4))},
    ('q', 'physics-2015'): {'12': ('bottom', 22, (21, 1297.0, 1327.0, 73.1, 970.1), 875)},
}
