"""La Llavor: una càpsula d'una plaça. Petita i molt àgil: passa per on no hi cap res; gairebé no té escut. Vegeu comu.py."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

from comu import begin, bevel, box, carve, cutter, disc, finish, lathe, marker, paleta, sphere  # noqa: E402

root = begin('Llavor')
P = paleta()
WHITE, CORAL, DARK, STEEL, GLASS, FLAME, SIGN = (P[k] for k in ('casc', 'coral', 'fosc', 'acer', 'vidre', 'flama', 'senyal'))

egg = lathe('closca', [(0, 2.1), (0.8, 1.75), (1.15, 0.8), (1.25, -0.3), (1.05, -1.2), (0.6, -1.7), (0, -1.8)], WHITE, segs=12)
carve(egg, [cutter((0, -0.2, 0), (3.0, 0.06, 3.0), mat=DARK)])
bevel(egg, 0.02, 30)
# La finestra, al morro.
lathe('finestra', [(0, 2.16), (0.55, 1.95), (0.78, 1.55), (0, 1.45)], GLASS, (0, 0, 0.05), 12)

# L'anell dels propulsors.
bpy.ops.mesh.primitive_torus_add(major_radius=1.38, minor_radius=0.16, major_segments=20, minor_segments=6, location=(0, -0.55, 0), rotation=(math.pi / 2, 0, 0))
ring = bpy.context.active_object
ring.name = 'anell'
ring.data.materials.append(CORAL)
ring.parent = root
for k in range(4):
    a = k * math.pi / 2 + math.pi / 4
    x, z = math.cos(a) * 1.42, math.sin(a) * 1.42
    box(f'propulsor{k}', (x, -0.55, z), (0.34, 0.5, 0.34), STEEL, 0.03)

# Tres toveres al darrere.
for k in range(3):
    a = k * 2 * math.pi / 3 + math.pi / 2
    x, z = math.cos(a) * 0.42, math.sin(a) * 0.42
    lathe(f'tovera{k}', [(0.0, -1.4), (0.22, -1.5), (0.3, -2.05), (0.2, -2.05)], STEEL, (x, 0, z), 8)
    disc(f'flama{k}', (x, -2.0, z), 0.2, FLAME, segs=8)
    marker(f'sortida{k}', (x, -2.2, z))
lathe('antena', [(0, 0.9), (0.03, 0.9), (0.03, 0), (0.08, 0), (0, -0.05)], STEEL, (0.4, 0.4, 1.0), 6, up=True)
sphere('balisa', (0.4, 0.4, 1.95), 0.07, SIGN)

finish('llavor', ao_distance=0.4, cam_dir=(-1.0, 1.0, 0.6))
