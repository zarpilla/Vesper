"""El Mussol: la nau de sigil (proposta 7 de la tasca 945). Una llanxa baixa i blindada, de plaques mates i fosques
que gairebé no es veuen, la cabina encastada i dos ulls de sensors. Dos canons."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import comu, cano, greebles, llums, loft, mida, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, finish, lathe, make, marker, paleta, sphere, tube  # noqa: E402
begin('Mussol')
P = paleta()
R = rng(7)
MAT, MAT2 = P['mat'], P['mat2']

hull = loft('buc', [(-4.4, 4.0, 1.5, 0.0), (-3.8, 4.4, 1.9, 0.05), (1.4, 4.4, 2.0, 0.1), (3.6, 3.6, 1.6, 0.0),
                    (4.8, 2.4, 0.8, -0.2)], MAT, 0.55)
cuts = [cutter((0, y, 1.1), (4.6, 0.07, 0.2), mat=P['fosc']) for y in (-2.6, -0.6, 1.3)]
cuts += [cutter((x, -1.6, 1.1), (0.07, 5.0, 0.2), mat=P['fosc']) for x in (-1.2, 1.2)]
cuts += [cutter((s * 2.2, -2.8 + k * 0.32, 0.2), (0.3, 0.12, 0.8), mat=P['fosc']) for s in (-1, 1) for k in range(6)]
comu.carve(hull, cuts)
for s in (-1, 1):
    for k, y in enumerate((-2.6, -0.4, 1.8)):
        box(f'placa{s}{k}', (s * 2.23, y, -0.25), (0.12, 1.9, 0.9), MAT2 if k != 1 else P['coral'], 0.03)
loft('cabina', [(1.2, 2.2, 0.7, 1.1), (3.0, 2.2, 0.7, 1.05), (3.6, 1.6, 0.4, 0.95)], P['fosc'], 0.25)
box('vidre', (0, 3.25, 1.18), (1.7, 0.35, 0.28), P['vidre'], 0.02, rot=(0.9, 0, 0))
# Els dos ulls: sensors rodons al davant.
for s in (-1, 1):
    lathe(f'ull_marc{s}', [(0, 0.12), (0.34, 0.12), (0.34, -0.1), (0, -0.1)], P['fosc'], (s * 1.0, 4.35, 0.1), 12)
    sphere(f'ull{s}', (s * 1.0, 4.42, 0.1), 0.24, P['junta'])
box('rebaix', (0, -4.42, 0.0), (3.4, 0.2, 1.2), P['fosc'], 0.02)
for x, z, r in ((-1.1, 0.0, 0.45), (1.1, 0.0, 0.45)):
    motor(f'motor{x}', (x, -4.3, z), r, 0.1, P, anell=False, side=f'_{x}')
for s in (-1, 1):
    box(f'gondola{s}', (s * 2.55, -1.0, -0.45), (0.55, 1.4, 0.55), MAT2, 0.04)
    rcs(f'rcs{s}', (s * 1.85, 3.6, 0.2), P, (s, 0, 0))
lathe('antena', [(0, 1.0), (0.03, 1.0), (0, 0)], P['acer'], (-1.4, -3.6, 1.05), 6, up=True)
cano('e', (-1.4, 3.8, -0.5), P, 1.2)
cano('d', (1.4, 3.8, -0.5), P, 1.2)
greebles('llom', R, -1.8, 1.8, -3.8, -1.4, 1.02, 10, P)

mida(10.0)
finish('mussol', ao_distance=0.8, cam_dir=(-1.0, 0.9, 0.7), lens=40)
