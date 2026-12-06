"""La Cigonya: la nau mèdica. Un coll llarg amb la cabina, el cos rodó amb dues lliteres als costats i l'anell de la
Junta que fa llum (recarrega l'escut de qui hi ha a prop i estabilitza càpsules). Vegeu comu.py."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

from comu import begin, bevel, box, carve, cutter, disc, finish, lathe, make, marker, paleta, prism, sphere  # noqa: E402

root = begin('Cigonya')
P = paleta()
WHITE, CORAL, DARK, STEEL, GLASS, FLAME, MINT, CREAM, SIGN = (P[k] for k in ('casc', 'coral', 'fosc', 'acer', 'vidre', 'flama', 'junta', 'crema', 'senyal'))

body = lathe('cos', [(0, 8.6), (0.32, 8.2), (0.55, 6.6), (0.7, 4.6), (1.3, 3.0), (1.95, 1.0), (2.05, -1.8), (1.85, -4.0),
                     (1.3, -5.4), (0, -5.5)], WHITE, segs=10, scale=(1, 1, 0.85))
carve(body, [cutter((0, y, 1.7), (3.4, 0.07, 0.5), mat=DARK) for y in (-3.2, 0.8)])
bevel(body, 0.03, 30)
lathe('cabina', [(0, 6.6), (0.42, 6.1), (0.6, 5.0), (0.55, 3.8), (0, 3.4)], GLASS, (0, 0, 0.55), 8, scale=(1, 1, 0.8))

# L'anell de cura, i la creu de la Junta al llom.
bpy.ops.mesh.primitive_torus_add(major_radius=2.25, minor_radius=0.16, major_segments=24, minor_segments=6, location=(0, -0.6, 0), rotation=(math.pi / 2, 0, 0))
ring = bpy.context.active_object
ring.name = 'anell_cura'
ring.scale = (1, 1, 0.88)
ring.data.materials.append(MINT)
ring.parent = root
box('creu_a', (0, -2.6, 1.78), (1.5, 0.42, 0.12), MINT, 0.02)
box('creu_b', (0, -2.6, 1.78), (0.42, 1.5, 0.12), MINT, 0.02)

# Les lliteres: dues góndoles als costats.
for s in (-1, 1):
    pod = lathe(f'llitera{s}', [(0, 2.4), (0.55, 2.0), (0.7, 0.8), (0.7, -1.9), (0.5, -2.5), (0, -2.6)], CREAM, (s * 2.6, -1.4, -0.55), 8)
    carve(pod, [cutter((s * 3.25, -1.0, -0.55), (0.3, 2.4, 0.8), mat=DARK)])
    box(f'pilo{s}', (s * 1.9, -1.4, -0.4), (1.0, 1.4, 0.24), DARK, 0.02)
    wing = [(1.6, 0.6), (5.6, -0.6), (6.0, -1.6), (1.6, -2.4)]
    w = make(f'ala{s}', prism([(s * x, y) for x, y in wing], 0.2, 0.22, lambda x: 1 - 0.5 * min(1, abs(x) / 6)), [WHITE])
    bevel(w, 0.02)
    bevel(make(f'ala_punta{s}', prism([(s * x, y) for x, y in [(5.0, -0.45), (5.6, -0.6), (6.0, -1.6), (5.0, -1.5)]], 0.2, 0.28), [CORAL]), 0.02)
    sphere(f'llum{s}', (s * 6.0, -1.6, 0.2), 0.13, P['estribord'] if s > 0 else P['babord'])
    lathe(f'motor{s}', [(0, -4.0), (0.45, -4.3), (0.55, -5.6), (0.45, -5.9), (0.32, -5.7)], STEEL, (s * 1.05, 0, -0.2), 8)
    disc(f'flama{s}', (s * 1.05, -5.7, -0.2), 0.36, FLAME, segs=8)
    marker(f'sortida{s}', (s * 1.05, -6.0, -0.2))
sphere('balisa', (0, 1.2, 1.78), 0.18, SIGN)
fin = prism([(-2.6, 1.2), (-4.8, 1.2), (-5.2, 2.6), (-4.0, 2.6)], 0, 0.18, plane='YZ')
bevel(make('aleta', fin, [WHITE]), 0.015)

finish('cigonya', ao_distance=1.0, cam_dir=(-1.0, 0.9, 0.6))
