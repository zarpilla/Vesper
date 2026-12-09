"""La guarda de la Kessel (la Sentinella): un dron sense cabina. Un nucli blindat amb un ull enorme que et mira, un
diafragma de làmines al voltant, i quatre braços en X amb els motors. La guarda normal; vegeu també guarda_escarabat,
guarda_martell i guarda_ariet (tasca 1023). Vegeu comu.py."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from guardes import kessel, punxa  # noqa: E402
from naus import cano, loft, motor, rod  # noqa: E402
from comu import begin, finish, box, carve, cutter, lathe, sphere  # noqa: E402

begin('Guarda')
P = kessel()

# El nucli: una esfera aixafada de vuit cares, amb un coll endavant on hi ha l'ull.
core = lathe('nucli', [(0, -2.0), (1.0, -1.8), (1.7, -0.9), (1.85, 0.2), (1.6, 1.2), (1.35, 1.6), (0, 1.6)], P['draga'], segs=8)
carve(core, [cutter((0, y, 0), (4.2, 0.07, 4.2), mat=P['fosc']) for y in (-0.9, 0.4)])
# L'ull: una conca fosca, el diafragma de làmines i la pupil·la que fa llum.
lathe('conca', [(1.35, 1.55), (1.2, 1.85), (0.95, 1.7), (0.0, 1.5)], P['fosc'], segs=16)
sphere('iris', (0, 1.4, 0), 0.7, P['fosc'], 2)
lathe('iris_anell', [(0.62, 1.9), (0.5, 2.02), (0.0, 2.02)], P['draga'], segs=16)
sphere('ull', (0, 2.0, 0), 0.24, P['ull'], 2)
for k in range(10):
    a = k * 2 * math.pi / 10
    box(f'lamina{k}', (math.cos(a) * 0.98, 1.82, math.sin(a) * 0.98), (0.42, 0.08, 0.2), P['acer'], 0.01, rot=(0, -a, 0))
# Quatre braços en X, cap enrere, amb un motor a cada punta i una placa de blindatge al damunt.
for sx in (-1, 1):
    for sz in (-1, 1):
        a = (sx * 2.9, -1.2, sz * 1.9)
        rod(f'brac{sx}{sz}', (sx * 1.2, -0.4, sz * 0.8), a, 0.45, P['fosc'])
        box(f'blindatge{sx}{sz}', (sx * 2.1, -0.8, sz * 1.45), (1.6, 1.4, 0.22), P['draga2'], 0.03,
            rot=(0, sx * sz * -0.6, 0))
        motor(f'motor{sx}{sz}', (a[0], a[1] + 0.6, a[2]), 0.42, 1.0, P, side=f'_{sx}{sz}')
        punxa(f'punxa{sx}{sz}', (a[0], a[1] + 0.7, a[2] + sz * 0.38), 0.1, 0.5, P['acer'], rot=(0 if sz > 0 else math.pi, 0, 0))
# Dos canons sota l'ull, i una antena enrere.
cano('canoE', (-0.55, 0.6, -1.25), P, 1.3)
cano('canoD', (0.55, 0.6, -1.25), P, 1.3)
box('suport_canons', (0, 0.6, -1.2), (1.5, 1.2, 0.4), P['fosc'], 0.03)
loft('popa', [(-2.6, 1.0, 1.0, 0), (-1.8, 1.6, 1.6, 0)], P['acer'], 0.3)
lathe('antena', [(0, 1.6), (0.03, 1.6), (0.03, 0), (0.08, 0), (0, 0)], P['acer'], (0, -1.6, 1.6), 6, up=True)
sphere('antena_llum', (0, -1.6, 3.25), 0.07, P['ull'])
finish('guarda', ao_distance=0.8, cam_dir=(-1.0, 1.0, 0.6))
