"""L'Estació Rovell: l'estació de la Junta a l'òrbita de Ferrum, on paren els miners. Vegeu comu.py.

Un pal llarg (dret: Z amunt), l'anell de la gent que gira, les ales de plaques al cim, els dipòsits de mineral a sota
i, a la banda de davant (+Y, cap on mira la boca), el moll: una nau gran oberta per davant amb tres plataformes
d'atracada a terra (pad1, pad2, pad3). Les parets del moll, el pal i l'anell tenen caixes de xoc (col_*), perquè s'hi
pugui entrar volant sense travessar res.

Mides: ≈320 d'alt, l'anell fa 280 de diàmetre; el moll, 110 d'ample, 100 de fons i 42 d'alt per dins.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comu import begin, bevel, box, xoc, disc, finish, group, lathe, marker, material, paleta, sphere, text, tube  # noqa: E402

begin('Estacio')
P = paleta()
CASC, FOSC, ACER, JUNTA, PLACA, BAB, EST = (P[k] for k in ('casc', 'fosc', 'acer', 'junta', 'placa', 'babord', 'estribord'))
ROVELL = material('rovell_estacio', '#8a4a2e', 0.85, 0.2)
GRIS = material('gris_estacio', '#8f88a8', 0.55, 0.3)
FINESTRA = material('finestra_estacio', '#ffd8a0', 0.4, 0, '#ffc070', 3)
TERRA = material('terra_moll', '#3a3550', 0.85, 0.1)
AVIS = material('avis_moll', '#f6ce46', 0.5)
NEGRE = material('negre_moll', '#1c1828', 0.7)
SOSTRE = material('llum_moll', '#e8f6ff', 0.4, 0, '#dff2ff', 4)
KESSEL = material('kessel_anunci', '#7a2833', 0.5, 0, '#a02018', 0.6)
CREMA = P['crema']

# ─── El pal ─────────────────────────────────────────────────────────────────────
lathe('pal', [(0, -150), (16, -150), (22, -140), (22, -96), (26, -94), (26, 96), (22, 100), (20, 150), (12, 168), (0, 170)],
      CASC, segs=12, up=True)
for i, z in enumerate((-120, -40, 10, 80, 130)):
    lathe(f'cercol{i}', [(27, z - 2), (27, z + 2)], FOSC, segs=12, up=True)
# Una franja de la Junta (menta), i finestres petites al pal.
lathe('franja', [(26.4, 30), (26.4, 34)], JUNTA, segs=12, up=True)
for k in range(12):
    a = 2 * math.pi * (k + 0.5) / 12
    for z in (-20, 50, 110):
        box(f'fin_pal{k}_{z}', (math.cos(a) * 26.2, math.sin(a) * 26.2, z), (1, 4, 3), FINESTRA, 0, rot=(0, 0, a))
xoc('pal', (0, 0, 10), (48, 48, 320))

# ─── L'anell de la gent, que gira ───────────────────────────────────────────────
anell = group('anell', loc=(0, 0, 60))
bpy_torus = lathe('anell_tor', [(140 + 12 * math.cos(a), 12 * math.sin(a) * 0.8) for a in
                                (2 * math.pi * k / 10 for k in range(11))], CASC, segs=48, up=True, parent=anell)
for k in range(48):
    a = 2 * math.pi * (k + 0.5) / 48
    box(f'fin_anell{k}', (math.cos(a) * 152.2, math.sin(a) * 152.2, 0), (0.8, 7, 3.4), FINESTRA, 0, rot=(0, 0, a), parent=anell)
for k in range(6):
    a = 2 * math.pi * k / 6
    box(f'radi{k}', (math.cos(a) * 84, math.sin(a) * 84, 0), (116, 6, 6), GRIS, 0.3, rot=(0, 0, a), parent=anell)
    box(f'modul{k}', (math.cos(a) * 140, math.sin(a) * 140, 0), (26, 34, 30), CASC, 0.8, rot=(0, 0, a), parent=anell)
    xoc(f'radi{k}', (math.cos(a) * 84, math.sin(a) * 84, 0), (116, 8, 8), rot=(0, 0, a), parent=anell)
for k in range(24):
    a = 2 * math.pi * k / 24
    xoc(f'anell{k}', (math.cos(a) * 140, math.sin(a) * 140, 0), (30, 40, 28), rot=(0, 0, a), parent=anell)

# ─── Les ales de plaques, al cim ────────────────────────────────────────────────
for s in (-1, 1):
    box(f'biga{s}', (s * 60, 0, 140), (80, 5, 5), ACER, 0.3)
    for j in range(4):
        x = s * (110 + j * 44)
        box(f'placa{s}{j}', (x, 0, 140), (40, 46, 1.2), PLACA, 0.2)
        box(f'marc{s}{j}', (x, 0, 140), (41, 2, 1.8), ACER, 0)
    xoc(f'ala{s}', (s * 176, 0, 140), (190, 48, 4))
# L'antena i el llum de dalt.
lathe('antena', [(0, 210), (0.8, 210), (0.8, 170), (2, 170), (0, 168)], ACER, segs=6, up=True)
sphere('llum_cim', (0, 0, 211), 2.2, BAB, 2)
lathe('plat', [(0, 0), (14, 4), (16, 6), (15, 6.5), (0, 2)], GRIS, (34, 0, 120), 12, up=True)
box('suport_plat', (28, 0, 118), (14, 3, 3), ACER, 0.2)

# ─── Els dipòsits de mineral, a sota ────────────────────────────────────────────
for k in range(4):
    a = 2 * math.pi * k / 4 + math.pi / 4
    x, y = math.cos(a) * 46, math.sin(a) * 46
    lathe(f'diposit{k}', [(0, -150), (10, -148), (18, -140), (20, -128), (20, -112), (18, -104), (10, -98), (0, -97)],
          ROVELL, (x, y, 0), 12, up=True)
    box(f'abraç{k}', (x * 0.7, y * 0.7, -124), (30, 4, 4), ACER, 0.2, rot=(0, 0, a))
    xoc(f'diposit{k}', (x, y, -124), (40, 40, 54), rot=(0, 0, a))

# ─── El moll: la nau oberta per davant (+Y) ─────────────────────────────────────
X0, X1, Y0, Y1, Z0, Z1, G = -55, 55, 20, 122, -94, -48, 4    # per fora; G, el gruix de les parets
cx, cy, cz = (X0 + X1) / 2, (Y0 + Y1) / 2, (Z0 + Z1) / 2
box('moll_terra', (cx, cy, Z0 + G / 2), (X1 - X0, Y1 - Y0, G), TERRA, 0.4)
box('moll_sostre', (cx, cy, Z1 - G / 2), (X1 - X0, Y1 - Y0, G), CASC, 0.4)
box('moll_paret_e', (X1 - G / 2, cy, cz), (G, Y1 - Y0, Z1 - Z0), CASC, 0.4)
box('moll_paret_b', (X0 + G / 2, cy, cz), (G, Y1 - Y0, Z1 - Z0), CASC, 0.4)
box('moll_fons', (cx, Y0 + G / 2, cz), (X1 - X0, G, Z1 - Z0), FOSC, 0.4)
xoc('moll_terra', (cx, cy, Z0 + G / 2), (X1 - X0, Y1 - Y0, G))
xoc('moll_sostre', (cx, cy, Z1 - G / 2), (X1 - X0, Y1 - Y0, G))
xoc('moll_paret_e', (X1 - G / 2, cy, cz), (G, Y1 - Y0, Z1 - Z0))
xoc('moll_paret_b', (X0 + G / 2, cy, cz), (G, Y1 - Y0, Z1 - Z0))
xoc('moll_fons', (cx, Y0 + G / 2, cz), (X1 - X0, G, Z1 - Z0))
# Per dins: les parets fosques, i llums al sostre.
box('moll_dins_e', (X1 - G - 0.3, cy, cz), (0.5, Y1 - Y0 - 6, Z1 - Z0 - 2 * G), NEGRE, 0)
box('moll_dins_b', (X0 + G + 0.3, cy, cz), (0.5, Y1 - Y0 - 6, Z1 - Z0 - 2 * G), NEGRE, 0)
for k in range(5):
    box(f'moll_llum{k}', (cx, Y0 + 14 + k * 20, Z1 - G - 0.4), (70, 2.4, 0.6), SOSTRE, 0)
# El marc de la boca, amb ratlles de perill.
for k in range(22):
    t = k / 22
    box(f'perill_d{k}', (X0 + (X1 - X0) * (t + 0.5 / 22), Y1 + 0.6, Z1 - 1.2), ((X1 - X0) / 22 - 0.2, 1.2, 2.4),
        AVIS if k % 2 else NEGRE, 0)
    box(f'perill_t{k}', (X0 + (X1 - X0) * (t + 0.5 / 22), Y1 + 0.6, Z0 + 1.2), ((X1 - X0) / 22 - 0.2, 1.2, 2.4),
        AVIS if k % 2 else NEGRE, 0)
for s, m in ((-1, BAB), (1, EST)):
    for k in range(6):
        sphere(f'llum_boca{s}{k}', (s * (X1 - 1), Y1 + 0.8, Z0 + 4 + k * 8), 1.2, m, 1)
# Les tres plataformes, amb el número a terra i un anell de llum menta.
for i, x in enumerate((32, 0, -32)):
    y, z = 64, Z0 + G
    disc(f'pad{i + 1}_base', (x, y, z + 0.15), 10, FOSC, facing='+Z', segs=24)
    lathe(f'pad{i + 1}_anell', [(9.2, 0.25), (10.4, 0.25), (10.4, 0.1), (9.2, 0.1)], JUNTA, (x, y, z), 24, up=True)
    text(f'pad{i + 1}_num', str(i + 1), 9, CREMA, (x, y + 17, z + 0.2), (0, 0, math.pi), depth=0.1)
    marker(f'pad{i + 1}', (x, y, z + 3))
# Unes caixes i un bidó a les vores (per dins).
for k, (x, y) in enumerate(((-46, 34), (-44, 44), (46, 30), (45, 100), (-46, 104))):
    box(f'caixa_moll{k}', (x, y, Z0 + G + 3), (6, 6, 6), (AVIS, ROVELL, GRIS)[k % 3], 0.3)
# Fora, els pals de guia de l'aproximació (vermells a babord, verds a estribord, mirant cap a dins).
for k in range(5):
    y = Y1 + 30 + k * 34
    for s, m in ((-1, BAB), (1, EST)):
        tube(f'guia{s}{k}', [(s * 48, Y1, cz + 30 - k * 0.5), (s * 48, y, cz + 2)], 0.5, ACER)
        sphere(f'guia_llum{s}{k}', (s * 48, y, cz + 2), 2, m, 1)
marker('boca_moll', (0, Y1, cz))
# El nom de l'estació, damunt la boca.
text('nom', 'ROVELL', 14, JUNTA, (0, Y1 + 0.5, Z1 + 10), (math.pi / 2, 0, math.pi), depth=0.6)
# El mateix model és també el Moll 7 de Terra-2: el joc ensenya un rètol o l'altre (`nom` / `nom_moll7`).
text('nom_moll7', 'MOLL 7', 14, JUNTA, (0, Y1 + 0.5, Z1 + 10), (math.pi / 2, 0, math.pi), depth=0.6)
box('retol_fons', (0, Y1 - 1, Z1 + 10), (96, 2, 20), FOSC, 0.3)
# Un tub que lliga el moll amb el pal.
box('coll_moll', (0, 10, -71), (30, 22, 30), GRIS, 0.6)

# ─── L'anunci d'Aire Kessel, al pal (fins i tot aquí): la pluja, a futurs ───────────────────────────
box('anunci', (0, 27, -10), (44, 2, 18), KESSEL, 0.2)
text('anunci_t1', 'AIRE KESSEL', 5, CREMA, (0, 28.3, -6), (math.pi / 2, 0, math.pi), depth=0.2)
text('anunci_t2', 'PLUJA A FUTURS', 3.6, CREMA, (0, 28.3, -14), (math.pi / 2, 0, math.pi), depth=0.2)

finish('estacio', ao_distance=18.0, cam_dir=(1.0, 1.4, 0.5), lens=35)
