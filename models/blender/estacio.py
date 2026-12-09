"""L'Estació Rovell: l'estació de la Confraria a l'òrbita de Ferrum, on paren els miners. Vegeu comu.py.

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
from comu import begin, bevel, box, xoc, disc, finish, group, join, lathe, marker, material, paleta, sphere, text, tube  # noqa: E402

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
# Una franja de la Confraria (menta), i finestres petites al pal.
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
    # Una carcassa fosca amb la placa de llum una mica enfonsada, i les dues abraçadores que la pengen del sostre.
    yl = Y0 + 14 + k * 20
    box(f'moll_llum_carcassa{k}', (cx, yl, Z1 - G - 0.9), (72, 4.2, 1.4), NEGRE, 0.15)
    box(f'moll_llum{k}', (cx, yl, Z1 - G - 1.65), (70, 2.4, 0.2), SOSTRE, 0)
    for x in (-30, 0, 30):
        box(f'moll_llum_abraç{k}{x}', (cx + x, yl, Z1 - G - 0.9), (1.2, 4.6, 1.8), GRIS, 0.1)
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
# El marc de la boca: un bastidor gruixut que sobresurt, amb les portes del moll plegades a dalt (obertes: el moll
# té camp d'aire) i els pistons que les mouen.
MB = 3.2
for s in (-1, 1):
    box(f'marc_boca{s}', (s * (X1 + MB / 2 - 1), Y1 + 2.4, cz), (MB, 6, Z1 - Z0 + 2 * MB), GRIS, 0.3)
box('marc_boca_d', (cx, Y1 + 2.4, Z1 + MB / 2 - 1), (X1 - X0 + 2 * MB, 6, MB), GRIS, 0.3)
box('marc_boca_t', (cx, Y1 + 2.4, Z0 - MB / 2 + 1), (X1 - X0 + 2 * MB, 6, MB), GRIS, 0.3)
for k in range(7):
    # Les fulles de la porta, plegades com una persiana dins la caixa de dalt.
    box(f'porta_fulla{k}', (cx, Y1 - 3 - k * 1.5, Z1 + 2.6 + (k % 2) * 0.5), (X1 - X0 - 6, 1.2, 4.2), (FOSC, GRIS)[k % 2], 0.1)
box('porta_caixa', (cx, Y1 - 6, Z1 + 5.4), (X1 - X0 + 2, 14, 2.2), CASC, 0.3)
for s in (-1, 1):
    tube(f'piston{s}', [(s * (X1 - 6), Y1 + 3.4, Z1 + 4.4), (s * (X1 - 6), Y1 + 3.4, Z1 - 3.6)], 0.9, ACER)
    box(f'piston_cos{s}', (s * (X1 - 6), Y1 + 3.4, Z1 + 6.2), (2.6, 2.6, 4), FOSC, 0.15)
# Els emissors del camp d'aire, a les dues bandes de la boca (el joc hi posa el camp, que es veu una mica).
for s in (-1, 1):
    for k in range(5):
        box(f'emissor{s}{k}', (s * (X1 - 2.4), Y1 - 0.4, Z0 + 7 + k * 8), (1.2, 1.4, 3.4), JUNTA, 0)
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
# Són boies que suren soles (amb uns propulsors per quedar-se al lloc), i els llums s'encenen en seqüència cap a la
# boca: el material de cada una es diu `guia_seq_<banda><k>` (k = 0, la més propera), i el joc el fa parpellejar.
for k in range(5):
    y = Y1 + 30 + k * 34
    for s, base in ((-1, '#ff4a4a'), (1, '#4aff9a')):
        side = 'b' if s < 0 else 'e'
        llum = material(f'guia_seq_{side}{k}', base, 0.4, 0, base, 3)
        x, z = s * 48, cz + 2
        lathe(f'guia{s}{k}', [(0, -3.2), (1.4, -3.2), (1.9, -2.4), (1.9, 1.6), (1.2, 2.4), (0, 2.4)], GRIS, (x, y, z), 8, up=True)
        lathe(f'guia_franja{s}{k}', [(1.95, -0.6), (1.95, 0.6)], AVIS, (x, y, z), 8, up=True)
        lathe(f'guia_lent{s}{k}', [(0, 0), (1.1, 0), (1.1, 1.2), (0.7, 2), (0, 2.1)], llum, (x, y, z + 2.3), 8, up=True)
        for a in (0, 2 * math.pi / 3, 4 * math.pi / 3):
            box(f'guia_propulsor{s}{k}{a:.1f}', (x + math.cos(a) * 2.2, y + math.sin(a) * 2.2, z - 2.6), (0.8, 0.8, 1.4), FOSC, 0.05)
        disc(f'guia_fletxa{s}{k}', (x - s * 1.95, y, z - 0.6), 0.9, llum, facing='-Y', segs=3)
marker('boca_moll', (0, Y1, cz))

# ─── El moll per dins: que s'entengui que és un moll de càrrega (res al camí de la boca a les plataformes) ─────
XI, YI, ZF, ZC = X1 - G, Y0 + G, Z0 + G, Z1 - G          # les parets de dins, el terra i el sostre
# Les costelles de les parets, amb una tira de llum entre l'una i l'altra, i les canonades de baix.
for k, y in enumerate(range(30, 120, 18)):
    for s in (-1, 1):
        box(f'costella{s}{k}', (s * (XI - 1.4), y, cz), (1.8, 1.8, ZC - ZF), GRIS, 0.2)
        box(f'tira{s}{k}', (s * (XI - 0.9), y + 9, ZC - 6), (0.4, 7, 0.7), SOSTRE, 0)
for s in (-1, 1):
    for j, (z, m) in enumerate(((ZF + 4, ROVELL), (ZF + 6.5, ACER), (ZF + 9, JUNTA))):
        tube(f'canonada{s}{j}', [(s * (XI - 1.2 - j * 0.9), YI + 2, z), (s * (XI - 1.2 - j * 0.9), Y1 - 4, z)], 0.45 - j * 0.1, m)
    # Ratlles de perill al peu de les parets.
    for k in range(12):
        box(f'socol{s}{k}', (s * (XI - 0.7), YI + 4 + k * 8, ZF + 0.8), (0.3, 4, 1.6), AVIS if k % 2 else NEGRE, 0)
# La paret del fons: la finestra del control, a dalt, i un rètol amb el número de cada plataforma. (al mig, el pal de
# l'estació entra 2 m dins del moll: un panell el tapa, i el que hi va al davant)
box('fons_panell', (0, YI + 2.6, cz), (36, 1.2, ZC - ZF), NEGRE, 0.2)
YF = YI + 3.2
box('control_marc', (0, YF + 0.6, ZC - 7), (44, 1.2, 7.4), NEGRE, 0.3)
box('control_rotul_fons', (0, YF + 0.7, ZC - 12.2), (14, 1, 3.4), NEGRE, 0.2)
# La cabina del control sobresurt de la paret: a dins, la llum càlida del fons, les consoles i tres persones (sense
# vidre que les tapi: els muntants del davant fan de finestra).
CY, CZ = YF + 4, ZC - 7
box('control_cabina_terra', (0, CY, CZ - 3.2), (42, 7, 0.8), NEGRE, 0.1)
box('control_cabina_sostre', (0, CY, CZ + 3.2), (42, 7, 0.8), NEGRE, 0.1)
box('control_fons_llum', (0, YF + 1.3, CZ), (42, 0.3, 5.6), FINESTRA, 0)
for x in range(-20, 21, 7):
    box(f'control_muntant{x}', (x, CY + 3.4, CZ), (0.5, 0.5, 6.4), GRIS, 0)
box('control_barana', (0, CY + 3.4, CZ - 1.3), (42, 0.4, 0.4), GRIS, 0)
for k, x in enumerate((-12, -2, 9)):
    # Una persona: el cos, el cap i una console davant amb la pantalla encesa.
    box(f'control_persona{k}', (x, CY - 0.6, CZ - 1.6), (1.1, 0.7, 2.2), FOSC, 0.1, rot=(0, 0, (k - 1) * 0.3))
    sphere(f'control_cap{k}', (x, CY - 0.6, CZ - 0.05), 0.48, NEGRE, 1)
    box(f'control_console{k}', (x, CY + 1.6, CZ - 2.3), (3.2, 1.2, 1.2), GRIS, 0.1)
    box(f'control_pantalla{k}', (x, CY + 1.2, CZ - 1.6), (2.6, 0.2, 1.1), JUNTA, 0)
text('control_rotul', 'CONTROL', 2.2, SOSTRE, (0, YF + 1.4, ZC - 12.2), (math.pi / 2, 0, math.pi), depth=0.1)
for i, x in enumerate((32, 0, -32)):
    # (lluminós sobre negre: la llum del moll toca de ple la paret del fons, i un número crema s'hi perdia)
    yr = YF if x == 0 else YI
    box(f'retol_pad{i + 1}', (x, yr + 0.7, ZF + 16), (12, 1, 12), NEGRE, 0.3)
    for dx, dz, w, h in ((0, 5.6, 12, 0.6), (0, -5.6, 12, 0.6), (5.6, 0, 0.6, 12), (-5.6, 0, 0.6, 12)):
        box(f'retol_pad{i + 1}_{dx}_{dz}', (x + dx, yr + 1.3, ZF + 16 + dz), (w, 0.3, h), JUNTA, 0)
    text(f'retol_pad{i + 1}_num', str(i + 1), 8, SOSTRE, (x, yr + 1.4, ZF + 16), (math.pi / 2, 0, math.pi), depth=0.15)
    # Llums al voltant de l'anell de cada plataforma, i la línia de guia des de la boca (a terra, a ratlles).
    y = 64
    for k in range(10):
        a = 2 * math.pi * k / 10
        sphere(f'pad{i + 1}_llum{k}', (x + math.cos(a) * 11.4, y + math.sin(a) * 11.4, ZF + 0.3), 0.45, JUNTA if k % 2 else SOSTRE, 1)
    for k in range(8):
        box(f'pad{i + 1}_guia{k}', (x, y + 14 + k * 5.4, ZF + 0.06), (1.2, 3.2, 0.12), AVIS, 0)
    # Un braç de càrrega darrere de cada plataforma (la base, dos trams i la pinça), plegat cap a la nau.
    bx, by = x + (6 if x <= 0 else -6), 42
    lathe(f'braç{i + 1}_base', [(0, 1.6), (2.0, 1.6), (2.4, 0), (0, 0)], FOSC, (bx, by, ZF), 12, up=True)
    box(f'braç{i + 1}_a', (bx, by + 1.6, ZF + 5.2), (1.2, 1.2, 8.4), AVIS, 0.15, rot=(-0.4, 0, 0))
    box(f'braç{i + 1}_b', (bx, by + 5.6, ZF + 8.6), (1.0, 7.0, 1.0), AVIS, 0.15, rot=(-0.35, 0, 0))
    box(f'braç{i + 1}_pinça', (bx, by + 8.8, ZF + 7.2), (2.2, 0.8, 2.0), FOSC, 0.1)
# La grua pont: dos carrils al sostre, el pont, el carro i un contenidor penjat al racó (lluny del camí).
for s in (-1, 1):
    box(f'grua_carril{s}', (s * (XI - 5), (YI + Y1) / 2, ZC - 2), (1.6, Y1 - YI - 6, 1.6), FOSC, 0.1)
box('grua_pont', (0, 34, ZC - 3.4), (2 * XI - 8, 2.4, 2.2), AVIS, 0.15)
box('grua_carro', (-38, 34, ZC - 5), (5, 4, 2.4), FOSC, 0.15)
tube('grua_cable', [(-38, 34, ZC - 6), (-38, 34, ZC - 14)], 0.15, NEGRE)
box('grua_contenidor', (-38, 34, ZC - 17), (5, 11, 5), ROVELL, 0.2)
box('grua_contenidor_franja', (-38, 34, ZC - 17), (5.2, 2, 5.2), AVIS, 0.1)
# Dos drons de càrrega, quiets a l'aire, a les vores (el cos, quatre rotors i un llum).
for k, (x, y, z) in enumerate(((44, 46, ZF + 9), (-44, 94, ZF + 12))):
    box(f'dron{k}', (x, y, z), (2.6, 2.6, 0.9), GRIS, 0.15)
    sphere(f'dron{k}_llum', (x, y, z - 0.6), 0.4, JUNTA, 1)
    for dx, dy in ((1.8, 1.8), (-1.8, 1.8), (1.8, -1.8), (-1.8, -1.8)):
        disc(f'dron{k}_rotor{dx}{dy}', (x + dx, y + dy, z + 0.5), 1.1, FOSC, facing='+Z', segs=10)
    box(f'dron{k}_caixa', (x, y, z - 2.2), (1.8, 1.8, 1.8), ROVELL if k else AVIS, 0.1)
# Més càrrega a les vores: piles de contenidors, bidons i un carretó.
for k, (x, y, w, d, h, m) in enumerate(((-45, 72, 6, 12, 5, ROVELL), (-45, 72, 6, 10, 4.4, GRIS), (45, 80, 6, 12, 5, GRIS),
                                         (45, 112, 6, 8, 5, AVIS), (-45, 30, 6, 6, 6, GRIS))):
    z = ZF + h / 2 + (5 if k == 1 else 0)
    box(f'contenidor{k}', (x, y, z), (w, d, h), m, 0.2)
for k in range(6):
    x, y = 46 - (k % 2) * 2.4, 56 + (k // 2) * 2.4
    lathe(f'bido{k}', [(0, 3), (1.0, 3), (1.1, 2.8), (1.1, 0.2), (1.0, 0), (0, 0)], (JUNTA, ROVELL, ACER)[k % 3], (x, y, ZF), 10, up=True)
# Etiquetes de càrrega: franges i lletres (de la Confraria, i d'aigua per a les estacions de la Lluna Tèbia).
for k, (x, y, w, d, h, lab) in enumerate(((-45, 72, 6, 12, 5, 'AIGUA'), (45, 80, 6, 12, 5, 'PECES'), (45, 112, 6, 8, 5, 'FRÀGIL'))):
    z = ZF + h / 2
    sx = 1 if x < 0 else -1
    box(f'etiqueta_fons{k}', (x + sx * (w / 2 + 0.05), y, z), (0.1, d * 0.7, 1.8), CREMA, 0)
    text(f'etiqueta{k}', lab, 1.1, NEGRE, (x + sx * (w / 2 + 0.12), y, z), (math.pi / 2, 0, sx * math.pi / 2), depth=0.02)
    for dy in (-d / 2 + 0.6, d / 2 - 0.6):
        box(f'contenidor_cantell{k}{dy}', (x, y + dy, z), (w + 0.1, 0.5, h + 0.1), FOSC, 0)
box('carreto', (-22, 40, ZF + 1), (4, 6, 1.4), AVIS, 0.15)
box('carreto_carrega', (-22, 40, ZF + 2.6), (3.4, 4, 1.8), GRIS, 0.15)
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

# Les peces petites que van juntes, d'una sola peça (per material).
join(['guia', 'moll_llum', 'emissor', 'porta_fulla', 'piston', 'control_', 'contenidor_cantell', 'etiqueta', 'fin_pal',
      'fin_anell', 'perill_', 'llum_boca', 'socol', 'costella', 'tira', 'pad1_llum', 'pad2_llum', 'pad3_llum', 'pad1_guia',
      'pad2_guia', 'pad3_guia', 'retol_pad', 'canonada', 'bido', 'braç', 'grua_', 'marc_boca'])

finish('estacio', ao_distance=18.0, cam_dir=(1.0, 1.4, 0.5), lens=35)
