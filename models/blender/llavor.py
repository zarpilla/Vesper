"""La Llavor: la càpsula d'una plaça (proposta 5 de la tasca 945). Una càpsula amb la bombolla de vidre al davant, un cos
curt de plaques i dues gòndoles grosses a popa: petita i molt àgil, passa per on no hi cap res. Sense canons."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import comu, cano, greebles, llums, loft, mida, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, finish, lathe, make, marker, paleta, sphere, tube  # noqa: E402

import bmesh  # noqa: E402

begin('Llavor')
P = paleta()
R = rng(5)

lathe('capsula', [(0, 5.4), (0.6, 5.3), (1.05, 4.8), (1.3, 3.8), (1.35, 2.4), (1.3, 1.6), (0, 1.6)], P['casc'], segs=14,
      scale=(1, 1, 0.9))
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=1)
bmesh.ops.scale(bm, vec=(0.85, 1.4, 0.7), verts=bm.verts)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 4.1, 0.55))
make('bombolla', bm, [P['vidre']])
box('marc', (0, 4.1, 1.25), (0.1, 2.0, 0.08), P['fosc'], 0.01)
hull = loft('cos', [(-2.6, 2.6, 2.0, 0.0), (-2.2, 2.9, 2.2, 0.05), (1.2, 2.9, 2.2, 0.05), (2.0, 2.4, 2.0, 0.0)], P['casc'], 0.45)
comu.carve(hull, [cutter((0, y, 1.15), (3.2, 0.06, 0.2), mat=P['fosc']) for y in (-1.4, 0.0)] +
           [cutter((s * 1.47, -0.6, 0.0), (0.12, 1.6, 0.9), mat=P['fosc']) for s in (-1, 1)])
box('franja', (0, 1.5, 0.0), (2.5, 0.35, 2.15), P['coral'], 0.02)
for s in (-1, 1):
    box(f'brac{s}', (s * 1.9, -1.6, 0.1), (1.2, 1.2, 0.5), P['fosc'], 0.04)
    motor(f'motor{s}', (s * 2.75, 0.3, 0.1), 0.8, 2.9, P, side=f'_{s}')
    lathe(f'presa{s}', [(0.82, 0.0), (0.6, 0.1), (0.5, 0.1), (0.5, -0.1)], P['fosc'], (s * 2.75, 0.5, 0.1), 12)
    box(f'radiador{s}', (s * 2.75, -1.6, 1.2), (0.08, 1.6, 0.9), P['fosc'], 0.01)
    rcs(f'rcs{s}', (s * 1.2, 3.0, 0.4), P, (s, 0, 0))
    rcs(f'rcsb{s}', (s * 1.2, -2.0, -0.6), P, (s, 0, 0))
greebles('llom', R, -0.9, 0.9, -2.0, 1.0, 1.1, 8, P)
lathe('antena', [(0, 1.0), (0.04, 1.0), (0, 0)], P['acer'], (-0.6, -2.0, 1.15), 6, up=True)
llums(P, (-3.6, -0.6, 0.1), (3.6, -0.6, 0.1))

mida(4.2)
finish('llavor', ao_distance=0.4, cam_dir=(-1.0, 1.0, 0.6), lens=40)
