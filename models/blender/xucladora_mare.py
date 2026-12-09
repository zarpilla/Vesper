"""La xucladora mare (Kessel S.A.): la que es beu l'aire de la Lluna Tèbia. Vegeu comu.py.

No és una xucladora petita feta gran: és una nau de 260 d'eslora feta per beure. Un buc llarg de vuit cares amb
finestres (hi viu gent), un embut enorme a proa amb costelles i dents, sis dipòsits d'aire als flancs lligats a
l'embut per canonades gruixudes, quatre cries (xucladores petites) enganxades a la panxa, la torre del pont a popa
amb el rètol, i quatre motors. La marca `boca` és d'on surt el raig (el joc l'orienta cap a la lluna).
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comu import begin, bevel, box, disc, finish, lathe, marker, material, paleta, solidify, sphere, text, tube  # noqa: E402

begin('XucladoraMare')
P = paleta()
DRAGA, DRAGA2, FOSC, ACER, VERMELL, ULL, CREMA, FLAMA, TANC = (P[k] for k in ('draga', 'draga2', 'fosc', 'acer', 'vermell', 'ull', 'crema', 'flama', 'tanc'))
AIRE = material('aire_robat', '#bfe6ff', 0.25, 0.1, '#7fc8ff', 0.45)
FAIXA = material('faixa_mare', '#2a0d14', 0.6, 0.3)
ROVELL = material('rovell_mare', '#6a2a1c', 0.9, 0.2)
FINESTRA = material('finestra_mare', '#ff9a7a', 0.4, 0, '#ff5a3a', 2.5)
AVIS = material('avis_mare', '#f6ce46', 0.5)
GOLA = material('llum_gola', '#ff6a4a', 0.5, 0, '#ff3a1a', 2.2)

SZ = 0.78                     # el buc és una mica aixafat
R = 34                        # el radi del buc

# ─── El buc ─────────────────────────────────────────────────────────────────────
prof = [(0, -128), (20, -128), (30, -120), (R, -100), (R, 52), (R - 4, 66), (R - 10, 74), (0, 74)]
buc = lathe('buc', prof, DRAGA, segs=8, scale=(1, 1, SZ))
bevel(buc, 0.4, 30)
for i, y in enumerate((-96, -56, -16, 24, 60)):
    lathe(f'faixa{i}', [(R + 1.2, y - 2.2), (R + 1.2, y + 2.2)], FAIXA, segs=8, scale=(1, 1, SZ))
# Panells i plaques de rovell, a les cares de dalt i dels flancs.
for k in range(8):
    y = -92 + k * 18
    for j, a in enumerate((math.pi / 2, math.pi / 4, 3 * math.pi / 4)):
        x, z = math.cos(a) * R * 0.93, math.sin(a) * R * SZ * 0.93
        box(f'panell{j}{k}', (x, y + (j % 2) * 5, z), (8 if j == 0 else 1.0, 12, 1.0 if j == 0 else 6),
            ROVELL if (k + j) % 3 == 0 else DRAGA2, 0.15, rot=(0, -(a - math.pi / 2), 0))
# Finestres: tres files de llums a cada flanc (hi treballa molta gent).
for k in range(22):
    y = -100 + k * 7
    for s in (-1, 1):
        for f, z in enumerate((-4, 3, 10)):
            if (k + f) % 5 == 3:
                continue
            box(f'fin{s}{f}{k}', (s * (R + 0.4), y, z), (0.5, 3, 1.3), FINESTRA, 0)
# Una quilla a la panxa, amb llums d'avís.
box('quilla', (0, -20, -R * SZ - 2), (6, 150, 6), FAIXA, 0.3)
for k in range(6):
    sphere(f'avis{k}', (0, -86 + k * 26, -R * SZ - 5.4), 1.2, ULL, 1)

# ─── L'embut: enorme, amb costelles, dents i la gola que brilla ─────────────────
embut = lathe('embut', [(24, 70), (34, 84), (50, 102), (66, 118), (74, 128)], FOSC, segs=24)
solidify(embut, 2.2)
lathe('embut_vora', [(72, 127), (79, 129), (79, 133), (72, 133)], VERMELL, segs=24)
lathe('coll', [(R - 6, 64), (R + 2, 66), (R + 2, 74), (R - 6, 76)], DRAGA2, segs=8, scale=(1, 1, SZ))
# Costelles per fora (l'estructura que aguanta l'embut) i anells.
for k in range(12):
    a = 2 * math.pi * k / 12
    pts = [(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((R + 1, 60), (36, 84), (52, 102), (68, 118), (76, 128))]
    tube(f'costella{k}', pts, 1.3, ACER)
for i, (r, y) in enumerate(((44, 94), (60, 111))):
    lathe(f'anell_embut{i}', [(r + 1.5, y - 1.2), (r + 1.5, y + 1.2)], FAIXA, segs=24)
# Ratlles de perill a la vora.
for k in range(24):
    a = 2 * math.pi * (k + 0.5) / 24
    box(f'perill{k}', (math.cos(a) * 80.2, 131, math.sin(a) * 80.2), (6, 3.6, 0.8), AVIS if k % 2 else FAIXA, 0.05,
        rot=(0, -a + math.pi / 2, 0))
# Les dents de dins i la gola.
for k in range(18):
    a = 2 * math.pi * k / 18
    lathe(f'dent{k}', [(2.4, 0), (0, 9)], ACER, (math.cos(a) * 68, 122, math.sin(a) * 68), 5)
lathe('gola_anell', [(14, 72), (22, 74), (22, 78), (14, 78)], FAIXA, segs=16)
disc('gola', (0, 74, 0), 22, GOLA, facing='+Y', segs=16)
# Els ventiladors de la gola: aspes fosques davant la llum.
for k in range(6):
    a = 2 * math.pi * k / 6
    box(f'aspa{k}', (math.cos(a) * 9, 76, math.sin(a) * 9), (16, 0.8, 3.2), FOSC, 0.1, rot=(0, -a, 0))
sphere('eix_gola', (0, 77, 0), 4, ACER, 1)
marker('boca', (0, 110, 0))

# ─── Els dipòsits de l'aire, als flancs, i les canonades fins a l'embut ─────────
for s in (-1, 1):
    for j, y in enumerate((-70, -30, 10)):
        x, z = s * (R + 16), 4
        lathe(f'diposit{s}{j}', [(0, 18), (7, 17), (11, 14), (13, 9), (13, -9), (11, -14), (7, -17), (0, -18)],
              AIRE, (x, y, z), 16)
        for dy in (-10, 0, 10):
            lathe(f'cinxa{s}{j}{dy}', [(13.6, dy - 1), (13.6, dy + 1)], FAIXA, (x, y, z), 16)
        box(f'bressol{s}{j}', (s * (R + 4), y, z), (10, 22, 8), FOSC, 0.3)
        # Un tub de cada dipòsit fins a la canonada mare.
        tube(f'tub_dip{s}{j}', [(x, y + 18, z), (x, y + 22, z + 4), (s * (R + 10), y + 26, 14)], 1.8, ACER)
    # La canonada mare: de l'embut, per sobre els dipòsits, fins a popa.
    tube(f'canonada{s}', [(s * 30, 78, 14), (s * (R + 10), 50, 16), (s * (R + 10), 0, 15), (s * (R + 10), -60, 14),
                          (s * (R + 4), -96, 10)], 3.2, TANC)
    for y in (40, -10, -50):
        lathe(f'brida{s}{y}', [(4.2, -1), (4.2, 1)], FAIXA, (s * (R + 10), y, 15.2), 10)
    # Plataformes d'acoblament per a les guardes, amb llums.
    box(f'moll{s}', (s * (R + 6), -96, -10), (14, 18, 2), FOSC, 0.2)
    for k in range(4):
        box(f'moll_llum{s}{k}', (s * (R + 12.5), -103 + k * 4.5, -9), (0.8, 1.6, 0.8), ULL if k % 2 else CREMA, 0)

# ─── Les cries: xucladores petites enganxades a la panxa ────────────────────────
def cria(name, loc, rot_z):
    x, y, z = loc
    lathe(f'{name}_cos', [(0, -9), (2.6, -9), (3.6, -6), (3.8, 3), (2.8, 6), (0, 6)], DRAGA2, (x, y, z), 7, scale=(1, 1, 0.8))
    e = lathe(f'{name}_embut', [(2.2, 6), (3.6, 8.5), (4.6, 10.2)], FOSC, (x, y, z), 10)
    solidify(e, 0.3)
    lathe(f'{name}_vora', [(4.4, 10), (5, 10.2), (5, 10.6), (4.4, 10.6)], VERMELL, (x, y, z), 10)
    sphere(f'{name}_ull', (x, y + 5.4, z + 2.4), 0.5, ULL, 1)
    for s in (-1, 1):
        lathe(f'{name}_tovera{s}', [(0.8, -9), (1.1, -10.4), (0.7, -10.4)], ACER, (x + s * 1.6, y, z), 8)
    # El braç que l'aguanta a la mare.
    tube(f'{name}_brac', [(x, y - 2, z + 3), (x * 0.8, y - 2, z + 6.5), (x * 0.55, y - 2, -R * SZ + 2)], 0.9, ACER)


for k, (x, y) in enumerate(((-14, -64), (14, -64), (-14, -20), (14, -20))):
    cria(f'cria{k}', (x, y, -R * SZ - 12), 0)

# ─── La torre del pont, a popa, amb el rètol ────────────────────────────────────
TOPZ = R * SZ
box('torre', (0, -92, TOPZ + 14), (22, 26, 28), DRAGA2, 0.5)
box('torre_cap', (0, -88, TOPZ + 30), (28, 20, 6), FOSC, 0.4)
box('pont_finestra', (0, -78, TOPZ + 30), (24, 0.6, 2.4), FINESTRA, 0)
for s in (-1, 1):
    box(f'pont_lateral{s}', (s * 14.2, -88, TOPZ + 30), (0.6, 16, 2.4), FINESTRA, 0)
    text(f'retol{s}', 'KESSEL S.A.', 5.2, CREMA, (s * 11.3, -94, TOPZ + 16), (math.pi / 2, 0, s * math.pi / 2), depth=0.3)
sphere('ull', (0, -77.4, TOPZ + 22), 2.4, ULL, 2)
for i, (x, h) in enumerate(((-7, 22), (4, 30), (9, 16))):
    lathe(f'antena{i}', [(0, h), (0.3, h), (0.3, 0), (0.9, 0), (0, -0.6)], ACER, (x, -96, TOPZ + 33), 6, up=True)
    sphere(f'antena_llum{i}', (x, -96, TOPZ + 33 + h), 0.7, ULL, 1)
# La passarel·la del llom, de la torre a l'embut.
box('llom', (0, -10, TOPZ + 1.5), (6, 140, 3), FAIXA, 0.2)
for k in range(9):
    box(f'llom_llum{k}', (0, -70 + k * 16, TOPZ + 3.2), (1.4, 1.4, 0.6), CREMA if k % 2 else ULL, 0)

# ─── Els motors ─────────────────────────────────────────────────────────────────
for i, (x, z) in enumerate(((-15, 8), (15, 8), (-15, -12), (15, -12))):
    lathe(f'tovera{i}', [(6.5, -122), (8.5, -130), (10, -140), (8.6, -140), (6, -131)], ACER, (x, 0, z), 14)
    lathe(f'tovera_anell{i}', [(9.2, -134), (9.2, -132)], FAIXA, (x, 0, z), 14)
    disc(f'flama{i}', (x, -136, z), 7.4, FLAMA, segs=14)
    marker(f'sortida{i}', (x, -141, z))

finish('xucladora_mare', ao_distance=12.0, cam_dir=(-1.0, 0.9, 0.45), lens=40)
