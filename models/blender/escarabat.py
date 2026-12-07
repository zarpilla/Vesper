"""L'Escarabat: el remolcador (proposta 1 de la tasca 945). Un buc curt i quadrat, el pont amb finestres grans, quatre
gòndoles als cantons per empènyer i estirar cap a on calgui, patins d'atracament i el torn i el ganxo a popa. Vegeu
comu.py i naus.py."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import comu, cano, greebles, llums, loft, mida, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, finish, lathe, make, marker, paleta, sphere, tube  # noqa: E402

begin('Escarabat')
P = paleta()
R = rng(1)

hull = loft('buc', [(-3.6, 3.4, 2.2, 0.0), (-2.8, 3.8, 2.6, 0.1), (1.6, 3.8, 2.7, 0.15), (3.2, 3.4, 2.4, 0.05),
                    (4.2, 2.6, 1.6, -0.15)], P['casc'], 0.5)
comu.carve(hull, [cutter((0, y, 1.45), (4.2, 0.06, 0.3), mat=P['fosc']) for y in (-1.6, 0.2)] +
           [cutter((s * 1.92, -1.0 + k * 0.35, 0.3), (0.2, 0.12, 0.9), mat=P['fosc']) for s in (-1, 1) for k in range(5)])
loft('pont', [(1.0, 3.0, 1.0, 1.75), (3.0, 3.0, 1.0, 1.75), (3.6, 2.4, 0.7, 1.6)], P['casc'], 0.3)
box('vidre_front', (0, 3.45, 1.72), (2.2, 0.25, 0.5), P['vidre'], 0.02, rot=(0.6, 0, 0))
for s in (-1, 1):
    box(f'vidre_lat{s}', (s * 1.51, 2.2, 1.78), (0.05, 1.4, 0.42), P['vidre'], 0.01)
box('franja', (0, 3.9, -0.05), (2.7, 0.3, 0.35), P['coral'], 0.02)
# Defenses de goma a la proa: empeny les coses amb el morro.
for x in (-0.9, 0, 0.9):
    box(f'defensa{x}', (x, 4.25, -0.2), (0.6, 0.3, 0.9), P['fosc'], 0.06)
for sx in (-1, 1):
    for sy, y in ((-1, -2.6), (1, 2.2)):
        box(f'brac{sx}{sy}', (sx * 2.15, y, -0.2), (0.9, 0.7, 0.45), P['fosc'], 0.03)
        motor(f'gondola{sx}{sy}', (sx * 2.75, y + 0.9, -0.2), 0.48, 1.6, P, bell=sy < 0, side=f'_{sx}{sy}')
        rcs(f'rcs{sx}{sy}', (sx * 1.95, y, 1.35), P, (sx, 0, 0))
    for y in (-2.2, 1.8):
        rod(f'pota{sx}{y}', (sx * 1.2, y, -1.0), (sx * 1.5, y, -1.55), 0.16, P['acer'])
    box(f'pati{sx}', (sx * 1.5, -0.2, -1.62), (0.35, 4.8, 0.14), P['fosc'], 0.02)
# El torn del cable fort i el ganxo, amb franges d'avís.
lathe('torn', [(0, 0.9), (0.6, 0.9), (0.6, 0.75), (0.45, 0.75), (0.45, -0.75), (0.6, -0.75), (0.6, -0.9), (0, -0.9)], P['acer'],
      (0, -2.6, 1.75), 12, rot=(0, 0, math.pi / 2))
lathe('cable', [(0.47, 0.7), (0.56, 0.7), (0.56, -0.7), (0.47, -0.7)], P['fosc'], (0, -2.6, 1.75), 12, rot=(0, 0, math.pi / 2))
box('ganxo_base', (0, -3.75, -0.5), (1.0, 0.4, 0.6), P['fosc'], 0.03)
for k in range(3):
    box(f'avis{k}', (-0.33 + k * 0.33, -3.96, -0.5), (0.16, 0.04, 0.6), P['groc'], 0)
lathe('ganxo', [(0, 0), (0.2, 0), (0.2, -0.7), (0.32, -0.8), (0.32, -1.0), (0, -1.0)], P['acer'], (0, -3.9, -0.5), 8)
marker('ganxo', (0, -4.9, -0.5))
cano('e', (-0.9, 3.7, -0.65), P, 1.0)
cano('d', (0.9, 3.7, -0.65), P, 1.0)
greebles('llom', R, -1.4, 1.4, -1.6, 0.6, 1.32, 8, P)
lathe('antena', [(0, 1.4), (0.04, 1.4), (0, 0)], P['acer'], (0.9, 1.6, 2.25), 6, up=True)
llums(P, (-2.0, 3.0, 0.9), (2.0, 3.0, 0.9))

mida(13.6)
finish('escarabat', cam_dir=(-1.0, 0.95, 0.6), lens=40)
