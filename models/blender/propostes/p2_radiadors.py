"""Proposta 2 — Gavina de radiadors: cos cilíndric pressuritzat, motor darrere i radiadors en M (l'ala de gavina)."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from peces import acaba, comu, cano, greebles, llums, loft, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, lathe, paleta, prism, make, sphere, bevel, tube  # noqa: E402

begin('P2_Radiadors')
P = paleta()
R = rng(2)

# Cos pressuritzat: un cilindre de mòduls amb anells de reforç, la cabina al morro.
lathe('cos', [(0, 4.9), (0.55, 4.8), (1.0, 4.4), (1.25, 3.6), (1.3, 2.5), (1.3, -3.2), (1.15, -3.6), (0.9, -3.8), (0, -3.8)],
      P['casc'], segs=14)
for y in (2.4, 0.0, -2.4):
    lathe(f'reforc{y}', [(1.31, 0.12), (1.38, 0.08), (1.38, -0.08), (1.31, -0.12)], P['fosc'], (0, y, 0), 14)
lathe('franja', [(1.31, 0.3), (1.34, 0.25), (1.34, -0.25), (1.31, -0.3)], P['coral'], (0, -1.2, 0), 14)
for k, a in enumerate((-0.5, -0.17, 0.17, 0.5)):
    box(f'finestra{k}', (math.sin(a) * 1.05, 4.15, 0.55 + math.cos(a) * 0.35), (0.34, 0.5, 0.3), P['vidre'], 0.02,
        rot=(0.5, a * 0.6, 0))
# Motor principal (una tovera grossa) i quatre RCS.
motor('principal', (0, -3.8, 0), 0.75, 0.6, P, anell=False)
for sx in (-1, 1):
    for sz in (-1, 1):
        rcs(f'rcs{sx}{sz}', (sx * 0.95, -3.2, sz * 0.95), P, (sx, 0, 0))
        rcs(f'rcsf{sx}{sz}', (sx * 0.95, 3.0, sz * 0.95), P, (sx, 0, 0))

# Radiadors en M: dos panells per banda, prims, que pugen i baixen (la gavina vista de cara).
for s in (-1, 1):
    box(f'arrel{s}', (s * 1.4, -0.6, 0.2), (0.4, 1.6, 0.5), P['fosc'], 0.03)
    p_in, p_mid, p_out = (s * 1.5, 0, 0.25), (s * 3.6, 0, 1.25), (s * 6.4, 0, 0.0)
    for nom, a, b in (('rad_in', p_in, p_mid), ('rad_out', p_mid, p_out)):
        dx, dz = b[0] - a[0], b[2] - a[2]
        ln = math.hypot(dx, dz)
        ang = math.atan2(dz, dx)
        o = box(f'{nom}{s}', ((a[0] + b[0]) / 2, -0.6, (a[2] + b[2]) / 2), (ln, 2.2, 0.08), P['fosc'], 0.01, rot=(0, -ang, 0))
        for k in range(5):
            t = (k + 0.5) / 5
            box(f'{nom}{s}_tub{k}', (a[0] + dx * t, -0.6, a[2] + dz * t + 0.06 * math.cos(ang)),
                (0.06, 2.2, 0.06), P['acer'], 0, rot=(0, -ang, 0))
        box(f'{nom}{s}_vora', ((a[0] + b[0]) / 2, 0.55, (a[2] + b[2]) / 2), (ln, 0.12, 0.14), P['acer'], 0.01, rot=(0, -ang, 0))
    box(f'punta{s}', (s * 6.4, -0.6, 0.0), (0.3, 2.3, 0.22), P['coral'], 0.02)
cano('canoE', (-0.7, 2.0, -1.2), P, 1.8)
cano('canoD', (0.7, 2.0, -1.2), P, 1.8)
box('ganxo', (0, -3.4, -1.3), (0.5, 0.8, 0.4), P['fosc'], 0.03)
greebles('llom', R, -0.5, 0.5, -3.0, 1.8, 1.25, 8, P)
lathe('antena', [(0, 1.2), (0.04, 1.2), (0.04, 0), (0.1, 0), (0, 0)], P['acer'], (0, -2.6, 1.3), 6, up=True)
llums(P, (-6.55, -0.6, 0.0), (6.55, -0.6, 0.0))

acaba('p2_radiadors')
