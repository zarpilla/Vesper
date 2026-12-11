"""El Trencalòs: la nau de la Kessel que puja per sobre dels núvols (tasca 953). Surt avariada de l'Escuma, el dipòsit
de la Kessel (missió «On dormen els diners»), te l'endus al cable, i es queda a l'hangar de Rovell fins a la temporada 2.

No és un avió: un cos de gota, amb la bombolla de la cabina al davant; un anell daurat al voltant de la popa (el
col·lector, que xucla l'aigua dels núvols des de dalt); i a cada banda un ventall de cinc palmes separades, com les
plomes primàries d'un trencalòs amb les ales obertes. Colors de la Kessel: granat, crema i daurat, amb l'ull vermell.

Les peces que el joc treu quan és avariada: `placa_*` (plaques del cos) i `vidre*` (la bombolla). Vegeu comu.py."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import greebles, mida, motor, rng, rod  # noqa: E402
from comu import begin, bevel, box, carve, cutter, finish, lathe, make, marker, paleta, prism, sphere  # noqa: E402

begin('Trencalos')
P = paleta()
R = rng(953)
RED, RED2, CREAM, DARK, STEEL, GLASS, GOLD, EYE = (P[k] for k in ('draga', 'draga2', 'crema', 'fosc', 'acer', 'vidre', 'groc', 'ull'))

# El cos: una gota, grossa al davant i afuada cap a la popa (perfil radi, y).
body = lathe('cos', [(0, 4.6), (0.6, 4.4), (1.15, 3.7), (1.45, 2.6), (1.5, 1.2), (1.35, -0.6), (1.0, -2.4), (0.62, -3.6),
                     (0.55, -3.9), (0, -3.95)], RED2, segs=16, scale=(1, 1, 0.82))
carve(body, [cutter((0, y, 0), (3.4, 0.05, 3.0), mat=DARK) for y in (-1.4, 0.4)])
bevel(body, 0.03, 30)
lathe('vidre_bombolla', [(0, 4.75), (0.45, 4.55), (0.78, 4.0), (0.8, 3.2), (0.5, 2.6), (0, 2.5)], GLASS, (0, 0, 0.55), 14, scale=(1, 1, 0.75))
lathe('marc', [(0.82, 3.25), (0.86, 3.2), (0.82, 3.15)], CREAM, (0, 0, 0.55), 14, scale=(1, 1, 0.75))
marker('cabina', (0, 3.6, 0.8))
# La quilla de sota i la franja crema del llom.
box('franja', (0, 1.0, 1.2), (0.36, 3.8, 0.1), CREAM, 0.02)
prism_k = prism([(-2.6, -0.9), (2.2, -0.9), (1.4, -1.6), (-2.2, -1.5)], 0, 0.14, plane='YZ')
bevel(make('quilla', prism_k, [RED]), 0.02)
sphere('ull', (0, 4.35, -0.55), 0.16, EYE)

# Les plaques del cos (es treuen quan és avariada: queda la gelosia fosca de sota).
for k, (y, s) in enumerate(((-1.0, 1), (-1.0, -1), (1.4, 1), (1.4, -1), (-2.6, 1))):
    box(f'gelosia{k}', (s * 1.0, y, 0.25), (0.4, 1.3, 0.9), DARK, 0.01)
    box(f'placa_{k}', (s * 1.22, y, 0.25), (0.1, 1.4, 1.0), RED, 0.02, rot=(0, s * 0.25, 0))

# L'anell col·lector, al voltant de la popa, aguantat per quatre braços; amb boques a la cara del davant.
RING_Y = -2.4
lathe('anell', [(2.7, 0.55), (3.05, 0.5), (3.15, 0.0), (3.05, -0.55), (2.7, -0.6), (2.6, 0.0)], GOLD, (0, RING_Y, 0), 24, scale=(1, 1, 0.82))
for k in range(4):
    a = math.pi / 4 + k * math.pi / 2
    rod(f'brac_anell{k}', (math.cos(a) * 0.8, RING_Y, math.sin(a) * 0.7), (math.cos(a) * 2.7, RING_Y, math.sin(a) * 2.25), 0.18, RED)
for k in range(8):
    a = k * math.pi / 4
    box(f'boca{k}', (math.cos(a) * 2.88, RING_Y + 0.56, math.sin(a) * 2.36), (0.5, 0.08, 0.3), DARK, 0.0, rot=(0, -a, 0))

# Els ventalls: cinc palmes separades a cada banda, que s'obren cap enrere i amunt (les plomes del trencalòs).
for s in (-1, 1):
    box(f'espatlla{s}', (s * 1.55, 0.4, 0.1), (0.7, 1.6, 0.5), RED, 0.05)
    for k in range(5):
        ang = math.radians(-8 - k * 13)        # cap enrere, cada palma més
        lift = math.radians(10 + k * 3)       # i una mica amunt
        ln = 5.6 - abs(k - 1.5) * 0.6
        feather = [(0.0, 0.3), (ln * 0.55, 0.52), (ln * 0.9, 0.45), (ln, 0.2), (ln, -0.15), (ln * 0.9, -0.38), (ln * 0.55, -0.42), (0.0, -0.28)]
        f = make(f'palma{s}{k}', prism([(s * x, y) for x, y in feather], 0.0, 0.12, lambda x: 1 - 0.5 * min(1, abs(x) / ln)),
                 [RED2])
        f.location = (s * 1.75, 0.6 - k * 0.12, 0.1 + k * 0.05)
        f.rotation_euler = (0, s * -lift, s * ang)
        bevel(f, 0.015)
        tip = [(ln * 0.84, 0.47), (ln * 0.9, 0.45), (ln, 0.2), (ln, -0.15), (ln * 0.9, -0.38), (ln * 0.84, -0.4)]
        t = make(f'palma_punta{s}{k}', prism([(s * x, y) for x, y in tip], 0.0, 0.15), [CREAM])
        t.location, t.rotation_euler = f.location, f.rotation_euler
    sphere(f'llum{s}', (s * 1.9, 1.15, 0.35), 0.1, P['estribord'] if s > 0 else P['babord'])

# Tres motors en trèvol a la popa, dins l'anell.
for k in range(3):
    a = math.pi / 2 + k * 2 * math.pi / 3
    motor(f'motor{k}', (math.cos(a) * 0.55, -3.7, math.sin(a) * 0.5), 0.3, 0.35, P, anell=False, side=f'_{k}')
greebles('llom', R, -0.4, 0.4, -1.8, 0.0, 1.05, 5, P, h=0.1)
rod('antena', (0, -0.6, 1.1), (0, -1.4, 2.0), 0.05, STEEL)
sphere('antena_punta', (0, -1.4, 2.0), 0.07, EYE)

mida(11.0)
finish('trencalos', cam_dir=(-1.0, 0.85, 0.55), lens=45)
