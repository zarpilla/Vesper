"""La drassana de la Kessel: on la Draga fa i repara les guardes. Vegeu comu.py.

Un túnel llarg (640 m) i tancat, de 60 d'ample i 56 d'alt. Hi ha quatre comportes que el tallen, cadascuna amb una
obertura estreta en un lloc diferent (porta1..4: per on es passa). Entre comporta i comporta, un hangar a la paret,
amb la porta vermella (blanc_hangar1..4: el que es pot destruir). Al fons, abans de sortir, el compressor
(blanc_compressor), una columna de terra a sostre. Marques: entrada i sortida (a fora, a cada boca), i llum* (on el joc
posa llums). Caixes de xoc a totes les parets.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import random  # noqa: E402

from comu import begin, box, finish, group, lathe, marker, material, paleta, sphere, text, tube, xoc  # noqa: E402

begin('Drassana')
P = paleta()
DRAGA, DRAGA2, FOSC, ACER, VERMELL, ULL, CREMA = (P[k] for k in ('draga', 'draga2', 'fosc', 'acer', 'vermell', 'ull', 'crema'))
INTERIOR = material('drassana_interior', '#3a2430', 0.85, 0.2)
TIRA = material('tira_llum', '#ffd9a0', 0.4, 0, '#ffb27a', 2.2)
AVIS = material('avis_draga', '#f6ce46', 0.5)
PORTA = material('porta_hangar', '#5c1c27', 0.6, 0.2)

W, H, T, L = 30, 28, 8, 640          # mig ample, mig alt, gruix de paret, llargada
Y0 = 0

# ─── El túnel: terra, sostre i parets (per seccions, amb costelles) ─────────────
SEG = 80
for k in range(L // SEG):
    y = Y0 + SEG * k + SEG / 2
    mat = DRAGA if k % 2 == 0 else DRAGA2
    box(f'terra{k}', (0, y, -H - T / 2), (2 * W + 2 * T, SEG - 0.4, T), mat, 0.4)
    box(f'sostre{k}', (0, y, H + T / 2), (2 * W + 2 * T, SEG - 0.4, T), mat, 0.4)
    for s in (-1, 1):
        box(f'paret{k}{s}', (s * (W + T / 2), y, 0), (T, SEG - 0.4, 2 * H), mat, 0.4)
        # Les tires de llum de dins (per veure-hi), i les costelles de fora.
        box(f'tira{k}{s}', (s * (W - 0.3), y, -H + 3), (0.6, SEG - 10, 0.8), TIRA, 0)
        box(f'tira_alta{k}{s}', (s * (W - 0.3), y, H - 3), (0.6, SEG - 10, 0.8), TIRA, 0)
        box(f'costella{k}{s}', (s * (W + T + 1.5), Y0 + SEG * k, 0), (3, 4, 2 * H + 2 * T + 4), FOSC, 0.3)
    box(f'costella_dalt{k}', (0, Y0 + SEG * k, H + T + 1.5), (2 * W + 2 * T + 6, 4, 3), FOSC, 0.3)
    box(f'costella_baix{k}', (0, Y0 + SEG * k, -H - T - 1.5), (2 * W + 2 * T + 6, 4, 3), FOSC, 0.3)
xoc('terra', (0, Y0 + L / 2, -H - T / 2), (2 * W + 2 * T, L, T))
xoc('sostre', (0, Y0 + L / 2, H + T / 2), (2 * W + 2 * T, L, T))
for s in (-1, 1):
    xoc(f'paret{s}', (s * (W + T / 2), Y0 + L / 2, 0), (T, L, 2 * H))
# Les boques: un marc vermell i groc.
for nom, y in (('boca_entrada', Y0), ('boca_sortida', Y0 + L)):
    for s in (-1, 1):
        box(f'{nom}_v{s}', (s * (W + 2), y, 0), (4, 3, 2 * H + 4), AVIS, 0.2)
        box(f'{nom}_h{s}', (0, y, s * (H + 2)), (2 * W + 8, 3, 4), AVIS, 0.2)
marker('entrada', (0, Y0 - 90, 0))
marker('sortida', (0, Y0 + L + 120, 0))
text('nom', 'KESSEL S.A. · DRASSANA 2', 9, CREMA, (0, Y0 + L / 2, H + T + 0.4), (0, 0, -math.pi / 2), depth=0.4)

# ─── Per fora: canonades, dipòsits, finestres, grues i llums ────────────────────
random.seed(5)
X, Z = W + T, H + T
for s in (-1, 1):
    for k, z in enumerate((-16, 4, 20)):
        tube(f'canonada{s}{k}', [(s * (X + 4 + k), Y0 + 20, z), (s * (X + 4 + k), Y0 + L - 20, z)], 1.4 - 0.3 * k, ACER if k % 2 else FOSC)
    for k in range(14):
        y = Y0 + 25 + k * 44 + random.random() * 10
        box(f'finestra{s}{k}', (s * (X + 0.2), y, 10 + random.random() * 6), (0.6, 6 + random.random() * 6, 2.2), TIRA, 0)
        box(f'placa{s}{k}', (s * (X + 1.2), y + 12, -8 - random.random() * 10), (2.4, 8 + random.random() * 10, 6 + random.random() * 8), FOSC if k % 3 else DRAGA2, 0.3)
for k, y in enumerate((120, 260, 400)):
    lathe(f'diposit_dalt{k}', [(0, 34), (9, 30), (11, 22), (11, -22), (9, -30), (0, -34)], DRAGA2, (0, Y0 + y, Z + 12), 10)
    for d in (-14, 0, 14):
        lathe(f'cercle_dalt{k}{d}', [(11.4, d + 1.2), (11.4, d - 1.2)], FOSC, (0, Y0 + y + d, Z + 12), 10)
    box(f'bressol{k}', (0, Y0 + y, Z + 1.5), (14, 40, 3), FOSC, 0.3)
for k, y in enumerate((500, 590)):
    box(f'grua_pal{k}', (W - 4, Y0 + y, Z + 22), (4, 4, 44), ACER, 0.3)
    box(f'grua_bras{k}', (W - 26, Y0 + y, Z + 42), (48, 3, 3), ACER, 0.3)
    tube(f'grua_cable{k}', [(W - 46, Y0 + y, Z + 42), (W - 46, Y0 + y, Z + 18)], 0.3, FOSC)
for k in range(8):
    for s in (-1, 1):
        sphere(f'balisa{k}{s}', (s * (X + 1), Y0 + k * 80 + 2, Z + 1), 1.1, ULL, 1)
lathe('antena_drassana', [(0, 40), (0.6, 40), (0.6, 0), (2, 0), (0, -1)], ACER, (-12, Y0 + 60, Z), 6, up=True)
sphere('antena_llum', (-12, Y0 + 60, Z + 41), 1.4, ULL, 1)

# ─── Les comportes: una paret amb una obertura estreta ─────────────────────────
OW, OH = 11, 8                       # mitja obertura
for i, (y, ox, oz) in enumerate(((110, -14, -12), (230, 14, 12), (350, 0, -14), (470, -12, 13))):
    y += Y0
    x0, x1, z0, z1 = ox - OW, ox + OW, oz - OH, oz + OH
    peces = [  # (centre x, centre z, ample, alt): les quatre parts al voltant de l'obertura
        ((-W + x0) / 2, 0, x0 + W, 2 * H),
        ((W + x1) / 2, 0, W - x1, 2 * H),
        (ox, (-H + z0) / 2, x1 - x0, z0 + H),
        (ox, (H + z1) / 2, x1 - x0, H - z1),
    ]
    for j, (cx, cz, dx, dz) in enumerate(peces):
        if dx <= 0.1 or dz <= 0.1:
            continue
        box(f'comporta{i}_{j}', (cx, y, cz), (dx, 5, dz), FOSC if j % 2 else DRAGA2, 0.3)
        xoc(f'comporta{i}_{j}', (cx, y, cz), (dx, 5, dz))
    # El marc de l'obertura, que fa llum (per trobar-la).
    for s in (-1, 1):
        box(f'marc{i}v{s}', (ox + s * (OW + 0.6), y - 2.8, oz), (1.2, 0.8, 2 * OH + 2.4), ULL, 0)
        box(f'marc{i}h{s}', (ox, y - 2.8, oz + s * (OH + 0.6)), (2 * OW + 2.4, 0.8, 1.2), ULL, 0)
    marker(f'porta{i + 1}', (ox, y, oz))
    marker(f'llum{i + 1}', (0, y - 30, 0))

# ─── Els hangars: una porta vermella a la paret (el que es destrueix) ──────────
for i, (y, s) in enumerate(((170, -1), (290, 1), (410, -1), (530, 1))):
    y += Y0
    cx = s * (W - 0.8)
    g = group(f'blanc_hangar{i + 1}', loc=(cx, y, 0))
    box(f'porta_hangar{i + 1}', (0, 0, 0), (1.2, 34, 30), PORTA, 0.2, parent=g)
    for k in range(5):
        box(f'franja_hangar{i + 1}_{k}', (-s * 0.7, -14 + k * 7, 0), (0.3, 2.2, 28), AVIS if k % 2 else FOSC, 0, parent=g)
    box(f'llum_hangar{i + 1}', (-s * 0.8, 0, 16.5), (0.4, 30, 1.2), ULL, 0, parent=g)
    # El marc (quatre barres) i, darrere la porta, el fons de l'hangar: fosc, amb llums de taller (es veu en destruir-la).
    for k, (dy, dz, ly, lz) in enumerate(((0, 16.5, 38, 2), (0, -16.5, 38, 2), (18, 0, 2, 34), (-18, 0, 2, 34))):
        box(f'marc_hangar{i + 1}_{k}', (s * (W - 0.6), y + dy, dz), (1.6, ly, lz), ACER, 0.3)
    box(f'fons_hangar{i + 1}', (s * (W - 0.08), y, 0), (0.12, 34, 30), FOSC, 0)
    for k in range(3):
        box(f'llum_fons{i + 1}_{k}', (s * (W - 0.16), y - 11 + k * 11, 12), (0.1, 6, 1.2), TIRA, 0)
    for k in range(2):
        box(f'bastida{i + 1}_{k}', (s * (W - 0.2), y - 8 + k * 16, -4), (0.2, 1.2, 22), ACER, 0)

# ─── El compressor, al fons ────────────────────────────────────────────────────
yc = Y0 + 595
g = group('blanc_compressor', loc=(0, yc, 0))
lathe('compressor', [(0, H), (7, H), (7, 20), (9, 18), (9, 10), (6, 8), (6, -8), (9, -10), (9, -18), (7, -20), (7, -H), (0, -H)], DRAGA2, segs=12, up=True, parent=g)
for k, z in enumerate((-14, 0, 14)):
    lathe(f'compressor_anell{k}', [(9.6, z + 1.2), (9.6, z - 1.2)], ULL, segs=16, up=True, parent=g)
xoc('compressor', (0, yc, 0), (16, 16, 2 * H))

finish('drassana', ao_distance=6, cam_dir=(-1.0, -0.4, 0.7), lens=35)
