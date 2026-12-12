"""El Rorqual: el cap del tren de contenidors de la Confraria. Vegeu comu.py.

La Vet el va refer a partir d'un buc vell que va trobar en un cementiri de naus: per això el casc verd blavós,
descolorit, està ple de pedaços nous de colors diferents (oliva, verd nou, imprimació grisa, crema) i té regalims de
rovell. Baix, ample i llarg, com una locomotora o una balena (té els plecs de la gola sota la panxa): el finestral del
pont a proa, un bloc de motors gros a popa amb quatre motors (sortida_*), el torn del cable al llom de popa i el ganxo
d'arrossegament on s'enganxa el primer contenidor (la marca `enganx`), els llums de navegació i el nom RORQUAL als dos
costats. Sense armes. Fa 31 d'eslora (amb el ganxo).
"""
import math
import os
import random
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import greebles, loft, mida, rod  # noqa: E402
from comu import begin, box, disc, finish, lathe, make, marker, material, paleta, prism, sphere, text, tube, xoc  # noqa: E402

begin('Rorqual')
P = paleta()
CASC = material('rorqual_casc', '#4a7363', 0.78, 0.12)       # el buc vell, verd blavós i descolorit
CASC2 = material('rorqual_casc_fosc', '#34544a', 0.8, 0.12)
OLIVA = material('pedas_oliva', '#5f7f36', 0.7, 0.15)       # els pedaços de la Vet
VERDNOU = material('pedas_verd', '#2f8475', 0.55, 0.2)
PRIMER = material('pedas_imprimacio', '#8b8676', 0.85, 0.1)
CREMA = material('crema_tanc', '#cec6a4', 0.55)
TARONJA = material('taronja', '#e67a28', 0.6)
FERRO = material('ferro', '#4c423c', 0.7, 0.4)
ROVELL = material('rovell', '#80401f', 0.9)
REGALIM = material('regalim', '#5a3424', 0.95)
RATLLES = material('ratlles', '#f6ce46', 0.6)
NEGRE = material('negre_popa', '#1c1a18', 0.7)
CABLE = material('cable', '#2a2622', 0.6, 0.5)
FINESTRA = material('finestra', '#ffd282', 0.4, 0, '#ffc070', 2.5)
VIDRE = material('vidre_pont', '#10333a', 0.06, 0.3, '#2a9f86', 0.6)
FLAMA = material('flama_cant', '#e07038', 0.5, 0, '#ff7a38', 1.6)
BLANC = material('llum_popa', '#ffffff', 0.4, 0, '#fff4e0', 4)
AMBRE = material('llum_ambre', '#ffb040', 0.4, 0, '#ff9a20', 4)
VERMELL, VERD, FOSC, ACER = P['babord'], P['estribord'], P['fosc'], P['acer']
R = random.Random(7)

# ─── El buc: seccions (y, ample, alt, z), de popa a proa ───────────────────────
SECS = [(-13.0, 8.6, 5.2, 0.2), (-6.0, 8.8, 5.4, 0.2), (4.0, 8.6, 5.2, 0.1), (9.0, 8.0, 4.8, 0.0),
        (12.0, 6.8, 3.8, -0.3), (14.0, 5.0, 2.6, -0.6), (15.0, 3.0, 1.4, -0.8)]
CH = 1.5                                       # el xamfrà dels cantons del buc


def sec(y):
    """L'ample, l'alt i la z del buc a l'alçada `y` (interpolant les seccions)."""
    for (y0, *a), (y1, *b) in zip(SECS, SECS[1:]):
        if y0 <= y <= y1:
            t = (y - y0) / (y1 - y0)
            return [u + (v - u) * t for u, v in zip(a, b)]
    return SECS[0][1:] if y < SECS[0][0] else SECS[-1][1:]


def costat(y, s, dx=0.0):
    """La x de la cara del costat (s = 1 estribord, -1 babord)."""
    return s * (sec(y)[0] / 2 + dx)


def llom(y, dz=0.0):
    w, h, z = sec(y)
    return z + h / 2 + dz


loft('buc', SECS, CASC, chamfer=CH, bev=0.08)
# Les juntes de les planxes velles: anells una mica més foscos.
for i, y in enumerate((-9.0, -3.0, 3.0, 8.0)):
    w, h, z = sec(y)
    loft(f'junta{i}', [(y - 0.12, w + 0.08, h + 0.08, z), (y + 0.12, w + 0.08, h + 0.08, z)], CASC2, chamfer=CH, bev=0)

# ─── Els pedaços de la Vet: planxes noves, de colors diferents, als costats i al llom ────
for s in (-1, 1):
    for k, (y, z, ln, hh, m) in enumerate(((-10.5, 0.4, 3.2, 1.7, OLIVA), (-5.8, -0.6, 2.4, 1.2, PRIMER),
                                           (-1.0 + s * 0.8, 0.6, 2.8, 1.4, VERDNOU), (5.6, -0.3, 2.0, 1.8, PRIMER),
                                           (1.8 - s * 1.5, -0.5, 1.6, 0.8, ROVELL))):
        box(f'pedas_{s}{k}', (costat(y, s, 0.04), y, z), (0.1, ln, hh), m, 0.03)
        # Els reblons del pedaç (quatre caps a cada cantó).
        for c, (dy, dz) in enumerate(((-1, -1), (-1, 1), (1, -1), (1, 1))):
            sphere(f'rebla_{s}{k}{c}', (costat(y, s, 0.1), y + dy * (ln / 2 - 0.15), z + dz * (hh / 2 - 0.15)), 0.06, FERRO, 0)
for k, (x, y, ln, w, m) in enumerate(((-1.4, -8.0, 3.0, 2.2, VERDNOU), (1.2, -2.5, 2.4, 1.6, OLIVA),
                                      (-0.6, 3.6, 2.6, 2.4, PRIMER), (1.6, 6.8, 1.4, 1.2, CREMA))):
    box(f'pedas_llom{k}', (x, y, llom(y, 0.04)), (w, ln, 0.1), m, 0.03)

# La franja taronja de seguretat i el nom, als dos costats.
for s in (-1, 1):
    box(f'franja_{s}', (costat(-3.5, s, 0.06), -3.5, -0.55), (0.08, 17.0, 0.34), TARONJA, 0.02)
    box(f'franja2_{s}', (costat(-3.5, s, 0.06), -3.5, -0.9), (0.08, 15.0, 0.14), TARONJA, 0.01)
    text(f'nom_{s}', 'RORQUAL', 1.5, CREMA, (costat(-2.0, s, 0.12), -2.0, 0.55), (math.pi / 2, 0, s * math.pi / 2), depth=0.04)
    text(f'matricula_{s}', 'T2-0912', 0.55, CREMA, (costat(-9.0, s, 0.12), -9.0, -0.9), (math.pi / 2, 0, s * math.pi / 2), depth=0.03)
    # Ulls de bou, una fila a proa.
    for k, y in enumerate((5.0, 6.2, 7.4)):
        sphere(f'ull_{s}{k}', (costat(y, s, 0.02), y, 0.9), 0.22, FOSC, 1)

# Regalims de rovell, que baixen de les juntes i dels pedaços.
for i in range(14):
    y, s = -12 + R.random() * 20, R.choice((-1, 1))
    z = -0.2 + R.random() * 1.2
    tube(f'rovell{i}', [(costat(y, s, 0.03), y, z), (costat(y, s, 0.03), y + 0.15, z - 0.5 - R.random() * 0.5)], 0.045, REGALIM)

# Els plecs de la gola, sota la panxa (de balena de debò).
for k in range(9):
    x = -2.4 + k * 0.6
    box(f'plec{k}', (x, 3.5, sec(3.5)[2] - sec(3.5)[1] / 2 - 0.02), (0.14, 11.0, 0.12), CASC2, 0.02)

# ─── El pont, a proa: una cabina baixa damunt del buc, amb el finestral inclinat ───
ZC = llom(5.0)
loft('cabina', [(4.6, 5.6, 2.2, ZC + 0.4), (8.4, 5.4, 2.2, ZC + 0.4), (10.6, 4.4, 0.5, ZC - 0.35)], CASC2, chamfer=0.6, bev=0.05)
TILT = -math.atan2(1.6, 2.2)
for k, x in enumerate((-1.65, -0.55, 0.55, 1.65)):
    box(f'finestra{k}', (x, 9.5, ZC + 0.74), (0.92, 2.1, 0.1), VIDRE, 0.02, rot=(TILT, 0, 0))
box('pont_marc', (0, 9.5, ZC + 0.68), (4.6, 2.6, 0.08), FERRO, 0.02, rot=(TILT, 0, 0))
for s in (-1, 1):
    for k, y in enumerate((5.6, 6.8, 8.0)):
        box(f'finestra_lat_{s}{k}', (s * 2.72, y, ZC + 0.75), (0.1, 0.8, 0.55), FINESTRA, 0.02)
    # Les finestres de baix, als costats del morro.
    for k, y in enumerate((10.2, 11.2)):
        box(f'finestra_baix_{s}{k}', (costat(y, s, -0.03), y, 0.9), (0.1, 0.7, 0.45), FINESTRA, 0.02)
# L'aleta dorsal, petita i enrere, com la d'un rorqual.
make('aleta_dorsal', prism([(-11.6, 0), (-8.4, 0), (-10.2, 1.5), (-11.0, 1.5)], 0, 0.36, plane='YZ'), [CASC2]).location = (0, 0, llom(-10.0) - 0.05)
box('aleta_franja', (0, -10.4, llom(-10.0) + 1.0), (0.4, 1.0, 0.3), TARONJA, 0.02)
# Una visera damunt del finestral i el far de proa.
box('visera', (0, 8.5, ZC + 1.56), (5.2, 0.6, 0.14), FERRO, 0.03, rot=(-0.2, 0, 0))
lathe('far_proa', [(0, 0), (0.35, 0), (0.42, 0.25), (0, 0.25)], CREMA, (0, 14.95, -0.8), 10)

# ─── El llom: caixes, radiadors, el pal i el llum giratori ────────────────────
greebles('llom', R, -2.4, 2.4, -12.0, 6.0, llom(-3.0) - 0.02, 16, dict(P, casc=PRIMER, acer=ACER), h=0.32)
for k in range(6):
    box(f'radiador{k}', (0, -7.0 + k * 0.5, llom(-7.0, 0.35)), (3.4, 0.12, 0.7), FERRO, 0.01)
box('radiador_base', (0, -5.8, llom(-5.8, 0.06)), (3.6, 3.2, 0.14), CASC2, 0.03)
lathe('pal', [(0, 2.6), (0.08, 2.6), (0.08, 0), (0.22, 0), (0.22, -0.2), (0, -0.2)], FERRO, (1.6, 6.0, ZC + 1.5), 6, up=True)
sphere('llum_ambre', (1.6, 6.0, ZC + 4.25), 0.22, AMBRE, 1)
lathe('antena', [(0, 1.8), (0.03, 1.8), (0.05, 0)], ACER, (-1.5, 5.4, ZC + 1.5), 5, up=True)

# ─── El bloc de motors, a popa ────────────────────────────────────────────────
YB = -17.0
loft('bloc', [(YB, 9.8, 6.0, 0.2), (-12.0, 9.8, 6.0, 0.2), (-11.0, 8.9, 5.5, 0.2)], FERRO, chamfer=1.2, bev=0.08)
box('bloc_franja', (0, -13.6, 0.2), (9.95, 0.5, 6.1), TARONJA, 0.04)
for s in (-1, 1):
    # Les aletes dels radiadors als costats del bloc, i els llums de posició (vermell a babord, verd a estribord).
    for k in range(5):
        box(f'aleta_{s}{k}', (s * 5.25, -16.3 + k * 0.7, 0.2), (0.7, 0.14, 3.4), FERRO, 0.01)
    box(f'aleta_suport_{s}', (s * 5.0, -14.9, 0.2), (0.3, 3.4, 3.6), CASC2, 0.03)
    sphere(f'llum_{s}', (s * 5.7, -13.0, 1.6), 0.26, VERD if s > 0 else VERMELL, 1)
# Quatre motors, dos i dos.
for i, (x, z) in enumerate(((-2.9, 1.5), (2.9, 1.5), (-2.9, -1.2), (2.9, -1.2))):
    r = 1.0
    lathe(f'motor{i}', [(0, 0.3), (r, 0.3), (r, -1.0), (r * 1.2, -1.7), (r * 1.3, -2.3), (r * 1.08, -2.3), (r * 0.85, -1.6)],
          FERRO, (x, YB, z), 14)
    lathe(f'motor_anell{i}', [(r * 1.06, -0.25), (r * 1.06, -0.75)], TARONJA, (x, YB, z), 14)
    disc(f'flama{i}', (x, YB - 2.1, z), r * 1.0, FLAMA, segs=14)
    marker(f'sortida_{i}', (x, YB - 2.7, z))
# Ratlles d'avís a la cara de popa, al mig.
for k in range(5):
    box(f'avis_popa{k}', (-1.0 + k * 0.5, YB - 0.04, 2.6), (0.25, 0.08, 0.6), RATLLES if k % 2 == 0 else NEGRE, 0.01)

# ─── El torn i el ganxo d'arrossegament ───────────────────────────────────────
ZT = llom(-14.0) + 0.3                         # el torn, al llom del bloc de motors
for s in (-1, 1):
    box(f'torn_suport_{s}', (s * 1.75, -14.6, ZT + 0.5), (0.35, 1.6, 1.8), FERRO, 0.04)
    lathe(f'torn_vora_{s}', [(0, -0.1), (0.95, -0.1), (0.95, 0.1), (0, 0.1)], RATLLES, (s * 1.45, -14.6, ZT + 0.9), 14,
          rot=(0, 0, math.pi / 2))
lathe('torn', [(0.75, -1.4), (0.75, 1.4)], CABLE, (0, -14.6, ZT + 0.9), 14, rot=(0, 0, math.pi / 2))
for k in range(6):
    lathe(f'torn_espira{k}', [(0.78, -0.08), (0.8, 0), (0.78, 0.08)], FERRO, (-1.1 + k * 0.44, -14.6, ZT + 0.9), 10,
          rot=(0, 0, math.pi / 2))
# La politja a dalt de la popa, la barra del ganxo (amb el seu bastidor) i el cable que hi baixa.
lathe('politja', [(0, -0.25), (0.5, -0.25), (0.5, 0.25), (0, 0.25)], RATLLES, (0, YB - 0.4, 2.9), 12, rot=(0, 0, math.pi / 2))
box('politja_suport', (0, YB - 0.1, 2.6), (0.7, 0.8, 0.5), FERRO, 0.03)
ZG = 0.15                                      # l'alçada del ganxo: al mig dels quatre motors
box('barra', (0, YB - 1.3, ZG), (0.9, 2.8, 0.9), FERRO, 0.06)
for k in range(4):
    box(f'barra_avis{k}', (0, YB - 0.4 - k * 0.6, ZG + 0.47), (0.92, 0.3, 0.06), RATLLES if k % 2 == 0 else NEGRE, 0)
for s in (-1, 1):
    rod(f'tirant_{s}', (s * 1.0, YB, ZG + 1.0), (0, YB - 2.4, ZG), 0.2, FERRO)
    rod(f'tirant_b_{s}', (s * 1.0, YB, ZG - 1.0), (0, YB - 2.4, ZG), 0.2, FERRO)
lathe('ganxo_anell', [(0.45, -0.2), (0.75, -0.2), (0.75, 0.2), (0.45, 0.2)], RATLLES, (0, YB - 2.9, ZG), 14)
tube('cable', [(0, -14.6, ZT + 1.65), (0, YB - 0.4, 3.4), (0, YB - 0.9, 2.0), (0, YB - 2.6, ZG + 0.5)], 0.12, CABLE)
marker('enganx', (0, YB - 3.1, ZG))
sphere('llum_popa', (0, YB + 0.3, llom(-14.0) + 2.3), 0.24, BLANC, 1)
lathe('pal_popa', [(0, 2.0), (0.07, 2.0), (0.07, 0)], FERRO, (0, YB + 0.3, llom(-14.0) + 0.1), 6, up=True)

# ─── Les caixes de xoc ────────────────────────────────────────────────────────
xoc('buc', (0, -2.0, 0.15), (8.8, 22.0, 5.4))
xoc('proa', (0, 12.0, -0.3), (6.0, 6.0, 3.4))
xoc('cabina', (0, 7.0, ZC + 0.4), (5.6, 5.0, 2.2))
xoc('popa', (0, -14.5, 0.4), (10.6, 5.6, 6.4))
xoc('motors', (0, -18.2, 0.1), (8.6, 2.6, 5.6))

# Tot plegat, a 31 d'eslora (amb el ganxo): les caixes de xoc també s'escalen.
k = mida(31.0)
for o in list(bpy.context.scene.objects):
    if o.name.startswith('col_'):
        o.scale = o.scale * k
finish('rorqual', ao_distance=2.5, cam_dir=(-1.0, 0.75, 0.55), lens=40)
