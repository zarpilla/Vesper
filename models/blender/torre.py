"""La torre de la Kessel a la Lluna Tèbia: a la serralada, envia l'aire de la lluna cap amunt (cap a la Draga).
Vegeu comu.py.

Fa les mateixes mides que la torre feta amb codi a vol/src/superficie.ts: 190 m d'alt, quatre potes de gelosia que
s'estrenyen cap amunt, el tub de l'aire pel mig, i el cap (la bomba, amb l'anell de llum vermella) a dalt de tot.

Marques: `boca` (d'on surt el raig de l'aire, a dalt del cap) i `cap` (el grup del cap: el joc l'amaga quan la torre
es destrueix). Material `torre_llum` (l'anell: el joc l'apaga quan la lluna té núvols o quan la torre cau).
Caixes de xoc: les potes i el cap.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

from comu import begin, box, finish, group, lathe, marker, material, paleta, sphere, tube, xoc, xocesf  # noqa: E402

root = begin('Torre')
P = paleta()
DRAGA, DRAGA2, VERMELL, ULL, TANC, DARK, STEEL = (P[k] for k in ('draga', 'draga2', 'vermell', 'ull', 'tanc', 'fosc', 'acer'))
LLUM = material('torre_llum', '#ff6a5a', 0.4, 0, '#ff3a2a', 4)
FORMIGO = material('formigo', '#6a6070', 0.9, 0.0)
AVIS = material('avis_torre', '#f6ce46', 0.5)

H = 160          # on acaben les potes (i comença el cap)
B, T = 17, 9     # la meitat de l'amplada de la gelosia, a baix i a dalt

# ─── La base: una sabata de formigó octogonal, amb dues bombes al costat ───────
lathe('sabata', [(0, 0), (26, 0), (25, 3), (22, 5), (0, 5)], FORMIGO, segs=8, up=True)
for k, s in enumerate((-1, 1)):
    box(f'bomba{k}', (s * 30, 6, 4), (12, 9, 8), DRAGA2, 0.4)
    lathe(f'bomba_tapa{k}', [(0, 8), (3.4, 8), (3.4, 9.5), (0, 10)], STEEL, (s * 30, 6, 0), segs=10, up=True)
    tube(f'bomba_tub{k}', [(s * 30, 1.5, 6), (s * 24, 0, 6), (s * 6, 0, 6)], 1.2, TANC)
    for j in range(5):
        box(f'bomba_avis{k}{j}', (s * 30 - 5 + j * 2.5, 10.6, 1), (2.3, 0.2, 2), AVIS if j % 2 else DARK, 0)

# ─── Les potes: quatre tubs que s'estrenyen cap amunt, amb travessers en creu ──
corners = [(1, 1), (-1, 1), (-1, -1), (1, -1)]
def leg_at(sx, sy, z):
    w = B + (T - B) * z / H
    return (sx * w, sy * w, z)
for k, (sx, sy) in enumerate(corners):
    tube(f'pota{k}', [leg_at(sx, sy, 3), leg_at(sx, sy, H)], 1.6, DRAGA)
    lathe(f'peu{k}', [(0, 0), (3.6, 0), (3.2, 5), (1.8, 7), (0, 7)], DARK, leg_at(sx, sy, 2), segs=8, up=True)
LEVELS = [3, 32, 60, 86, 110, 132, 152]
for i, (a, b) in enumerate(zip(LEVELS, LEVELS[1:])):
    for k in range(4):
        c0, c1 = corners[k], corners[(k + 1) % 4]
        # la creu de cada cara (dues diagonals) i l'anella horitzontal
        tube(f'creu{i}_{k}a', [leg_at(*c0, a), leg_at(*c1, b)], 0.45, STEEL)
        tube(f'creu{i}_{k}b', [leg_at(*c1, a), leg_at(*c0, b)], 0.45, STEEL)
        tube(f'anella{i}_{k}', [leg_at(*c0, b), leg_at(*c1, b)], 0.6, DRAGA2)

# ─── El tub de l'aire pel mig, amb els cèrcols i les llums d'avís ──────────────
lathe('tub', [(0, 4), (5.2, 4), (4.4, 10), (4.0, 12), (4.0, H), (0, H)], TANC, segs=12, up=True)
for i, z in enumerate(range(24, H, 24)):
    lathe(f'cercol{i}', [(4.5, z - 0.9), (4.5, z + 0.9)], DRAGA2, segs=12, up=True)
for i, z in enumerate((60, 110)):
    for k, (sx, sy) in enumerate(corners):
        sphere(f'avis{i}{k}', leg_at(sx, sy, z), 1.1, ULL)

# ─── El cap: la bomba que xucla, amb l'anell de llum vermella i les reixes ─────
cap = group('cap')
lathe('cap_cos', [(0, H - 2), (11, H - 2), (13, H), (24, H + 14), (26, H + 22), (24, H + 24), (8, H + 26), (0, H + 26)],
      DRAGA2, segs=16, up=True, parent=cap)
lathe('cap_boca', [(7, H + 24), (8.5, H + 24), (8.5, H + 30), (7, H + 30)], DARK, segs=16, up=True, parent=cap)
for k in range(12):
    a = 2 * math.pi * k / 12
    box(f'reixa{k}', (math.cos(a) * 23.6, math.sin(a) * 23.6, H + 14), (1.2, 5, 9), DARK, 0.1, rot=(0, 0, a), parent=cap)
for k in range(4):
    a = k * math.pi / 2 + math.pi / 4
    box(f'aleta{k}', (math.cos(a) * 14, math.sin(a) * 14, H + 6), (16, 1.4, 10), VERMELL, 0.2, rot=(0, 0, a), parent=cap)
bpy.ops.mesh.primitive_torus_add(major_radius=26, minor_radius=2.4, major_segments=48, minor_segments=8, location=(0, 0, H + 27))
anell = bpy.context.active_object
anell.name = 'anell_llum'
anell.data.materials.append(LLUM)
anell.parent = cap
marker('boca', (0, 0, H + 30))

xoc('potes', (0, 0, H / 2), (2 * B + 4, 2 * B + 4, H))
xocesf('cap', (0, 0, H + 14), 27)

finish('torre', ao_distance=6.0, cam_dir=(-1.0, 1.0, 0.3), lens=14)
