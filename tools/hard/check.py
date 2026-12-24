#!/usr/bin/env python3
"""Works out the answers of the Grade A Challenge questions again, separately from the marking instructions.

    pip install sympy
    python3 tools/hard/check.py [maths|physics|mechanics] [topic id]

The checks are written in the same way as those of tools/style/check.py, which this runs on the text files in this folder.
"""
import importlib.util, pathlib, sys

here = pathlib.Path(__file__).parent
spec = importlib.util.spec_from_file_location('style_check', here.parent / 'style' / 'check.py')
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)
check.here = here

if __name__ == '__main__':
    sys.exit(check.main())
