"""La guarda de la Draga: un caça petit i ràpid que protegeix les xucladores. Vegeu comu.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402

from comu import begin, bevel, box, carve, cutter, disc, finish, lathe, make, marker, paleta, prism, sphere  # noqa: E402

begin('Guarda')
P = paleta()
DRAGA, DRAGA2, DARK, STEEL, RED, EYE, FLAME = (P[k] for k in ('draga', 'draga2', 'fosc', 'acer', 'vermell', 'ull', 'flama'))

# El cos: un punxó de sis cares, aixafat.
body = lathe('cos', [(0, 3.8), (0.5, 2.6), (1.15, 0.4), (1.3, -1.6), (1.05, -3.2), (0, -3.2)], DRAGA, segs=6, scale=(1, 1, 0.7))
carve(body, [cutter((0, y, 0.9), (2.4, 0.06, 0.3), mat=DARK) for y in (-1.6, 0.0)])
bevel(body, 0.03, 30)
sphere('ull', (0, 1.6, 0.62), 0.32, EYE, 2)
box('visera', (0, 1.0, 0.66), (0.7, 0.9, 0.18), DARK, 0.03)

# Ales en fletxa, amb la punta vermella, i dos canons.
for s in (-1, 1):
    w = make(f'ala{s}', prism([(s * 0.8, 0.8), (s * 3.9, -2.2), (s * 3.9, -3.0), (s * 0.8, -2.4)], -0.1, 0.24), [DRAGA2])
    bevel(w, 0.02)
    tip = prism([(s * 3.7, -1.9), (s * 4.3, -2.5), (s * 4.3, -3.4), (s * 3.7, -3.0)], -0.1, 0.32)
    bevel(make(f'ala_punta{s}', tip, [RED]), 0.02)
    lathe(f'cano{s}', [(0, 2.6), (0.08, 2.6), (0.08, 0.2), (0.16, 0.1), (0.16, -0.8), (0, -0.8)], STEEL, (s * 1.3, 0, -0.18), 6)
    marker(f'cano_{"e" if s < 0 else "d"}', (s * 1.3, 2.7, -0.18))
    fin = prism([(-1.4, 0), (-3.2, 0), (-3.4, 1.1), (-2.6, 1.1)], 0, 0.14, plane='YZ')
    bmesh.ops.translate(fin, verts=fin.verts, vec=(s * 0.75, 0, 0.35))
    bevel(make(f'aleta{s}', fin, [DRAGA]), 0.015)

lathe('tovera', [(0.55, -3.0), (0.7, -3.4), (0.8, -3.8), (0.62, -3.8), (0.5, -3.4)], STEEL, (0, 0, 0), 8)
disc('flama', (0, -3.5, 0), 0.55, FLAME)
marker('sortida', (0, -3.9, 0))

finish('guarda', ao_distance=0.8, cam_dir=(-1.0, 1.0, 0.6))
