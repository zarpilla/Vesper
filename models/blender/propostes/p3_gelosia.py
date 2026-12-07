"""Proposta 3 — Gelosia: cabina al davant, una biga de gelosia amb dipòsits d'aigua i el motor al final."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from peces import acaba, comu, cano, greebles, llums, loft, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, lathe, paleta, prism, make, sphere, bevel, tube  # noqa: E402

begin('P3_Gelosia')
P = paleta()
R = rng(3)

# Cabina: un mòdul de proa, amb finestres a tot el voltant.
lathe('cabina', [(0, 5.6), (0.7, 5.5), (1.15, 5.1), (1.3, 4.4), (1.3, 3.2), (1.1, 2.9), (0, 2.9)], P['casc'], segs=10)
lathe('cabina_vidre', [(1.0, 5.25), (1.2, 4.95), (1.2, 4.6), (1.0, 5.25)], P['vidre'], segs=10)
lathe('franja', [(1.31, 0.18), (1.34, 0.12), (1.34, -0.12), (1.31, -0.18)], P['coral'], (0, 3.6, 0), 10)

# La biga: quatre llarguers i diagonals, de la cabina al motor.
c = 0.7
y0, y1, n = 2.9, -4.2, 7
pts = [(sx * c, sz * c) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
for i, (x, z) in enumerate(pts):
    rod(f'llarguer{i}', (x, y0, z), (x, y1, z), 0.14, P['acer'])
step = (y1 - y0) / n
for k in range(n + 1):
    y = y0 + step * k
    for i in range(4):
        a, b = pts[i], pts[(i + 1) % 4]
        rod(f'trav{k}{i}', (a[0], y, a[1]), (b[0], y, b[1]), 0.09, P['fosc'])
        if k < n:
            rod(f'diag{k}{i}', (a[0], y, a[1]), (b[0], y + step, b[1]), 0.06, P['fosc'])
# Dipòsits esfèrics d'aigua penjats als costats, amb abraçadores.
for s in (-1, 1):
    for y in (1.4, -1.4):
        sphere(f'diposit{s}{y}', (s * 1.75, y, 0), 0.95, P['casc'], 2)
        lathe(f'abrac{s}{y}', [(0.97, 0.08), (0.99, 0.0), (0.97, -0.08)], P['coral' if y > 0 else 'fosc'], (s * 1.75, y, 0), 14,
              rot=(0, 0, math.pi / 2))
        rod(f'suport{s}{y}', (s * 0.7, y, 0), (s * 0.95, y, 0), 0.25, P['fosc'])
# Bloc de motor: reactor i tovera.
lathe('reactor', [(0, -3.9), (1.0, -3.9), (1.1, -4.2), (1.1, -5.4), (0.9, -5.6), (0, -5.6)], P['acer'], segs=10)
box('radiador', (0, -4.8, 1.6), (0.1, 1.2, 1.4), P['fosc'], 0.01)
motor('principal', (0, -5.6, 0), 0.6, 0.2, P, anell=False)
for sx in (-1, 1):
    rcs(f'rcs{sx}', (sx * 1.2, -4.8, 0), P, (sx, 0, 0))
    rcs(f'rcsf{sx}', (sx * 1.0, 3.8, 0.6), P, (sx, 0, 0))
cano('canoE', (-0.6, 3.6, -1.1), P, 1.5)
cano('canoD', (0.6, 3.6, -1.1), P, 1.5)
lathe('antena', [(0, 1.4), (0.04, 1.4), (0.04, 0), (0.1, 0), (0, 0)], P['acer'], (0.4, 4.2, 1.2), 6, up=True)
llums(P, (-1.3, 3.6, 0.3), (1.3, 3.6, 0.3))

acaba('p3_gelosia')
