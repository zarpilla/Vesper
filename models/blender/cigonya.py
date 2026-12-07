"""La Cigonya: la nau mèdica (proposta 2 de la tasca 945). Un cos cilíndric pressuritzat, amb la creu de menta, dues
lliteres a sota i els radiadors en M (lleugera i neta). Cura l'escut de qui vola a prop; té remolc. Sense canons."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import comu, cano, greebles, llums, loft, mida, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, finish, lathe, make, marker, paleta, sphere, tube  # noqa: E402

begin('Cigonya')
P = paleta()
R = rng(2)

lathe('cos', [(0, 4.9), (0.55, 4.8), (1.0, 4.4), (1.25, 3.6), (1.3, 2.5), (1.3, -3.2), (1.15, -3.6), (0.9, -3.8), (0, -3.8)],
      P['casc'], segs=14)
for y in (2.4, 0.0, -2.4):
    lathe(f'reforc{y}', [(1.31, 0.12), (1.38, 0.08), (1.38, -0.08), (1.31, -0.12)], P['fosc'], (0, y, 0), 14)
lathe('franja', [(1.31, 0.3), (1.34, 0.25), (1.34, -0.25), (1.31, -0.3)], P['coral'], (0, -1.2, 0), 14)
for k, a in enumerate((-0.5, -0.17, 0.17, 0.5)):
    box(f'finestra{k}', (math.sin(a) * 1.05, 4.15, 0.55 + math.cos(a) * 0.35), (0.34, 0.5, 0.3), P['vidre'], 0.02,
        rot=(0.5, a * 0.6, 0))
# La creu de menta, a dalt i als costats.
box('creu_a', (0, 1.2, 1.33), (0.32, 1.2, 0.06), P['junta'], 0)
box('creu_b', (0, 1.2, 1.33), (1.1, 0.34, 0.06), P['junta'], 0)
for s in (-1, 1):
    box(f'creu_lat_a{s}', (s * 1.33, 1.2, 0), (0.06, 1.0, 0.3), P['junta'], 0)
    box(f'creu_lat_b{s}', (s * 1.33, 1.2, 0), (0.06, 0.3, 1.0), P['junta'], 0)
# Dues lliteres (càpsules) penjades a sota.
for s in (-1, 1):
    lathe(f'llitera{s}', [(0, 1.5), (0.3, 1.4), (0.42, 1.0), (0.42, -1.0), (0.3, -1.4), (0, -1.5)], P['crema'], (s * 0.75, 0.6, -1.45), 10)
    box(f'llitera_vidre{s}', (s * 0.75, 0.9, -1.1), (0.4, 1.2, 0.1), P['vidre'], 0.01)
    rod(f'llitera_suport{s}', (s * 0.5, 0.6, -0.95), (s * 0.7, 0.6, -1.15), 0.2, P['fosc'])
motor('principal', (0, -3.8, 0), 0.75, 0.6, P, anell=False)
for sx in (-1, 1):
    for sz in (-1, 1):
        rcs(f'rcs{sx}{sz}', (sx * 0.95, -3.2, sz * 0.95), P, (sx, 0, 0))
for s in (-1, 1):
    box(f'arrel{s}', (s * 1.4, -0.6, 0.2), (0.4, 1.6, 0.5), P['fosc'], 0.03)
    p_in, p_mid, p_out = (s * 1.5, 0, 0.25), (s * 3.6, 0, 1.25), (s * 6.4, 0, 0.0)
    for nom, a, b in (('rad_in', p_in, p_mid), ('rad_out', p_mid, p_out)):
        dx, dz = b[0] - a[0], b[2] - a[2]
        ln = math.hypot(dx, dz)
        ang = math.atan2(dz, dx)
        box(f'{nom}{s}', ((a[0] + b[0]) / 2, -0.6, (a[2] + b[2]) / 2), (ln, 2.2, 0.08), P['fosc'], 0.01, rot=(0, -ang, 0))
        for k in range(5):
            t = (k + 0.5) / 5
            box(f'{nom}{s}_tub{k}', (a[0] + dx * t, -0.6, a[2] + dz * t + 0.06 * math.cos(ang)), (0.06, 2.2, 0.06), P['acer'], 0,
                rot=(0, -ang, 0))
        box(f'{nom}{s}_vora', ((a[0] + b[0]) / 2, 0.55, (a[2] + b[2]) / 2), (ln, 0.12, 0.14), P['acer'], 0.01, rot=(0, -ang, 0))
    box(f'punta{s}', (s * 6.4, -0.6, 0.0), (0.3, 2.3, 0.22), P['coral'], 0.02)
lathe('ganxo', [(0, 0), (0.16, 0), (0.16, -0.5), (0.26, -0.6), (0.26, -0.8), (0, -0.8)], P['acer'], (0, -3.3, -1.2), 8)
greebles('llom', R, -0.5, 0.5, -3.0, -0.2, 1.25, 6, P)
lathe('antena', [(0, 1.2), (0.04, 1.2), (0, 0)], P['acer'], (0, -2.6, 1.3), 6, up=True)
llums(P, (-6.55, -0.6, 0.0), (6.55, -0.6, 0.0))

mida(14.5)
finish('cigonya', cam_dir=(-1.0, 0.9, 0.6), lens=40)
