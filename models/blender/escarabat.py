"""L'Escarabat: el remolcador. Una closca grossa, dues pinces al davant i el torn del cable al darrere: arrossega coses
que una Gavina no mouria. Lent però molt fort. Vegeu comu.py."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402

from comu import begin, bevel, box, carve, cutter, disc, finish, lathe, make, marker, paleta, prism, sphere  # noqa: E402

begin('Escarabat')
P = paleta()
WHITE, CORAL, DARK, STEEL, GLASS, FLAME, SIGN = (P[k] for k in ('casc', 'coral', 'fosc', 'acer', 'vidre', 'flama', 'senyal'))

# La closca: dues meitats (com les èlitres), amb una ratlla al mig.
for s in (-1, 1):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if s * v.co.x < -0.01], context='VERTS')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.3], context='VERTS')
    bmesh.ops.scale(bm, vec=(2.9, 4.4, 1.7), verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(s * 0.12, -0.4, 0.5))
    shell = make(f'closca{s}', bm, [CORAL])
    carve(shell, [cutter((s * 1.5, y, 2.0), (1.6, 0.08, 2.0), mat=DARK) for y in (-2.0, 0.6)])
    bevel(shell, 0.03, 30)
box('ventre', (0, -0.4, -0.4), (4.8, 7.6, 1.2), STEEL, 0.06)
box('cap', (0, 3.9, 0.2), (2.6, 1.8, 1.4), WHITE, 0.08)
box('vidre', (0, 4.75, 0.55), (1.8, 0.3, 0.5), GLASS, 0.03)
for s in (-1, 1):
    sphere(f'far{s}', (s * 1.0, 4.85, -0.1), 0.2, SIGN)

# Les pinces: dues mandíbules corbes.
for s in (-1, 1):
    jaw = [(1.0, 4.2), (2.2, 5.2), (2.4, 6.6), (1.7, 7.8), (0.5, 8.3), (0.9, 7.4), (1.5, 6.4), (1.3, 5.3), (0.6, 4.7)]
    bevel(make(f'pinca{s}', prism([(s * x, y) for x, y in jaw], -0.5, 0.7), [STEEL]), 0.06)
    box(f'ungla{s}', (s * 0.62, 8.15, -0.5), (0.5, 0.4, 0.8), DARK, 0.04)
    box(f'colze{s}', (s * 1.2, 4.3, -0.5), (0.9, 0.9, 0.9), DARK, 0.05)

# El torn del cable, al darrere.
lathe('torn', [(0, 1.0), (0.7, 1.0), (0.7, 0.8), (0.55, 0.8), (0.55, -0.8), (0.7, -0.8), (0.7, -1.0), (0, -1.0)], DARK, (0, -4.6, 0.6), 10, rot=(0, 0, math.pi / 2))
box('suport_torn', (0, -4.4, 0.0), (2.4, 0.8, 0.8), STEEL, 0.03)
marker('ganxo', (0, -5.3, 0.6))

# Dos motors grossos.
for s in (-1, 1):
    lathe(f'motor{s}', [(0, -3.2), (0.7, -3.5), (0.85, -5.0), (0.7, -5.3), (0.5, -5.1)], STEEL, (s * 2.1, 0, -0.4), 10)
    disc(f'flama{s}', (s * 2.1, -5.1, -0.4), 0.58, FLAME)
    marker(f'sortida{s}', (s * 2.1, -5.4, -0.4))
    sphere(f'llum{s}', (s * 2.9, -1.0, 0.2), 0.14, P['estribord'] if s > 0 else P['babord'])

finish('escarabat', ao_distance=1.0, cam_dir=(-1.0, 1.0, 0.65))
