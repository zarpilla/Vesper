"""El Tresorer: el supercarguer de la Kessel S.A., el que porta els peatges que cobren. Vegeu comu.py i draga.py.

La nau més grossa que pot pilotar el jugador (≈70 d'eslora), d'una sola peça, pesant i blindada, sense armes. De la casa:
angular, granat i gris fosc, amenaçadora. Un llom ample amb el pont a proa, dues quilles blindades als costats i, entre
elles, la bodega del ventre, oberta per baix, on va penjat el supercontenidor (el grup `supercontenidor`, que el joc
amaga quan l'han descarregat). Quatre motors grossos en fila a popa i dos de petits a les quilles (sortida_*).

Materials que el joc pot repintar quan la tripulació del jugador roba la nau: `tresorer_pell` (la pintura del buc) i
`tresorer_logo` (l'emblema i el rètol de la Kessel, als costats i al llom).
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from guardes import kessel  # noqa: E402
from naus import loft  # noqa: E402
from comu import begin, box, disc, finish, group, lathe, marker, material, sphere, text, xoc  # noqa: E402

begin('Tresorer')
P = kessel()
PELL = material('tresorer_pell', '#6b1e2b', 0.6, 0.2)        # el granat de la Kessel (el joc el pot canviar)
LOGO = material('tresorer_logo', '#e2c27a', 0.35, 0.6)       # l'emblema i el rètol (també)
PELL2 = material('tresorer_pell_fosc', '#4a1520', 0.65, 0.2)
GRIS = material('tresorer_gris', '#2f2c33', 0.6, 0.5)
GRIS2 = material('tresorer_gris_clar', '#4a4650', 0.5, 0.55)
BODEGA = material('tresorer_bodega', '#1a1418', 0.85, 0.2)
FINESTRA = material('finestra_draga', '#ff9a7a', 0.4, 0, '#ff5a3a', 2.5)
LLUM_B = material('llum_bodega', '#ffd0c0', 0.4, 0, '#ff8a6a', 3)
FLAMA = material('flama_tresorer', '#e06a40', 0.5, 0, '#ff6a3a', 1.8)
BLANC = material('llum_popa', '#ffffff', 0.4, 0, '#fff4e0', 4)
AVIS = material('avis_draga', '#f6ce46', 0.5)
CAIXA = material('supercontenidor', '#c9c2b0', 0.55, 0.3)
ULL, VERMELL, BABORD, ESTRIBORD, NEGRE = P['ull'], P['vermell'], P['babord'], P['estribord'], P['fosc']
R = random.Random(11)


def emblema(name, loc, s, r, top=False):
    """L'emblema de la Kessel: un hexàgon fosc amb la vora i una K daurades. `s` 1 mira a estribord, -1 a babord."""
    x, y, z = loc
    rot = None if top else (0, 0, -s * math.pi / 2)
    lathe(f'{name}_fons', [(0, 0), (r, 0), (r, 0.25), (0, 0.25)], GRIS, loc, 6, up=top, rot=rot)
    lathe(f'{name}_vora', [(r * 0.8, 0.25), (r * 0.95, 0.25), (r * 0.95, 0.45), (r * 0.8, 0.45)], LOGO, loc, 6, up=top, rot=rot)
    if top:
        text(f'{name}_k', 'K', r * 1.3, LOGO, (x, y, z + 0.3), (0, 0, 0), depth=0.2)
    else:
        text(f'{name}_k', 'K', r * 1.3, LOGO, (x + s * 0.3, y, z), (math.pi / 2, 0, s * math.pi / 2), depth=0.2)


# ─── El llom: seccions (y, ample, alt, z), de popa a proa ─────────────────────
loft('llom', [(-30, 26, 9, 8.5), (-12, 28, 10, 9), (12, 26, 9, 8.5), (22, 20, 7.5, 8), (29, 12, 4, 7.4), (34, 3, 1.2, 7.4)],
     PELL, chamfer=1.4, bev=0.2)
for i, y in enumerate((-22, -4, 14)):
    loft(f'faixa{i}', [(y - 0.6, 28.6, 10.4, 9), (y + 0.6, 28.6, 10.4, 9)], GRIS, chamfer=1.6, bev=0)
# Plaques de blindatge al llom, a les vores, i les reixes de ventilació.
for k, y in enumerate(range(-27, 12, 6)):
    for s in (-1, 1):
        box(f'placa_llom{s}{k}', (s * 8.5, y + 1.5, 14.05), (6, 5.2, 0.4), GRIS2 if (k + (s > 0)) % 2 else PELL2, 0.12, rot=(0, s * 0.08, 0))
for k in range(8):
    box(f'reixa{k}', (0, -24 + k * 1.2, 14.1), (6, 0.5, 0.5), NEGRE, 0.05)
emblema('logo_llom', (0, -4, 14.0), 1, 4.2, top=True)
# Antenes i una cúpula de sensors, entre el logo i el pont.
lathe('cupula', [(0, 1.8), (1.0, 1.6), (1.6, 0.8), (1.8, 0), (0, 0)], GRIS2, (-5, 8, 13.6), 10, up=True)
for k, (x, y, h) in enumerate(((5, 7, 6), (6.5, 9, 4), (-8, -14, 5))):
    lathe(f'antena{k}', [(0, h), (0.12, h), (0.25, 0), (0, 0)], GRIS2, (x, y, 13.8), 6, up=True)
    sphere(f'antena_llum{k}', (x, y, 13.8 + h), 0.3, ULL, 1)

# ─── El pont, a proa, damunt del llom ─────────────────────────────────────────
loft('pont', [(12, 15, 5, 15), (21, 14, 5, 15), (25, 9, 1.6, 13.8)], PELL2, chamfer=1.4, bev=0.12)
box('pont_finestres', (0, 23.0, 15.4), (11.0, 1.2, 0.5), FINESTRA, 0.05, rot=(-0.95, 0, 0))
for s in (-1, 1):
    box(f'pont_fin_lat{s}', (s * 6.95, 16.5, 15.6), (0.3, 7, 0.9), FINESTRA, 0)
box('pont_terrat', (0, 15.5, 17.6), (9, 6, 0.4), GRIS, 0.1)
lathe('pont_pal', [(0, 7), (0.15, 7), (0.3, 0), (0, 0)], GRIS2, (0, 14.5, 17.6), 6, up=True)
sphere('pont_llum', (0, 14.5, 24.8), 0.5, ULL, 2)

# ─── Les quilles blindades, als costats de la bodega ─────────────────────────
QX, KZ, KH = 12.5, -1.5, 12.0        # les quilles: la x, el centre i l'alçada (el baix, a -7,5)
for s in (-1, 1):
    loft(f'quilla{s}', [(-29, 7, KH, KZ), (14, 7, KH, KZ), (23, 5.5, KH - 4, KZ + 2), (28, 2.5, 4, 3.0)], PELL, chamfer=0.9, x=s * QX, bev=0.2)
    # Les plaques de blindatge, en dues files que se solapen.
    for k, y in enumerate(range(-25, 16, 6)):
        box(f'blindatge_alt{s}{k}', (s * (QX + 3.6), y, 2.9), (0.6, 6.4, 2.6), GRIS2 if k % 2 else PELL2, 0.15, rot=(0, 0, s * 0.05))
        box(f'blindatge_baix{s}{k}', (s * (QX + 3.6), y + 3, -5.4), (0.6, 6.4, 2.8), PELL2 if k % 2 else GRIS2, 0.15, rot=(0, 0, s * 0.05))
    # El rètol i l'emblema, a la banda del mig.
    text(f'kessel{s}', 'KESSEL', 3.6, LOGO, (s * (QX + 3.7), -15, -1.3), (math.pi / 2, 0, s * math.pi / 2), depth=0.3)
    emblema(f'logo{s}', (s * (QX + 3.5), 3, -1.3), s, 2.6)
    # Llums vermells al llarg del baix de la quilla i els de posició a proa.
    for k in range(7):
        sphere(f'llum_quilla{s}{k}', (s * (QX + 3.0), -26 + k * 7, -7.3), 0.4, ULL, 1)
    sphere(f'llum_pos{s}', (s * (QX + 2.0), 25.5, 2.6), 0.6, ESTRIBORD if s > 0 else BABORD, 2)
    # El motor petit de la quilla.
    lathe(f'motor_q{s}', [(0, 0.5), (1.6, 0.5), (1.6, -1.2), (1.9, -2.2), (2.1, -2.8), (1.7, -2.8), (1.4, -2.0)],
          GRIS, (s * QX, -29, -4), 14)
    disc(f'flama_q{s}', (s * QX, -31.6, -4), 1.6, FLAMA, segs=14)
    marker(f'sortida_q{"b" if s < 0 else "e"}', (s * QX, -32.4, -4))

# ─── La bodega del ventre (oberta per baix) ──────────────────────────────────
box('bodega_sostre', (0, -7, 4.4), (18.4, 46, 0.6), BODEGA, 0.1)
for s in (-1, 1):
    box(f'bodega_paret{s}', (s * 9.1, -7, -1.5), (0.4, 46, 11.8), BODEGA, 0.1)
    for k, y in enumerate((-22, -7, 8)):
        # Les grapes que aguanten el supercontenidor.
        box(f'grapa{s}{k}', (s * 8.3, y, 0.5), (1.6, 3, 2.4), GRIS2, 0.15)
        box(f'grapa_avis{s}{k}', (s * 8.3, y, -0.8), (1.62, 3, 0.4), AVIS, 0.05)
for k in range(5):
    box(f'bodega_llum{k}', (0, -25 + k * 9, 4.05), (12, 1.2, 0.2), LLUM_B, 0)
for s in (-1, 1):
    box(f'carril{s}', (s * 4, -7, 3.9), (0.8, 44, 0.6), GRIS2, 0.1)

# ─── El supercontenidor (un grup a part: el joc l'amaga quan el descarreguen) ─
SC = group('supercontenidor', loc=(0, -6, -4.4))
CW, CL, CH = 15.0, 40.0, 12.0
box('sc_caixa', (0, 0, 0), (CW, CL, CH), CAIXA, 0.2, parent=SC)
for k in range(9):
    y = -CL / 2 + 2.5 + k * (CL - 5) / 8
    box(f'sc_cercol{k}', (0, y, 0), (CW + 0.4, 0.9, CH + 0.4), GRIS2 if k % 4 else VERMELL, 0.08, parent=SC)
for sx in (-1, 1):
    for sz in (-1, 1):
        box(f'sc_cantell{sx}{sz}', (sx * CW / 2, 0, sz * CH / 2), (0.9, CL + 0.6, 0.9), GRIS, 0.12, parent=SC)
for sy in (-1, 1):
    # La porta de cada punta, com la d'una cambra cuirassada: una roda i les ratlles.
    yf = sy * (CL / 2 + 0.1)
    box(f'sc_porta{sy}', (0, yf, 0), (CW - 2, 0.4, CH - 2), GRIS, 0.1, parent=SC)
    lathe(f'sc_roda{sy}', [(2.0, 0), (2.6, 0), (2.6, 0.6), (2.0, 0.6)], LOGO, (0, yf, 0), 12, scale=(1, sy, 1), parent=SC)
    for q in range(3):
        box(f'sc_radi{sy}{q}', (0, yf + sy * 0.3, 0), (4.6, 0.3, 0.4), LOGO, 0, rot=(0, q * math.pi / 3, 0), parent=SC)
    for k in range(9):
        box(f'sc_avis{sy}{k}', (-6 + k * 1.5, yf + sy * 0.25, -CH / 2 + 0.6), (0.8, 0.1, 0.9), AVIS if k % 2 == 0 else NEGRE, 0,
            rot=(0, 0.6, 0), parent=SC)
# A sota, que es veu de baix: el número de lot i les ratlles.
text('sc_lot', 'KS-0001', 3.0, NEGRE, (0, 0, -CH / 2 - 0.1), (math.pi, 0, math.pi / 2), depth=0.15, parent=SC)
xoc('supercontenidor', (0, 0, 0), (CW + 0.4, CL + 0.6, CH + 0.4), parent=SC)

# ─── Els motors de popa: quatre de grossos en fila ───────────────────────────
loft('bloc', [(-33, 26, 9, 8), (-29, 28, 10.5, 8.5)], GRIS, chamfer=2.4, bev=0.15)
for i, x in enumerate((-10.5, -3.5, 3.5, 10.5)):
    r = 2.4
    lathe(f'motor{i}', [(0, 0.5), (r, 0.5), (r, -1.2), (r * 1.18, -2.6), (r * 1.32, -4.6), (r * 1.12, -4.6), (r * 0.9, -2.8)],
          GRIS2, (x, -33, 8), 16)
    lathe(f'motor_anell{i}', [(r * 1.04, -0.4), (r * 1.04, -1.0)], VERMELL, (x, -33, 8), 16)
    disc(f'flama{i}', (x, -37.3, 8), r * 1.05, FLAMA, segs=16)
    marker(f'sortida_{i}', (x, -38.2, 8))
sphere('llum_popa', (0, -31.5, 13.9), 0.6, BLANC, 2)

# ─── Les caixes de xoc ───────────────────────────────────────────────────────
xoc('llom', (0, -2, 9), (28, 60, 10))
xoc('proa', (0, 28, 7), (12, 10, 5))
xoc('pont', (0, 17.5, 15), (15, 11, 5))
xoc('bloc', (0, -33, 8.4), (28, 8, 11))
for s in (-1, 1):
    xoc(f'quilla_{"b" if s < 0 else "e"}', (s * QX, -4, KZ), (7.4, 52, KH))
    xoc(f'motor_q{"b" if s < 0 else "e"}', (s * QX, -30.5, -4), (4.4, 3.4, 4.4))

finish('tresorer', ao_distance=5.0, cam_dir=(-1.0, 0.8, 0.45), lens=38)
