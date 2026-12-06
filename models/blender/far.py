"""Un far de la Junta: un pal amb una llum dalt de tot i un anell que gira, on atraquen les naus. Vegeu comu.py.

Fa les mateixes mides que el far fet amb codi a vol/src/world.ts: pal de -50 a 50, llum a 56, anell de radi 30.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402

from comu import begin, bevel, box, disc, finish, group, lathe, paleta, sphere  # noqa: E402

root = begin('Far')
P = paleta()
CASC, LILA, LLUM, BOMBETES, PLACA, DARK, STEEL, CORAL, JUNTA = (
    P[k] for k in ('far_casc', 'far_lila', 'far_llum', 'far_bombetes', 'placa', 'fosc', 'acer', 'coral', 'junta'))

# ─── El pal ────────────────────────────────────────────────────────────────────
lathe('pal', [(0, -50), (4.6, -50), (4.4, -40), (3.6, -38), (3.6, -6), (4.4, -4), (4.4, 4), (3.6, 6), (3.2, 40), (3.8, 44), (0, 46)],
      CASC, segs=8, up=True)
for i, z in enumerate((-24, 18, 30)):
    lathe(f'cercol{i}', [(3.9, z - 0.8), (3.9, z + 0.8)], DARK, segs=8, up=True)
# La base: un con cap avall, amb aletes de corall.
lathe('base', [(0, -69), (2, -68), (9, -50), (8, -47), (0, -47)], DARK, segs=8, up=True)
for k in range(4):
    a = k * math.pi / 2 + math.pi / 4
    box(f'aleta_base{k}', (math.cos(a) * 7.5, math.sin(a) * 7.5, -56), (7, 0.9, 14), CORAL, 0.2, rot=(0, 0, a))

# ─── La llum, dins una gàbia, amb la cúpula al damunt ─────────────────────────
lathe('suport_llum', [(0, 45), (6.5, 46), (7, 48), (0, 48)], LILA, segs=10, up=True)
sphere('llum', (0, 0, 56), 6.5, LLUM, 2)
for k in range(6):
    a = k * math.pi / 3
    box(f'barra{k}', (math.cos(a) * 8.2, math.sin(a) * 8.2, 56), (0.8, 0.8, 16), STEEL, 0.1)
lathe('cupula', [(0, 69), (5, 67.5), (10, 64), (9.5, 63), (0, 63)], DARK, segs=10, up=True)
lathe('antena', [(0, 82), (0.3, 82), (0.3, 69), (0.8, 69), (0, 68)], STEEL, segs=6, up=True)
sphere('antena_llum', (0, 0, 82.5), 0.9, P['babord'])

# ─── L'anell que gira ──────────────────────────────────────────────────────────
anell = group('anell')
bpy.ops.mesh.primitive_torus_add(major_radius=30, minor_radius=2.6, major_segments=48, minor_segments=8)
torus = bpy.context.active_object
torus.name = 'anell_tor'
torus.data.materials.append(LILA)
torus.parent = anell
for k in range(8):
    a = 2 * math.pi * k / 8
    c, s = math.cos(a), math.sin(a)
    m = box(f'modul{k}', (c * 30, s * 30, 0), (5, 9, 6.4), CASC, 0.4, rot=(0, 0, a), parent=anell)
    m.name = f'modul{k}'
    for side in (-1, 1):
        box(f'finestra{k}{side}', (c * (30 + side * 2.55), s * (30 + side * 2.55), 0.6), (0.3, 6, 1.4), BOMBETES, 0,
            rot=(0, 0, a), parent=anell)
    box(f'moll{k}', (c * 30, s * 30, 3.4), (3.2, 4.2, 0.5), CORAL, 0.1, rot=(0, 0, a), parent=anell)
for k in range(4):
    a = k * math.pi / 2 + math.pi / 8
    box(f'radi{k}', (math.cos(a) * 16.5, math.sin(a) * 16.5, 0), (25, 1.4, 1.4), STEEL, 0.1, rot=(0, 0, a), parent=anell)
for k in range(24):
    a = 2 * math.pi * (k + 0.5) / 24
    sphere(f'bombeta{k}', (math.cos(a) * 30, math.sin(a) * 30, 2.6), 0.9, BOMBETES, parent=anell)
lathe('boixa', [(5.2, -2.5), (5.6, -1.5), (5.6, 1.5), (5.2, 2.5)], DARK, segs=12, up=True, parent=anell)

# ─── Plaques solars i l'escut de la Junta ──────────────────────────────────────
for s in (-1, 1):
    box(f'brac{s}', (s * 7, 0, -30), (8, 1.4, 1.4), STEEL, 0.1)
    for j in range(3):
        x = s * (11 + 8 * j + 4)
        p = box(f'placa{s}{j}', (x, 0, -30), (7.6, 18, 0.5), PLACA, 0.08)
        bevel(p, 0.08)
    box(f'llarguer{s}', (s * 27, 0, -30), (32, 0.7, 0.8), STEEL, 0.05)
for s in (-1, 1):
    bpy.ops.mesh.primitive_torus_add(major_radius=2.2, minor_radius=0.35, major_segments=20, minor_segments=4,
                                     location=(0, s * 3.75, 0), rotation=(math.pi / 2, 0, 0))
    logo = bpy.context.active_object
    logo.name = f'logo{s}'
    logo.data.materials.append(JUNTA)
    logo.parent = root
    disc(f'logo_centre{s}', (0, s * 3.8, 0), 0.8, JUNTA, facing='+Y' if s > 0 else '-Y')

finish('far', ao_distance=4.0, cam_dir=(-1.0, 1.2, 0.45), lens=35, cam_target=(0, 0, 8))
