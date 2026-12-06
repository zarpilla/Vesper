"""La Vespa: la nau que pica. No destrueix res: el fibló dispara un pols que apaga els motors d'una guarda uns segons.
Groga i fosca, amb la cintura prima i ales de vidre. Només a les missions que ho demanen. Vegeu comu.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402
from mathutils import Matrix  # noqa: E402

from comu import begin, bevel, box, disc, finish, lathe, make, marker, paleta, prism, sphere  # noqa: E402

begin('Vespa')
P = paleta()
YEL, DARK, STEEL, GLASS, FLAME, CORAL, SIGN = (P[k] for k in ('groc', 'fosc', 'acer', 'vidre', 'flama', 'coral', 'senyal'))

# El cap, amb els dos ulls grossos.
lathe('cap', [(0, 5.6), (0.55, 5.4), (0.85, 4.7), (0.8, 3.9), (0, 3.6)], DARK, segs=10, scale=(1, 1, 0.85))
for s in (-1, 1):
    sphere(f'ull{s}', (s * 0.62, 4.75, 0.25), 0.48, GLASS, 2)
# El tòrax.
lathe('torax', [(0, 3.8), (0.8, 3.5), (1.1, 2.6), (1.0, 1.4), (0.5, 1.0), (0, 0.95)], YEL, segs=10, scale=(1, 1, 0.9))
lathe('cintura', [(0.3, 1.1), (0.3, 0.2)], STEEL, segs=8)
# L'abdomen, a ratlles.
prof = [(0, 0.4), (0.9, 0.0), (1.3, -1.2), (1.32, -2.6), (1.05, -3.9), (0.5, -4.9), (0, -5.1)]


def band(name, y0, y1, mat):
    pts = [(r, y) for r, y in prof if y0 >= y >= y1]
    def rad(y):
        for (r1, a), (r2, b) in zip(prof, prof[1:]):
            if a >= y >= b:
                return r1 + (r2 - r1) * (a - y) / (a - b)
        return 0
    pts = [(rad(y0), y0)] + [p for p in pts if p[1] not in (y0, y1)] + [(rad(y1), y1)]
    if pts[0][0] > 0:
        pts.insert(0, (0, y0))
    if pts[-1][0] > 0:
        pts.append((0, y1))
    lathe(name, pts, mat, segs=10, scale=(1, 1, 0.9))


cuts = [0.4, -0.7, -1.6, -2.5, -3.4, -4.2, -5.1]
for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
    band(f'abdomen{i}', a, b, YEL if i % 2 == 0 else DARK)

# El fibló, al davant (per sota del cap).
lathe('fiblo', [(0, 7.4), (0.07, 7.2), (0.13, 5.6), (0.24, 4.6), (0.3, 4.0), (0, 3.9)], STEEL, (0, 0, -0.62), 8)
sphere('punta', (0, 7.35, -0.62), 0.1, SIGN)
marker('cano', (0, 7.5, -0.62))

# Ales de vidre, dues parelles.
for s in (-1, 1):
    for name, poly, z in (('ala', [(0.6, 3.1), (5.0, 2.2), (5.6, 1.0), (0.7, 1.9)], 1.0), ('ala2', [(0.6, 1.8), (3.8, 0.6), (4.0, -0.3), (0.6, 1.1)], 0.9)):
        bm = prism([(s * x, y) for x, y in poly], 0, 0.06)
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-s * 0.22, 3, 'Y'))
        bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, z))
        make(f'{name}{s}', bm, [GLASS])
    box(f'nervi{s}', (s * 2.8, 2.55, 1.0 + 0.22 * 2.6 * 0.5), (4.6, 0.08, 0.08), DARK, 0, rot=(0, -s * 0.22, -s * 0.2))
    lathe(f'motor{s}', [(0, 2.4), (0.35, 2.2), (0.42, 0.8), (0.32, 0.6), (0.22, 0.7)], STEEL, (s * 1.25, 0, -0.35), 8)
    marker(f'sortida{s}', (s * 1.25, 0.45, -0.35))
    disc(f'flama_l{s}', (s * 1.25, 0.65, -0.35), 0.26, FLAME, segs=8)
    box(f'franja{s}', (s * 0.95, 2.7, 0.55), (0.12, 1.2, 0.2), CORAL, 0.01)
disc('flama', (0, -5.05, 0), 0.32, FLAME, segs=8)
marker('sortida_cua', (0, -5.3, 0))

finish('vespa', ao_distance=0.8, cam_dir=(-1.0, 0.9, 0.7))
