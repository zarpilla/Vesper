"""La Tortuga: la nau gran de la Junta. Una closca de plaques, dos dipòsits d'aire a sota, quatre aletes i quatre
motors. Molt lenta, molt resistent; porta aire on cal i una mànega perquè d'altres s'hi acoblin. Vegeu comu.py."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402
from mathutils import Matrix  # noqa: E402

from comu import begin, bevel, box, carve, cutter, disc, finish, lathe, make, marker, paleta, prism, sphere  # noqa: E402

begin('Tortuga')
P = paleta()
WHITE, CORAL, DARK, STEEL, GLASS, FLAME, MINT, TANK, SIGN = (P[k] for k in ('casc', 'coral', 'fosc', 'acer', 'vidre', 'flama', 'junta', 'tanc', 'senyal'))

A, B, C, Z0 = 10.0, 16.0, 5.2, 1.0
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.25], context='VERTS')
bmesh.ops.scale(bm, vec=(A, B, C), verts=bm.verts)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, Z0))
shell = make('closca', bm, [WHITE])
carve(shell, [cutter((0, y, 6), (24, 0.15, 6), mat=DARK) for y in (-8, -2.5, 3, 8.5)] +
      [cutter((x, 0, 6), (0.15, 36, 6), mat=DARK) for x in (-4.5, 4.5)])
bevel(shell, 0.06, 30)

# Una franja de corall i les balises al llom.
for y in (-8, 8.5):
    q = 1 - (y / B) ** 2
    box(f'franja{y}', (0, y, Z0 + C * math.sqrt(q) - 0.05), (3.2, 1.0, 0.3), CORAL, 0.05, rot=(math.atan(y / B ** 2 * C / math.sqrt(q) * C) * 0.9, 0, 0))
box('ventre', (0, 0, -0.6), (15, 26, 2.6), STEEL, 0.1)
# El cap: el pont.
head = lathe('cap', [(0, 22.5), (1.9, 21.6), (2.7, 19.8), (2.8, 17.0), (0, 16.5)], WHITE, (0, 0, 0.6), 10, scale=(1, 1, 0.8))
bevel(head, 0.04, 30)
box('pont_vidre', (0, 20.9, 1.7), (3.0, 0.9, 0.8), GLASS, 0.05, rot=(-0.6, 0, 0))
sphere('balisa', (0, 0, Z0 + C + 0.3), 0.5, SIGN)

# Els dipòsits d'aire.
for s in (-1, 1):
    lathe(f'diposit{s}', [(0, 12.5), (1.6, 11.8), (2.1, 10.0), (2.1, -10.0), (1.6, -11.8), (0, -12.5)], TANK, (s * 4.2, 0, -3.2), 12)
    for y in (-6, 0, 6):
        lathe(f'cercle{s}{y}', [(2.15, 0.3), (2.25, 0.25), (2.25, -0.25), (2.15, -0.3)], DARK, (s * 4.2, y, -3.2), 12)

# Quatre aletes.
for s in (-1, 1):
    for y0, ang in ((9.0, 0.5), (-9.0, -0.4)):
        poly = [(0, 1.6), (6.5, 0.8 + ang * 3), (7.2, -0.6 + ang * 3), (0, -1.6)]
        bm = prism(poly, 0, 0.6, lambda x: 1 - 0.6 * min(1, x / 7.2))
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-0.15, 3, 'Y'))
        if s < 0:
            bmesh.ops.scale(bm, vec=(-1, 1, 1), verts=bm.verts)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(s * 7.5, y0, -0.2))
        bevel(make(f'aleta{s}{y0}', bm, [CORAL]), 0.04)
    sphere(f'llum{s}', (s * 14.6, 9.0 + 0.5 * 3, -1.2), 0.35, P['estribord'] if s > 0 else P['babord'])

# Quatre motors, darrere.
for i, (x, z) in enumerate(((-3.6, 1.6), (3.6, 1.6), (-3.6, -1.6), (3.6, -1.6))):
    lathe(f'motor{i}', [(0, -12.0), (1.3, -12.6), (1.5, -15.2), (1.25, -15.8), (0.9, -15.4)], STEEL, (x, 0, z), 10)
    lathe(f'motor_anell{i}', [(1.52, -13.4), (1.58, -13.5), (1.58, -14.2), (1.52, -14.3)], MINT, (x, 0, z), 10)
    disc(f'flama{i}', (x, -15.4, z), 1.0, FLAME)
    marker(f'sortida{i}', (x, -16.0, z))
# La mànega (recollida), a la panxa del darrere.
lathe('manega', [(0, 0.2), (0.6, 0.2), (0.6, -2.4), (0.9, -2.6), (0.9, -3.2), (0, -3.2)], DARK, (0, -11.0, -2.2), 10)
marker('manega', (0, -14.2, -2.2))

finish('tortuga', ao_distance=2.0, cam_dir=(-1.0, 0.9, 0.6))
