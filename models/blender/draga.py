"""La Draga: la nau gegant de la Kessel S.A., la que xucla l'aire de les llunes. Vegeu comu.py.

Un buc llarg de sis cares (480 d'eslora), la boca enorme a proa, vuit dipòsits amb l'aire robat al llom (cadascun amb
la seva vàlvula: valvula1..8), la torre del pont a popa amb el rètol, quatre motors, i a babord l'hangar on viuen les
guardes: una nau oberta pel costat, amb la vàlvula mestra al fons i una plataforma a terra (pad_hangar). Caixes i
esferes de xoc (col_*, colesf_*) perquè es pugui volar arran i entrar a l'hangar.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comu import begin, bevel, box, carve, cutter, disc, finish, lathe, marker, material, paleta, solidify, sphere, text, tube, xoc, xocesf  # noqa: E402

begin('Draga')
P = paleta()
DRAGA, DRAGA2, FOSC, ACER, VERMELL, ULL, CREMA, FLAMA = (P[k] for k in ('draga', 'draga2', 'fosc', 'acer', 'vermell', 'ull', 'crema', 'flama'))
AIRE = material('aire_robat', '#bfe6ff', 0.25, 0.1, '#7fc8ff', 0.5)
FAIXA = material('faixa_draga', '#2a0d14', 0.6, 0.3)
ROVELL = material('rovell_draga', '#6a2a1c', 0.9, 0.2)
FINESTRA = material('finestra_draga', '#ff9a7a', 0.4, 0, '#ff5a3a', 2.5)
HANGAR = material('hangar_draga', '#1a1018', 0.8, 0.2)
LLUM_H = material('llum_hangar', '#ffd0c0', 0.4, 0, '#ff8a6a', 3)
AVIS = material('avis_draga', '#f6ce46', 0.5)
VALV = material('valvula', '#ffd166', 0.4, 0.2, '#ffb020', 0.6)

# ─── El buc ─────────────────────────────────────────────────────────────────────
SZ = 0.72                     # el buc és aixafat: l'alçada és un 72 % de l'amplada
prof = [(0, -246), (34, -246), (52, -232), (62, -200), (64, -120), (64, 120), (58, 160), (50, 190), (44, 204), (0, 204)]
buc = lathe('buc', prof, DRAGA, segs=6, scale=(1, 1, SZ), rot=(0, 0, 0))
# L'hangar de babord: un forat al costat.
HX0, HX1, HY0, HY1, HZ0, HZ1 = -70, -18, -70, 50, -26, 18
carve(buc, [cutter(((HX0 + HX1) / 2, (HY0 + HY1) / 2, (HZ0 + HZ1) / 2), (HX1 - HX0, HY1 - HY0, HZ1 - HZ0))])
bevel(buc, 0.6, 30)
# Les faixes fosques del buc.
for i, y in enumerate((-180, -110, 80, 150)):
    lathe(f'faixa{i}', [(65.5, y - 3), (65.5, y + 3)], FAIXA, segs=6, scale=(1, 1, SZ))
# Plaques de rovell i panells, als flancs.
for k in range(10):
    y = -200 + k * 38
    for s in (-1, 1):
        if s < 0 and HY0 - 10 < y < HY1 + 10:
            continue
        box(f'panell{s}{k}', (s * 63, y, -8 + (k % 3) * 9), (1.2, 24, 8), ROVELL if k % 3 == 0 else DRAGA2, 0.2)
# Finestres: dues files de llums vermelles als flancs.
for k in range(30):
    y = -220 + k * 14
    for s in (-1, 1):
        if s < 0 and HY0 - 6 < y < HY1 + 6:
            continue
        box(f'fin{s}{k}', (s * 63.6, y, 22), (0.6, 4, 1.6), FINESTRA, 0)

# ─── La boca de proa ────────────────────────────────────────────────────────────
boca = lathe('boca', [(40, 200), (52, 222), (66, 244), (74, 256)], FOSC, segs=16)
solidify(boca, 3)
lathe('boca_vora', [(72, 254), (78, 257), (78, 261), (72, 261)], VERMELL, segs=16)
disc('gola', (0, 202, 0), 40, VERMELL, facing='+Y', segs=16)
for k in range(16):
    a = 2 * math.pi * k / 16
    lathe(f'dent{k}', [(3.6, 0), (0, 14)], ACER, (math.cos(a) * 64, 246, math.sin(a) * 64), 5)
marker('boca', (0, 230, 0))
for k in range(8):
    a = 2 * math.pi * (k + 0.5) / 8
    xoc(f'boca{k}', (math.cos(a) * 60, 230, math.sin(a) * 60), (52, 60, 14), rot=(0, -a, 0))

# ─── Els dipòsits de l'aire robat, al llom ──────────────────────────────────────
TOP = 64 * SZ * math.sin(math.pi / 3)          # l'alçada del llom (la cara de dalt de l'hexàgon)
n = 0
for j, y in enumerate((-150, -80, -10, 60)):
    for s in (-1, 1):
        n += 1
        x, z, r = s * 30, TOP + 16, 24
        sphere(f'diposit{n}', (x, y, z), r, AIRE, 3)
        lathe(f'cinxa{n}', [(r * 1.02, -2.4), (r * 1.02, 2.4)], FAIXA, (x, y, z), 20, up=True)
        lathe(f'cinxa_v{n}', [(r * 1.02, -2), (r * 1.02, 2)], FAIXA, (x, y, z), 20)
        box(f'bressol{n}', (x, y, TOP + 2), (30, 30, 8), FOSC, 0.4)
        # La vàlvula, a la banda de fora: una roda groga damunt un tub.
        vx = x + s * (r + 3)
        tube(f'tub_valv{n}', [(x + s * r * 0.8, y, z - 6), (vx, y, z - 4)], 1.6, ACER)
        lathe(f'roda{n}', [(4.2, -0.6), (5, -0.6), (5, 0.6), (4.2, 0.6)], VALV, (vx + s * 1.4, y, z - 4), 12,
              rot=(0, 0, math.pi / 2))
        for q in range(3):
            box(f'radi_roda{n}{q}', (vx + s * 1.4, y, z - 4), (0.8, 8.6, 0.8), VALV, 0, rot=(q * math.pi / 3, 0, 0))
        marker(f'valvula{n}', (vx + s * 6, y, z - 4))
        xocesf(f'diposit{n}', (x, y, z), r)
    # Un passadís entre els dipòsits, amb una canonada.
tube('canonada_llom', [(0, -200, TOP + 4), (0, 100, TOP + 4)], 3.4, ACER)

# ─── La torre del pont, a popa, amb el rètol ────────────────────────────────────
box('torre', (0, -205, TOP + 34), (44, 46, 68), DRAGA2, 1.2)
box('torre_pont', (0, -196, TOP + 70), (58, 34, 16), DRAGA, 1.0)
box('torre_fin', (0, -178.8, TOP + 71), (50, 0.8, 5), FINESTRA, 0)
for s in (-1, 1):
    text(f'kessel{s}', 'KESSEL', 11, CREMA, (s * 22.6, -205, TOP + 40), (math.pi / 2, 0, s * math.pi / 2), depth=0.5)
lathe('pal_torre', [(0, 40), (0.8, 40), (0.8, 0), (2, 0), (0, -1)], ACER, (0, -210, TOP + 78), 6, up=True)
sphere('llum_torre', (0, -210, TOP + 119), 2.4, ULL, 2)
xoc('torre', (0, -205, TOP + 34), (44, 46, 68))
xoc('torre_pont', (0, -196, TOP + 70), (58, 34, 16))

# ─── Els motors ─────────────────────────────────────────────────────────────────
for i, (x, z) in enumerate(((-30, -14), (30, -14), (-14, 18), (14, 18))):
    lathe(f'tovera{i}', [(12, -244), (16, -256), (19, -268), (15, -268), (11, -258)], ACER, (x, 0, z), 12)
    disc(f'flama{i}', (x, -262, z), 13, FLAMA, segs=12)
    marker(f'sortida{i}', (x, -270, z))

# ─── L'hangar de babord ─────────────────────────────────────────────────────────
G = 2.0
cx, cy, cz = (HX0 + HX1) / 2, (HY0 + HY1) / 2, (HZ0 + HZ1) / 2
box('h_terra', (cx - 4, cy, HZ0 + G / 2), (HX1 - HX0 + 8, HY1 - HY0, G), HANGAR, 0.2)
box('h_sostre', (cx - 4, cy, HZ1 - G / 2), (HX1 - HX0 + 8, HY1 - HY0, G), HANGAR, 0.2)
box('h_fons', (HX1 - G / 2, cy, cz), (G, HY1 - HY0, HZ1 - HZ0), HANGAR, 0.2)
box('h_proa', (cx - 4, HY1 - G / 2, cz), (HX1 - HX0 + 8, G, HZ1 - HZ0), HANGAR, 0.2)
box('h_popa', (cx - 4, HY0 + G / 2, cz), (HX1 - HX0 + 8, G, HZ1 - HZ0), HANGAR, 0.2)
for k in range(5):
    box(f'h_llum{k}', (cx, HY0 + 12 + k * 24, HZ1 - G - 0.3), (36, 3, 0.5), LLUM_H, 0)
# Les guardes, aparcades en fila (unes falques fosques), i les ratlles del terra.
for k in range(5):
    y = HY0 + 14 + k * 12
    box(f'h_ratlla{k}', (cx + 8, y, HZ0 + G + 0.1), (14, 0.8, 0.2), AVIS, 0)
# La vàlvula mestra: una roda grossa al fons, damunt d'un tub que puja cap als dipòsits.
tube('mestra_tub', [(HX1 - G, -6, HZ0 + 10), (HX1 - G - 2, -6, HZ1 - 6), (HX1 + 20, -6, TOP)], 3, ACER)
lathe('mestra_roda', [(7, -1), (8.4, -1), (8.4, 1), (7, 1)], VALV, (HX1 - G - 3, -6, HZ0 + 14), 16, rot=(0, 0, math.pi / 2))
for q in range(4):
    box(f'mestra_radi{q}', (HX1 - G - 3, -6, HZ0 + 14), (1, 15, 1), VALV, 0, rot=(q * math.pi / 4, 0, 0))
marker('valvula_mestra', (HX1 - 14, -6, HZ0 + 12))
disc('pad_hangar_base', (HX1 - 18, -30, HZ0 + G + 0.15), 8, FOSC, facing='+Z', segs=20)
lathe('pad_hangar_anell', [(7.2, 0.25), (8.2, 0.25), (8.2, 0.1), (7.2, 0.1)], VERMELL, (HX1 - 18, -30, HZ0 + G), 20, up=True)
marker('pad_hangar', (HX1 - 18, -30, HZ0 + G + 3))
# Les vores de la boca de l'hangar, amb llums.
for k in range(8):
    y = HY0 + 6 + k * (HY1 - HY0 - 12) / 7
    sphere(f'h_boca_d{k}', (HX0 + 2, y, HZ1 + 1), 1.2, ULL, 1)
    sphere(f'h_boca_t{k}', (HX0 + 2, y, HZ0 - 1), 1.2, ULL, 1)
marker('hangar', (HX0 - 30, cy, cz))

# ─── Les caixes de xoc del buc (sense tapar l'hangar) ───────────────────────────
H = 64 * SZ * math.sin(math.pi / 3) - 2
xoc('buc_estribord', (23, -21, 0), (82, 450, 2 * H))
xoc('buc_popa_b', (-41, (-240 + HY0) / 2, 0), (46, HY0 + 240, 2 * H))
xoc('buc_proa_b', (-41, (HY1 + 198) / 2, 0), (46, 198 - HY1, 2 * H))
xoc('buc_dalt_b', (-41, cy, (HZ1 + H) / 2), (46, HY1 - HY0, H - HZ1))
xoc('buc_baix_b', (-41, cy, (HZ0 - H) / 2), (46, HY1 - HY0, H + HZ0))
xoc('h_fons', (HX1 - G / 2 + 1, cy, cz), (G + 2, HY1 - HY0, HZ1 - HZ0))

finish('draga', ao_distance=30.0, cam_dir=(-1.2, 0.9, 0.6), lens=35)
