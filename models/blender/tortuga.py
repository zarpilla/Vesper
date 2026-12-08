"""La Tortuga: la nau gran de la Confraria (proposta 3 de la tasca 945). Un mòdul de comandament al davant, una biga de gelosia
llarga amb sis dipòsits d'aigua esfèrics penjats i el bloc de motors al final. No cap a les plataformes: s'amarra a fora.
Porta la mànega (la marca `manega`)."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import comu, cano, greebles, llums, loft, mida, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, finish, lathe, make, marker, paleta, sphere, tube  # noqa: E402
begin('Tortuga')
P = paleta()
R = rng(3)

lathe('cabina', [(0, 6.6), (0.8, 6.5), (1.4, 6.1), (1.6, 5.4), (1.6, 3.8), (1.3, 3.4), (0, 3.4)], P['casc'], segs=12)
lathe('cabina_vidre', [(1.25, 6.25), (1.48, 5.9), (1.5, 5.5), (1.25, 6.25)], P['vidre'], segs=12)
lathe('franja', [(1.61, 0.2), (1.64, 0.14), (1.64, -0.14), (1.61, -0.2)], P['coral'], (0, 4.2, 0), 12)
c = 0.8
y0, y1, n = 3.4, -6.0, 10
pts = [(sx * c, sz * c) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
for i, (x, z) in enumerate(pts):
    rod(f'llarguer{i}', (x, y0, z), (x, y1, z), 0.16, P['acer'])
step = (y1 - y0) / n
for k in range(n + 1):
    y = y0 + step * k
    for i in range(4):
        a, b = pts[i], pts[(i + 1) % 4]
        rod(f'trav{k}{i}', (a[0], y, a[1]), (b[0], y, b[1]), 0.1, P['fosc'])
        if k < n:
            rod(f'diag{k}{i}', (a[0], y, a[1]), (b[0], y + step, b[1]), 0.07, P['fosc'])
for s in (-1, 1):
    for j, y in enumerate((1.9, -0.9, -3.7)):
        sphere(f'diposit{s}{j}', (s * 2.0, y, 0), 1.15, P['casc'], 2)
        lathe(f'abrac{s}{j}', [(1.17, 0.1), (1.19, 0.0), (1.17, -0.1)], P['coral' if j == 0 else 'fosc'], (s * 2.0, y, 0), 14, rot=(0, 0, math.pi / 2))
        rod(f'suport{s}{j}', (s * 0.8, y, 0), (s * 1.0, y, 0), 0.3, P['fosc'])
# La mànega de repostatge, enrotllada a sobre, amb la boca a punt.
lathe('manega_tambor', [(0, 0.5), (0.6, 0.5), (0.6, -0.5), (0, -0.5)], P['acer'], (0, -1.5, 1.6), 12, rot=(0, 0, math.pi / 2))
lathe('manega_rotllo', [(0.62, 0.42), (0.74, 0.42), (0.74, -0.42), (0.62, -0.42)], P['coral'], (0, -1.5, 1.6), 12, rot=(0, 0, math.pi / 2))
marker('manega', (0, -1.5, 2.4))
lathe('reactor', [(0, -6.1), (1.3, -6.1), (1.45, -6.5), (1.45, -8.0), (1.2, -8.2), (0, -8.2)], P['acer'], segs=12)
for s in (-1, 1):
    box(f'radiador{s}', (s * 2.4, -7.2, 0), (2.2, 1.6, 0.08), P['fosc'], 0.01)
for k, (x, z) in enumerate(((-0.7, 0.5), (0.7, 0.5), (-0.7, -0.5), (0.7, -0.5))):
    motor(f'motor{k}', (x, -8.2, z), 0.45, 0.15, P, anell=False, side=f'{k}')
for sx in (-1, 1):
    rcs(f'rcs{sx}', (sx * 1.6, -7.0, 0.9), P, (sx, 0, 0))
    rcs(f'rcsf{sx}', (sx * 1.3, 4.6, 0.8), P, (sx, 0, 0))
lathe('antena', [(0, 1.8), (0.05, 1.8), (0, 0)], P['acer'], (0.5, 4.8, 1.5), 6, up=True)
llums(P, (-1.6, 4.4, 0.4), (1.6, 4.4, 0.4))

mida(38.5)
finish('tortuga', ao_distance=2.0, cam_dir=(-1.0, 0.9, 0.6), lens=40)
