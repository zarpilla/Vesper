"""L'Ariet: la guarda pesant de la Kessel, a la Draga i a la drassana. Un bloc industrial amb una pala d'envestir plena
de punxes, un focus vermell, franges d'avís i una torreta de dos canons. Lenta, però no s'aparta. Vegeu guarda.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from guardes import kessel, punxa  # noqa: E402
from naus import cano, greebles, loft, motor, rng  # noqa: E402
from comu import begin, finish, bevel, box, carve, cutter, disc, lathe, make, prism  # noqa: E402

begin('GuardaAriet')
P = kessel()
R = rng(44)

# El bloc: alt i quadrat, amb els cantons aixamfranats.
body = loft('bloc', [(-3.6, 2.8, 2.4, 0.0), (2.0, 3.0, 2.6, 0.05), (2.8, 2.6, 2.2, -0.05)], P['draga'], 0.6)
carve(body, [cutter((0, y, 1.3), (3.4, 0.08, 0.3), mat=P['fosc']) for y in (-2.0, 0.0)] +
      [cutter((s * 1.5, -1.2 + k * 0.4, 0.0), (0.2, 0.15, 1.2), mat=P['fosc']) for s in (-1, 1) for k in range(5)])
# Faldons de blindatge als costats.
for s in (-1, 1):
    box(f'falda{s}', (s * 1.62, -0.6, -0.4), (0.25, 5.0, 1.2), P['draga2'], 0.04)
    for k in range(6):
        box(f'franja{s}{k}', (s * 1.76, -2.8 + k * 0.85, -0.4), (0.05, 0.42, 1.0), P['vermell'] if k % 2 else P['crema'], 0, rot=(0.5, 0, 0))
# La pala: una falca ampla al davant, amb punxes.
pala = make('pala', prism([(-1.9, 2.6), (1.9, 2.6), (1.6, 3.9), (-1.6, 3.9)], -0.3, 1.0, plane='XY'), [P['acer']])
bevel(pala, 0.04)
box('pala_front', (0, 3.85, -0.3), (3.4, 0.2, 1.6), P['fosc'], 0.03, rot=(-0.3, 0, 0))
for k in range(7):
    punxa(f'punxa{k}', (-1.5 + k * 0.5, 3.95, -0.3 + (0.35 if k % 2 else -0.35)), 0.13, 0.6, P['acer'], rot=(-1.57, 0, 0))
# El focus vermell, sobre la pala, i la ranura de la cabina blindada.
lathe('focus_carcassa', [(0, 0), (0.5, 0), (0.55, 0.45), (0.45, 0.5)], P['fosc'], (0, 2.65, 0.95), 12)
disc('focus', (0, 3.16, 0.95), 0.42, P['ull'], facing='+Y', segs=12)
box('ranura', (0, 2.7, 1.35), (1.8, 0.15, 0.12), P['ull'], 0)
# La torreta del llom, amb dos canons.
lathe('torreta', [(0, 0), (0.9, 0), (0.9, 0.35), (0.7, 0.6), (0, 0.6)], P['draga2'], (0, -0.6, 1.25), 10, up=True)
box('torreta_cap', (0, -0.4, 2.05), (1.1, 1.3, 0.45), P['fosc'], 0.04)
cano('canoE', (-0.3, -0.2, 2.05), P, 1.8)
cano('canoD', (0.3, -0.2, 2.05), P, 1.8)
greebles('llom', R, -1.2, 1.2, -3.3, -1.8, 1.28, 8, P)
# Quatre motors grossos en quadre.
for sx in (-1, 1):
    for sz in (-1, 1):
        motor(f'motor{sx}{sz}', (sx * 0.8, -3.4, sz * 0.6), 0.48, 0.6, P, side=f'_{sx}{sz}')
finish('guarda_ariet', ao_distance=0.8, cam_dir=(-1.0, 1.0, 0.6))
