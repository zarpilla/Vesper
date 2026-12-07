"""La Mula: la nau de càrrega (variant de la proposta 3 de la tasca 945). La cabina al davant, una biga de gelosia amb
sis contenidors enganxats (dues files de tres) i quatre motors a popa. Lenta i forta."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import comu, cano, greebles, llums, loft, mida, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, finish, lathe, make, marker, paleta, sphere, tube  # noqa: E402
begin('Mula')
P = paleta()
R = rng(33)

hull = loft('cabina', [(3.0, 2.2, 1.8, 0.2), (4.6, 2.4, 2.0, 0.25), (5.8, 2.0, 1.6, 0.15), (6.4, 1.3, 1.0, 0.0)], P['casc'], 0.4)
box('vidre', (0, 5.95, 0.55), (1.5, 0.32, 0.45), P['vidre'], 0.02, rot=(0.6, 0, 0))
for s in (-1, 1):
    box(f'vidre_lat{s}', (s * 1.21, 4.8, 0.55), (0.05, 1.2, 0.4), P['vidre'], 0.01)
box('franja', (0, 3.6, 0.2), (2.28, 0.3, 1.88), P['coral'], 0.02)
c = 0.55
y0, y1, n = 3.0, -6.6, 8
pts = [(sx * c, sz * c) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
for i, (x, z) in enumerate(pts):
    rod(f'llarguer{i}', (x, y0, z), (x, y1, z), 0.13, P['acer'])
step = (y1 - y0) / n
for k in range(n + 1):
    y = y0 + step * k
    for i in range(4):
        a, b = pts[i], pts[(i + 1) % 4]
        rod(f'trav{k}{i}', (a[0], y, a[1]), (b[0], y, b[1]), 0.08, P['fosc'])
        if k < n:
            rod(f'diag{k}{i}', (a[0], y, a[1]), (b[0], y + step, b[1]), 0.05, P['fosc'])
# Sis contenidors, dues files de tres, amb les nervadures.
for s in (-1, 1):
    for j, y in enumerate((1.5, -1.5, -4.5)):
        box(f'cont{s}{j}', (s * 1.55, y, 0), (1.9, 2.7, 1.9), P['contenidor'], 0.04)
        for k in (-0.9, 0, 0.9):
            box(f'cont_nervi{s}{j}{k}', (s * 1.55, y + k, 0), (1.96, 0.08, 1.96), P['fosc'], 0)
        rod(f'grapa{s}{j}', (s * 0.55, y, 0), (s * 0.62, y, 0), 0.3, P['fosc'])
box('bloc', (0, -7.2, 0), (2.2, 1.4, 1.8), P['casc'], 0.06)
for k, (x, z) in enumerate(((-0.6, 0.5), (0.6, 0.5), (-0.6, -0.5), (0.6, -0.5))):
    motor(f'motor{k}', (x, -7.9, z), 0.38, 0.15, P, anell=False, side=f'{k}')
for s in (-1, 1):
    rcs(f'rcs{s}', (s * 1.2, -7.0, 0.7), P, (s, 0, 0))
    rcs(f'rcsf{s}', (s * 1.15, 4.6, 0.9), P, (s, 0, 0))
lathe('antena', [(0, 1.2), (0.04, 1.2), (0, 0)], P['acer'], (0.5, 4.2, 1.2), 6, up=True)
llums(P, (-1.2, 5.2, 0.4), (1.2, 5.2, 0.4))

mida(20.2)
finish('mula', ao_distance=1.0, cam_dir=(-1.0, 0.8, 0.6), lens=40)
