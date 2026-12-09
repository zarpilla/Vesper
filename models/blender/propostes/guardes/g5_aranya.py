"""Guarda 5 — Aranya: un cos baix i rodó del qual surten sis potes articulades que es plegen endavant, com si
t'hagués d'agafar. És la guarda que t'atrapa, no la que et dispara: els canons són curts i les potes, llargues."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kessel import kessel, punxa  # noqa: E402
from peces import acaba, cano, motor, rod  # noqa: E402
from comu import begin, box, carve, cutter, lathe, sphere  # noqa: E402

begin('G5_Aranya')
P = kessel()

# L'abdomen (darrere) i el cap (davant), aixafats.
ab = lathe('abdomen', [(0, -3.6), (0.9, -3.3), (1.5, -2.4), (1.55, -1.3), (1.1, -0.5), (0, -0.4)], P['draga'], segs=8, scale=(1.1, 1, 0.7))
carve(ab, [cutter((0, y, 0), (3.6, 0.07, 2.4), mat=P['fosc']) for y in (-2.8, -1.9)])
lathe('cap', [(0, -0.6), (1.0, -0.4), (1.25, 0.6), (0.9, 1.6), (0, 1.9)], P['draga2'], segs=8, scale=(1, 1, 0.65))
# Vuit ulls petits, a dues fileres.
for k, (x, z, r) in enumerate(((-0.3, 0.32, 0.26), (0.3, 0.32, 0.26), (-0.68, 0.2, 0.18), (0.68, 0.2, 0.18),
                                (-0.45, 0.62, 0.13), (0.45, 0.62, 0.13), (-0.85, 0.45, 0.11), (0.85, 0.45, 0.11))):
    sphere(f'ull{k}', (x, 1.55 - abs(x) * 0.45, z), r, P['ull'], 1)
# Sis potes: s'enlairen del cos, fan colze i baixen endavant, amb una urpa a la punta.
for s in (-1, 1):
    for k, ya in enumerate((0.6, -0.3, -1.2)):
        root = (s * 1.0, ya, 0.1)
        knee = (s * (2.6 - k * 0.15), ya + 0.6 - k * 0.2, 1.0)
        foot = (s * (1.6 + k * 0.35), ya + 2.8 - k * 0.6, -0.4)
        rod(f'cuixa{s}{k}', root, knee, 0.26, P['fosc'])
        sphere(f'colze{s}{k}', knee, 0.2, P['acer'])
        rod(f'canya{s}{k}', knee, foot, 0.2, P['draga2'])
        d = [f - n for f, n in zip(foot, knee)]
        ang = math.atan2(d[1], d[2])
        punxa(f'urpa{s}{k}', foot, 0.12, 0.5, P['acer'], rot=(-math.pi / 2 - (ang - math.pi / 2) * 0.3, 0, 0))
# Dos canons curts sota el cap, i el motor que surt de l'abdomen.
cano('canoE', (-0.4, 0.8, -0.55), P, 0.9)
cano('canoD', (0.4, 0.8, -0.55), P, 0.9)
box('dors', (0, -2.0, 0.95), (0.9, 2.0, 0.25), P['fosc'], 0.03)
motor('motor', (0, -3.3, 0), 0.55, 0.6, P)
acaba('g5_aranya')
