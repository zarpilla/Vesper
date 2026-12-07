"""La Cantimplora: la nau cisterna vella de l'Iri i la Vet. Vegeu comu.py.

Les proporcions són les del model canònic d'Aigua Verne (games/aigua-verne/adapters/benne/tools/hd640/rooms/
cantimplora_comu.py): el buc de revolució (la popa arrodonida, el ventre gros, la proa que s'afua), oliva amb la franja
taronja de seguretat, nou dipòsits crema al llom en tres files de tres, dos motors a popa, el finestral del pont a
proa, un pal curt amb el llum de navegació vermell, el nom CANTIMPLORA i la matrícula als dos costats, ulls de bou,
la porta de la bodega a babord i sis potes d'aterratge (aquí, plegades: és a l'espai).

Allà, una persona fa 83 unitats i la nau 462 d'eslora. Aquí, la nau fa ≈36 (unes quatre Gavines).
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comu import begin, bevel, box, disc, finish, lathe, marker, material, paleta, sphere, text, tube  # noqa: E402

begin('Cantimplora')
P = paleta()
# (verda: la Vet en diu «la nau verda i grossa»; més saturada que l'oliva d'Aigua Verne, perquè amb la llum taronja de
# Ferrum no es torni marró)
OLIVA = material('oliva', '#4f7a36', 0.7, 0.15)
OLIVA2 = material('oliva_fosc', '#355626', 0.8, 0.15)
TARONJA = material('taronja', '#e67a28', 0.6)
CREMA = material('crema_tanc', '#cec6a4', 0.55)
FERRO = material('ferro', '#4c423c', 0.7, 0.4)
AVIS = material('avis', '#f6ce46', 0.5)
FINESTRA = material('finestra', '#ffd282', 0.4, 0, '#ffc070', 2.5)
ROVELL = material('rovell', '#80401f', 0.9)
FLAMA, VERMELL, FOSC = P['flama'], P['babord'], P['fosc']
VERD = P['estribord']
# (la flama dels motors, taronja i no gaire viva: de popa, dos discos blancs semblaven dos ulls)
FLAMA = material('flama_cant', '#e07038', 0.5, 0, '#ff7a38', 1.6)
BLANC = material('llum_popa', '#ffffff', 0.4, 0, '#fff4e0', 4)
RATLLES = material('ratlles', '#f6ce46', 0.6)
NEGRE = material('negre_popa', '#1c1a18', 0.7)

# ─── Les mides d'Aigua Verne, passades a les del joc ─────────────────────────
K = 36 / 462                                  # unitats del joc per unitat d'Aigua Verne
LS, NL, LB, NR = 28.0, 400.0, 34.0, 92.0      # la cúpula de popa, el cilindre, la cúpula de proa, el radi al ventre
MID = (NL + LB - LS) / 2                      # el centre de la nau, al llarg de l'eix
Y = lambda l: (l - MID) * K                   # noqa: E731  (al llarg de l'eix → la Y de Blender: el morro és +Y)


def nau_r(l):
    """El radi del buc (el mateix perfil que a Aigua Verne)."""
    if l < 0:
        return NR * 0.72 * math.sqrt(max(0.0, 1 - (l / LS) ** 2))
    if l > NL:
        return NR * 0.5 * math.sqrt(max(0.0, 1 - ((l - NL) / LB) ** 2))
    r = NR * (0.72 + 0.28 * math.sin(min(1.0, l / 60) * math.pi / 2))
    if l > NL - 110:
        r *= 1 - 0.5 * ((l - (NL - 110)) / 110) ** 1.5
    return r


def buc(l, th, dr=0.0):
    """Un punt del buc: `th` 0 = estribord, π/2 = dalt, π = babord."""
    r = (nau_r(l) + dr) * K
    return (math.cos(th) * r, Y(l), math.sin(th) * r)


# ─── El buc ─────────────────────────────────────────────────────────────────
ls = [-LS + LS * (1 - math.cos(a * math.pi / 2 / 8)) for a in range(9)] + [6, 20, 40, 60] + list(range(90, 400, 30)) + \
     [NL] + [NL + LB * math.sin(a * math.pi / 2 / 8) for a in range(1, 9)]
profile = [(nau_r(l) * K, Y(l)) for l in ls]
profile[0] = (0.0, profile[0][1])
profile[-1] = (0.0, profile[-1][1])
hull = lathe('buc', profile, OLIVA, segs=20)
bevel(hull, 0.03, 20)
# Les juntes de les planxes: anells una mica més foscos.
for i, l in enumerate((60, 150, 240, 330)):
    r = nau_r(l) * K
    lathe(f'junta{i}', [(r + 0.04, Y(l) - 0.12), (r + 0.04, Y(l) + 0.12)], OLIVA2, segs=20)

# La franja taronja de seguretat, als dos costats, una mica per sota del mig.
for s, th in (('e', -0.32), ('b', math.pi + 0.32)):
    tube(f'franja_{s}', [buc(l, th, 1.5) for l in range(10, 380, 30)], 0.32, TARONJA)
    tube(f'franja2_{s}', [buc(l, th + (0.5 if s == 'e' else -0.5), 1.5) for l in range(40, 330, 30)], 0.16, TARONJA)

# El nom i la matrícula, als dos costats, en plantilla crema.
for s, th, rz in (('e', 0.08, -math.pi / 2), ('b', math.pi - 0.08, math.pi / 2)):
    x, y, z = buc(236, th, 2.5)
    text(f'nom_{s}', 'CANTIMPLORA', 1.5, CREMA, (x, y, z), (math.pi / 2, 0, -rz if s == 'b' else rz + math.pi), depth=0.04)
    x, y, z = buc(320, th - (0.35 if s == 'e' else -0.35), 2.0)
    text(f'matricula_{s}', 'T2-0447', 0.8, CREMA, (x, y, z), (math.pi / 2, 0, -rz if s == 'b' else rz + math.pi), depth=0.03)
    # Els ulls de bou: una fila de rodones fosques damunt el nom.
    for k, l in enumerate(range(150, 300, 30)):
        x, y, z = buc(l, th + (0.42 if s == 'e' else -0.42), 0.6)
        sphere(f'ull_{s}{k}', (x, y, z), 0.36, FOSC)

# Regalims de rovell, a sota dels dipòsits i de les juntes.
random.seed(4)
for i in range(16):
    l = 40 + random.random() * 320
    th = random.choice((0.6, 0.9, math.pi - 0.6, math.pi - 0.9)) + (random.random() - 0.5) * 0.2
    tube(f'rovell{i}', [buc(l, th, 0.8), buc(l + 3, th - (0.25 if th < 1.6 else -0.25), 0.8)], 0.12, ROVELL)

# ─── La porta de la bodega, a babord ────────────────────────────────────────
for l0, l1, t0, t1 in ((104, 160, math.pi - 0.62, math.pi + 0.68),):
    pts = [buc(l, t0, 1.2) for l in range(l0, l1 + 1, 8)]
    pts += [buc(l1, t, 1.2) for t in (t0 + (t1 - t0) * k / 6 for k in range(1, 7))]
    pts += [buc(l, t1, 1.2) for l in range(l1, l0 - 1, -8)]
    pts += [buc(l0, t, 1.2) for t in (t1 - (t1 - t0) * k / 6 for k in range(1, 6))]
    tube('porta_marc', pts + [pts[0]], 0.28, AVIS)
    x, y, z = buc((l0 + l1) / 2, (t0 + t1) / 2, -1.5)
    box('porta', (x, y, z), (0.3, (l1 - l0) * K * 0.86, nau_r(130) * K * (t1 - t0) * 0.86), FERRO, 0.05)

# ─── Els nou dipòsits del llom ──────────────────────────────────────────────
R_TANC = 31.0
for i, l in enumerate((95.0, 190.0, 285.0)):
    for j, c in enumerate((-56.0, 0.0, 56.0)):
        top = math.sqrt(max(0.0, nau_r(l) ** 2 - c ** 2))
        cx, cy, cz = c * K, Y(l), (top - 4) * K
        sphere(f'diposit{i}{j}', (cx, cy, cz), R_TANC * K, CREMA, 2)
        lathe(f'faixa{i}{j}', [(R_TANC * K * 1.03, -0.35), (R_TANC * K * 1.03, 0.35)], TARONJA, (cx, cy, cz + 0.6), 16, up=True)
        lathe(f'tapa{i}{j}', [(0, 0.5), (0.45, 0.5), (0.45, 0), (0, 0)], FERRO, (cx, cy, cz + R_TANC * K - 0.05), 8, up=True)

# ─── El pont: el finestral, a proa ──────────────────────────────────────────
for side, sg in (('e', 1), ('b', -1)):
    for k in range(4):
        l = NL - 56 + k * 18
        th = math.pi / 2 - sg * 0.82 + (0 if sg > 0 else 0)
        th = 0.56 + 0.13 if sg > 0 else math.pi - 0.69
        x, y, z = buc(l, th, 0.4)
        box(f'finestra_{side}{k}', (x, y, z), (0.25, 1.1, 0.9), FINESTRA, 0.05, rot=(0, -(th - math.pi / 2), 0))
# I el vidre de davant, al morro.
x, y, z = buc(NL + 14, math.pi / 2, 0.3)
box('finestra_proa', (x, y, z - 0.2), (2.4, 0.3, 0.7), FINESTRA, 0.05, rot=(0.6, 0, 0))

# El pal curt amb el llum de navegació vermell.
x, y, z = buc(NL - 20, math.pi / 2)
lathe('pal', [(0, 3.2), (0.12, 3.2), (0.12, 0), (0.3, 0), (0.3, -0.3), (0, -0.3)], FERRO, (x, y, z), 6, up=True)
sphere('llum_nav', (x, y, z + 3.4), 0.3, VERMELL, 2)

# ─── Els motors de popa ────────────────────────────────────────────────────
for s, c in (('e', 40.0), ('b', -40.0)):
    cx, cz = c * K, -6 * K
    lathe(f'motor_{s}', [(0, 0.5), (15 * K, 0.2), (15 * K, -3.6), (19 * K, -4.6), (21 * K, -5.4), (17 * K, -5.4), (13 * K, -4.6)],
          FERRO, (cx, Y(-6), cz), 12)
    lathe(f'motor_anell_{s}', [(15.8 * K, -1.2), (15.8 * K, -2.0)], TARONJA, (cx, Y(-6), cz), 12)
    disc(f'flama_{s}', (cx, Y(-6) - 5.0, cz), 15 * K, FLAMA, segs=12)
    marker(f'sortida_{s}', (cx, Y(-6) - 5.6, cz))

# ─── La popa, que de darrere es llegeixi com una nau (i no com una cara) ─────
# Els dos motors van muntats en un bastidor (una biga i dos pilars), que es llegeix com a màquina.
box('bastidor', (0, Y(-6) - 2.2, -6 * K), (80 * K + 1.2, 1.1, 0.9), FERRO, 0.06)
for s, c in (('e', 18.0), ('b', -18.0)):
    box(f'pilar_{s}', (c * K, Y(-6) - 0.6, -6 * K), (0.6, 3.4, 0.7), FERRO, 0.05)
box('bastidor_avis', (0, Y(-6) - 2.8, -6 * K), (32 * K, 0.08, 0.6), RATLLES, 0.01)
# La deriva: una aleta alta al llom de la popa, amb el llum blanc de popa al cim.
r0 = nau_r(18) * K
box('deriva', (0, Y(18), r0 + 1.9), (0.32, 5.2, 4.2), OLIVA2, 0.06, rot=(-0.35, 0, 0))
box('deriva_franja', (0, Y(12), r0 + 2.4), (0.36, 2.2, 0.5), TARONJA, 0.03, rot=(-0.35, 0, 0))
sphere('llum_popa', (0, Y(4), r0 + 3.95), 0.32, BLANC, 2)
# Els estabilitzadors, de costat, amb els llums de posició: vermell a babord, verd a estribord.
for s, sg, llum in (('e', 1, VERD), ('b', -1, VERMELL)):
    r1 = nau_r(22) * K
    box(f'estab_{s}', (sg * (r1 + 1.6), Y(22), 0.6), (3.6, 4.0, 0.28), OLIVA2, 0.05, rot=(0, sg * -0.12, 0))
    box(f'estab_franja_{s}', (sg * (r1 + 3.2), Y(22), 0.8), (0.5, 3.6, 0.32), TARONJA, 0.03)
    sphere(f'llum_{s}', (sg * (r1 + 3.5), Y(20), 0.85), 0.34, llum, 2)
# Una franja d'avís que travessa la cúpula de popa, entre els motors (ratlles grogues i negres).
for k in range(7):
    th = -0.55 + k * 0.183
    x, y, z = buc(-14, math.pi / 2 + th, 0.6)
    box(f'avis_popa{k}', (x, y, z), (0.9, 0.18, 0.55), RATLLES if k % 2 == 0 else NEGRE, 0.02, rot=(0.0, -th, 0))
# La caixa de la mànega, sota la popa (la mànega en penja: vegeu vol/src/manega.ts, `anchorL`), amb el tambor.
box('manega_caixa', (0, -12.0, -4.1), (2.6, 3.4, 1.4), FERRO, 0.08)
lathe('manega_tambor', [(0.9, -1.0), (0.9, 1.0)], RATLLES, (0, -12.0, -4.7), 12, rot=(0, math.pi / 2, 0))
for k in range(4):
    box(f'manega_xevro{k}', (-0.9 + k * 0.6, -13.75, -4.1), (0.3, 0.06, 1.2), RATLLES if k % 2 == 0 else NEGRE, 0.01)

# ─── Les potes d'aterratge, plegades sota el ventre ─────────────────────────
for i, l in enumerate((35.0, 225.0, 365.0)):
    for s, th in (('e', -0.95), ('b', math.pi + 0.95)):
        a = buc(l, th, -2)
        b = buc(l - 30, th + (0.25 if s == 'e' else -0.25), 6)
        tube(f'pota_{s}{i}', [a, b], 0.3, FERRO)
        sphere(f'peu_{s}{i}', b, 0.55, AVIS)

finish('cantimplora', ao_distance=3.0, cam_dir=(-1.0, 0.8, 0.5), lens=40)
