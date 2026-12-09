"""El Martell: el cap de patrulla de la Kessel. Cos llarg amb costelles i una espina de punxes, i un cap ample amb un ull
a cada punta: veu de més lluny i aguanta més. Vegeu guarda.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from guardes import kessel, punxa  # noqa: E402
from naus import cano, greebles, loft, motor, rng  # noqa: E402
from comu import begin, finish, box, carve, cutter, sphere  # noqa: E402

begin('GuardaMartell')
P = kessel()
R = rng(33)

# El cos: llarg, alt i estret, amb costelles.
body = loft('cos', [(-3.8, 1.2, 1.3, 0.0), (-2.6, 1.7, 1.8, 0.05), (0.5, 1.9, 1.9, 0.1), (2.3, 1.5, 1.4, 0.05)], P['draga'], 0.45)
carve(body, [cutter((0, y, 0.1), (2.2, 0.07, 2.4), mat=P['fosc']) for y in (-2.0, -1.0, 0.0, 1.0)])
# El martell: una biga ampla i plana, una mica corbada cap avall a les puntes.
loft('martell', [(2.2, 1.8, 0.9, 0.2), (2.7, 1.8, 0.9, 0.2)], P['draga'], 0.3)
for s in (-1, 1):
    loft(f'martell{s}', [(2.0, 2.6, 0.7, 0.15), (3.3, 2.3, 0.55, 0.1)], P['draga2'], 0.25, x=s * 1.9)
    loft(f'martell_punta{s}', [(2.1, 1.2, 0.9, 0.05), (3.2, 1.0, 0.8, 0.0)], P['draga'], 0.3, x=s * 3.6)
    sphere(f'ull{s}', (s * 3.85, 3.05, 0.05), 0.3, P['ull'], 2)
    box(f'cella{s}', (s * 3.7, 3.05, 0.42), (0.8, 0.5, 0.12), P['fosc'], 0.02, rot=(0, s * 0.25, 0))
    cano(f'cano{"E" if s < 0 else "D"}', (s * 1.7, 1.6, -0.45), P, 1.4)
    box(f'reixa{s}', (s * 1.9, 3.3, 0.15), (1.6, 0.12, 0.3), P['fosc'], 0.01)
loft('morro', [(2.5, 1.4, 1.0, 0.2), (3.7, 0.9, 0.6, 0.15)], P['draga2'], 0.3)
# Una espina de sensors al llom (no una aleta) i el ventre ple de peces.
for k, y in enumerate((-2.8, -2.0, -1.2, -0.4, 0.4, 1.2)):
    punxa(f'espina{k}', (0, y, 0.95), 0.18, 0.75 - abs(k - 2) * 0.08, P['acer'], segs=4)
greebles('ventre', R, -0.7, 0.7, -3.2, 1.8, -0.98, 10, P, h=-0.12)
# Tres motors en triangle, a la popa.
for k, (x, z) in enumerate(((-0.55, -0.3), (0.55, -0.3), (0, 0.5))):
    motor(f'motor{k}', (x, -3.7, z), 0.42, 0.6, P, side=f'_{k}')
finish('guarda_martell', ao_distance=0.8, cam_dir=(-1.0, 1.0, 0.6))
