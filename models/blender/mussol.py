"""El Mussol: la nau de sigil. Una ala plana i fosca, mat, que gairebé no es veu; dos ulls de sensors. Vegeu comu.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402

from comu import begin, bevel, box, carve, cutter, disc, finish, lathe, make, marker, paleta, prism, sphere  # noqa: E402

begin('Mussol')
P = paleta()
MAT, MAT2, DARK, STEEL, GLASS, FLAME, SIGN, CORAL = (P[k] for k in ('mat', 'mat2', 'fosc', 'acer', 'vidre', 'flama', 'senyal', 'coral'))

half = [(0, 6.0), (2.2, 2.2), (6.6, -2.4), (5.8, -3.4), (2.6, -2.4), (1.4, -4.0), (0, -3.5)]
poly = half + [(-x, y) for x, y in reversed(half[1:-1])]
body = make('ala', prism(poly, 0, 1.3, lambda x: 1 - 0.86 * min(1, abs(x) / 6.6)), [MAT])
carve(body, [cutter((s * 3.4, -1.0, 0.0), (4.8, 0.06, 2), (0, 0, s * 0.72), mat=DARK) for s in (-1, 1)])
bevel(body, 0.03, 25)
ridge = [(0, 4.6), (1.0, 2.2), (1.2, -1.8), (0.6, -3.2), (-0.6, -3.2), (-1.2, -1.8), (-1.0, 2.2)]
bevel(make('llom', prism(ridge, 0.55, 0.5, lambda x: 1 - 0.6 * min(1, abs(x) / 1.2)), [MAT2]), 0.03)

# Els ulls: dos sensors rodons, amb una pupil·la que fa llum.
for s in (-1, 1):
    sphere(f'ull{s}', (s * 0.75, 3.4, 0.62), 0.46, GLASS, 2)
    sphere(f'pupilla{s}', (s * 0.75, 3.78, 0.64), 0.14, SIGN, 1)
    tuft = prism([(2.6, 0.5), (3.6, 0.5), (3.3, 1.3)], s * 1.0, 0.14, plane='YZ')
    bevel(make(f'plomall{s}', tuft, [MAT2]), 0.01)
    box(f'franja{s}', (s * 5.2, -2.6, 0.02), (0.9, 0.14, 0.1), CORAL, 0.01, rot=(0, 0, s * 0.72))

# Els motors: una ranura plana (la flama es veu poc).
box('tovera', (0, -3.55, 0.05), (2.6, 0.5, 0.32), DARK, 0.03)
for s in (-1, 1):
    disc(f'flama{s}', (s * 0.65, -3.82, 0.05), 0.16, FLAME, segs=8)
    marker(f'sortida{s}', (s * 0.65, -4.0, 0.05))
lathe('antena', [(0, 0.5), (0.02, 0.5), (0.02, 0), (0.06, 0), (0, -0.05)], STEEL, (0, -1.6, 0.8), 6, up=True)

finish('mussol', ao_distance=0.8, cam_dir=(-1.0, 0.9, 0.7))
