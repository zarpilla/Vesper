"""Proposta 7 — Llanxa blindada: buc baix i massís de plaques, cabina encastada, motors integrats a popa."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from peces import acaba, comu, cano, greebles, llums, loft, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, lathe, paleta, prism, make, sphere, bevel, tube  # noqa: E402
begin('P7_Llanxa')
P = paleta()
R = rng(7)

# Buc ample i baix, amb una proa de falca (no punxeguda) i la popa tallada.
hull = loft('buc', [(-4.4, 4.0, 1.5, 0.0), (-3.8, 4.4, 1.9, 0.05), (1.4, 4.4, 2.0, 0.1), (3.6, 3.6, 1.6, 0.0),
                    (4.8, 2.4, 0.8, -0.2)], P['casc'], 0.55)
cuts = [cutter((0, y, 1.1), (4.6, 0.07, 0.2), mat=P['fosc']) for y in (-2.6, -0.6, 1.3)]
cuts += [cutter((x, -1.6, 1.1), (0.07, 5.0, 0.2), mat=P['fosc']) for x in (-1.2, 1.2)]
cuts += [cutter((s * 2.2, -2.8 + k * 0.32, 0.2), (0.3, 0.12, 0.8), mat=P['fosc']) for s in (-1, 1) for k in range(6)]
cuts += [cutter((s * 1.3, 0.4, 1.1), (0.7, 1.4, 0.3), mat=P['fosc']) for s in (-1, 1)]
comu.carve(hull, cuts)
# Plaques de blindatge sobreposades als flancs.
for s in (-1, 1):
    for k, y in enumerate((-2.6, -0.4, 1.8)):
        box(f'placa{s}{k}', (s * 2.23, y, -0.25), (0.12, 1.9, 0.9), P['casc' if k != 1 else 'coral'], 0.03)
# Cabina encastada: una franja de vidre baixa i un marc.
loft('cabina', [(1.2, 2.2, 0.7, 1.1), (3.0, 2.2, 0.7, 1.05), (3.6, 1.6, 0.4, 0.95)], P['fosc'], 0.25)
box('vidre', (0, 3.25, 1.18), (1.7, 0.35, 0.28), P['vidre'], 0.02, rot=(0.9, 0, 0))
for s in (-1, 1):
    box(f'vidre_lat{s}', (s * 1.11, 2.1, 1.18), (0.05, 1.4, 0.26), P['vidre'], 0.01)
# Popa: tres toveres integrades en un rebaix fosc.
box('rebaix', (0, -4.42, 0.0), (3.4, 0.2, 1.2), P['fosc'], 0.02)
for x, z, r in ((-1.1, 0.0, 0.45), (1.1, 0.0, 0.45), (0, 0.15, 0.55)):
    motor(f'motor{x}', (x, -4.3, z), r, 0.1, P, anell=False, side=f'_{x}')
# Gòndoles de maniobra als costats i reixes, antenes.
for s in (-1, 1):
    box(f'gondola{s}', (s * 2.55, -1.0, -0.45), (0.55, 1.4, 0.55), P['fosc'], 0.04)
    motor(f'manio{s}', (s * 2.55, -1.6, -0.45), 0.22, 0.1, P, bell=False, anell=False, side=f'_m{s}')
    rcs(f'rcs{s}', (s * 1.85, 3.6, 0.2), P, (s, 0, 0))
for k, (x, h) in enumerate(((-1.4, 1.6), (-1.1, 1.0), (1.5, 1.3))):
    lathe(f'antena{k}', [(0, h), (0.03, h), (0.03, 0), (0.09, 0), (0, 0)], P['acer'], (x, -3.6, 1.05), 6, up=True)
box('sensor', (0, -0.6, 1.25), (0.9, 0.9, 0.35), P['fosc'], 0.04)
sphere('sensor_ull', (0, -0.6, 1.5), 0.25, P['junta'])
cano('canoE', (-1.4, 3.8, -0.5), P, 1.2)
cano('canoD', (1.4, 3.8, -0.5), P, 1.2)
cano('canoC', (0, 4.5, -0.6), P, 0.8)
greebles('llom', R, -1.8, 1.8, -3.8, -1.4, 1.02, 12, P)
llums(P, (-2.3, 3.3, 0.6), (2.3, 3.3, 0.6))

acaba('p7_llanxa')
