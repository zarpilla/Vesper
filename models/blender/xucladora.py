"""La xucladora de la Draga (Kessel S.A.): una nau grossa i lenta amb un embut al davant. Vegeu comu.py."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402

from comu import begin, bevel, box, disc, finish, lathe, make, marker, paleta, prism, solidify, sphere, text, tube  # noqa: E402

begin('Xucladora')
P = paleta()
DRAGA, DRAGA2, DARK, STEEL, RED, EYE, CREMA, TANC, FLAME = (P[k] for k in ('draga', 'draga2', 'fosc', 'acer', 'vermell', 'ull', 'crema', 'tanc', 'flama'))

# ─── El cos: un barril de set cares, aixafat, amb nervis ─────────────────────────
body = lathe('cos', [(0, -12), (2.6, -12), (3.6, -11), (4.4, -8), (4.8, -3), (4.8, 3), (4.4, 7), (3.4, 9.5), (0, 9.5)],
             DRAGA, segs=7, scale=(1, 1, 0.75))
bevel(body, 0.08, 30)
for i, y in enumerate((-8.5, -4.5, -0.5, 3.5, 7)):
    r = 4.5 if abs(y) < 7 else 4.1
    lathe(f'nervi{i}', [(r + 0.25, y - 0.35), (r + 0.25, y + 0.35)], DRAGA2, (0, 0, 0), 7, scale=(1, 1, 0.75))

# Banda de perill al voltant del coll: ratlles vermelles i crema.
for k in range(14):
    a = 2 * math.pi * k / 14
    box(f'perill{k}', (math.cos(a) * 3.75, 9.1, math.sin(a) * 2.85), (1.4, 0.7, 0.4), RED if k % 2 else CREMA, 0.02,
        rot=(0, -a + math.pi / 2, 0))

# ─── L'embut, les dents i la gola ──────────────────────────────────────────────
funnel = lathe('embut', [(2.6, 9.4), (3.4, 11), (4.6, 12.6), (5.2, 13.6)], DARK, segs=12)
solidify(funnel, 0.35)
lathe('embut_vora', [(5.0, 13.4), (5.6, 13.6), (5.6, 14.0), (5.0, 14.0)], RED, segs=12)
for k in range(10):
    a = 2 * math.pi * k / 10
    lathe(f'dent{k}', [(0.32, 0), (0, 1.3)], STEEL, (math.cos(a) * 4.5, 13.2, math.sin(a) * 4.5), 5,
          rot=(0, 0, 0))
disc('gola', (0, 9.6, 0), 2.4, RED, facing='+Y', segs=12)
marker('boca', (0, 12.5, 0))

# ─── Tancs, canonades i motors ─────────────────────────────────────────────────
for s in (-1, 1):
    lathe(f'tanc{s}', [(0, 4.4), (0.9, 4.1), (1.6, 3.2), (1.8, 2), (1.8, -3), (1.6, -4.2), (0.9, -5.1), (0, -5.4)],
          TANC, (s * 3.5, -1, 2.9), 10)
    for y in (-3.4, 1.6):
        box(f'cinxa{s}{y}', (s * 3.5, y - 1, 2.9), (3.8, 0.35, 3.8), DARK, 0.04)
    tube(f'tub{s}', [(s * 2.6, 9.2, -0.8), (s * 4.7, 7.5, -1.6), (s * 5.2, 2, -1.9), (s * 5.1, -6, -1.6), (s * 3.6, -10.6, -0.8)],
         0.42, STEEL)
    tube(f'tub_tanc{s}', [(s * 3.5, 3.6, 3.6), (s * 2.6, 6.2, 3.2), (s * 1.6, 8.6, 2.2)], 0.26, DARK)

for i, (x, z, r) in enumerate(((0, 0.4, 1.6), (-2.4, -1.1, 1.1), (2.4, -1.1, 1.1))):
    lathe(f'tovera{i}', [(r * 0.75, -11.6), (r, -12.6), (r * 1.15, -13.8), (r * 0.95, -13.8), (r * 0.7, -12.8)], STEEL, (x, 0, z), 10)
    disc(f'flama{i}', (x, -13.2, z), r * 0.8, FLAME)
    marker(f'sortida{i}', (x, -14, z))

# ─── Aleta dorsal amb el rètol de l'empresa, i l'ull ───────────────────────────
fin = prism([(-10.5, 0), (-2.5, 0), (-5.5, 3.2), (-10.8, 3.2)], 0, 0.36, plane='YZ')
bmesh.ops.translate(fin, verts=fin.verts, vec=(0, 0, 3.2))
bevel(make('aleta', fin, [DRAGA2]), 0.04)
for s in (-1, 1):
    text(f'retol{s}', 'KESSEL S.A.', 0.72, CREMA, (s * 0.2, -7.2, 4.75), (math.pi / 2, 0, s * math.pi / 2), depth=0.03)
box('pont', (0, 6.2, 3.35), (2.2, 2.6, 0.9), DARK, 0.1)
box('pont_finestra', (0, 7.45, 3.4), (1.7, 0.12, 0.32), EYE, 0)
sphere('ull', (0, 9.0, 2.0), 0.55, EYE, 2)
lathe('antena', [(0, 2.4), (0.06, 2.4), (0.06, 0), (0.18, 0), (0, -0.2)], STEEL, (0.6, 5.4, 3.6), 6, up=True)

finish('xucladora', ao_distance=3.0, cam_dir=(-1.0, 1.0, 0.6), lens=38)
