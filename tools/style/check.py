#!/usr/bin/env python3
"""Works out the answers of the Past Paper Style Questions again, separately from the mark schemes.

    pip install sympy
    python3 tools/style/check.py [maths|physics|mechanics] [topic id]

A line that starts with "C " in tools/style/<subject>.txt is a Python expression that must come out true. It is not shown on the site.
same(a, b) compares two expressions at several points, near(a, b) compares two rounded numbers.
"""
import pathlib, sys
import sympy as sp

here = pathlib.Path(__file__).parent
env = {k: getattr(sp, k) for k in dir(sp) if not k.startswith('_')}
for name in 'a b c d h k m n p q r s t u v w x y z A B C D X Y'.split():
    env[name] = sp.Symbol(name, real=True)
env['theta'] = sp.Symbol('theta', real=True)
env['i'] = sp.I


def same(a, b):
    a, b = sp.sympify(a), sp.sympify(b)
    if isinstance(a, sp.MatrixBase) or isinstance(b, sp.MatrixBase):
        return sp.simplify(sp.Matrix(a) - sp.Matrix(b)) == sp.zeros(*sp.Matrix(a).shape)
    free = sorted((a - b).free_symbols, key=str)
    for base in (0.3137, 0.7213, 0.4519):
        diff = (a - b).subs({f: sp.Float(base + 0.0931 * j, 30) for j, f in enumerate(free)})
        if abs(sp.N(diff, 25)) > 1e-9:
            return False
    return True


def near(a, b, tol=0.006):
    a, b = float(sp.N(a)), float(b)
    return abs(a - b) <= tol * max(abs(b), 1e-300)


def V(*c):
    return sp.Matrix(c)


env.update(same=same, near=near, V=V, deg=sp.pi / 180, sum=sum, abs=abs, range=range, all=all, int=int, pow=pow, round=round)
G, H, C0 = 6.67e-11, 6.63e-34, 3.00e8
env.update(G=G, hP=H, c0=C0, e0=8.85e-12, mu0=4 * 3.14159265e-7, qe=1.60e-19, me=9.11e-31, mp=1.673e-27, sb=5.67e-8, Msun=2.0e30, Rsun=6.955e8, ME=6.0e24, RE=6.4e6)


def main():
    subjects = [s for s in ('maths', 'physics', 'mechanics') if len(sys.argv) < 2 or s == sys.argv[1]]
    only = sys.argv[2] if len(sys.argv) > 2 else None
    bad = done = 0
    for s in subjects:
        topic, number = '', 0
        for i, line in enumerate((here / f'{s}.txt').read_text().split('\n'), 1):
            if line.startswith('== '):
                topic, number = line[3:].strip(), 0
            elif line.startswith('Q '):
                number += 1
            elif line.startswith('C ') and only in (None, topic):
                done += 1
                try:
                    ok = bool(eval(line[2:], dict(env)))
                    why = 'false'
                except Exception as err:
                    ok, why = False, f'{type(err).__name__}: {err}'
                if not ok:
                    bad += 1
                    print(f'{s}.txt:{i} {topic} question {number}: {why}\n    {line[2:]}')
    print(f'{done} checks, {bad} wrong')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
