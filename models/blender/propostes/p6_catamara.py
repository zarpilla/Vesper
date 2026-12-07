"""Proposta 6 — Catamarà d'aigua: dos bucs-dipòsit paral·lels units per un pont amb la cabina."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from peces import acaba, comu, cano, greebles, llums, loft, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, lathe, paleta, prism, make, sphere, bevel, tube  # noqa: E402
begin('P6_Catamara')
P = paleta()
R = rng(6)

# Els dos bucs: dipòsits d'aigua llargs, de plaques, amb el motor a popa de cadascun.
for s in (-1, 1):
    x = s * 2.3
    h = loft(f'buc{s}', [(-4.4, 1.5, 1.4, 0), (-3.8, 1.7, 1.6, 0), (2.8, 1.7, 1.6, 0), (4.4, 1.2, 1.0, -0.15),
                         (5.2, 0.6, 0.5, -0.25)], P['casc'], 0.45, x=x)
    comu.carve(h, [cutter((x, y, 0.82), (1.3, 0.06, 0.2), mat=P['fosc']) for y in (-2.4, -0.8, 0.8)] +
               [cutter((x + s * 0.86, -3.2 + k * 0.3, 0.0), (0.1, 0.1, 0.8), mat=P['fosc']) for k in range(4)])
    box(f'franja{s}', (x, 3.2, 0), (1.75, 0.3, 1.65), P['coral'], 0.02)
    motor(f'motor{s}', (x, -4.4, 0), 0.6, 0.1, P, anell=False, side=f'_{s}')
    for y in (-3.0, 3.0):
        rcs(f'rcs{s}{y}', (x + s * 0.95, y, 0.3), P, (s, 0, 0))
    # Vàlvules d'aigua a sobre.
    for y in (-2.0, 0.0):
        lathe(f'valvula{s}{y}', [(0, 0.35), (0.2, 0.35), (0.2, 0), (0.3, 0), (0.3, -0.1), (0, -0.1)], P['acer'], (x, y, 0.85), 8, up=True)
# El pont: una ala plana entre els bucs, amb la cabina al mig.
box('pont', (0, 0.6, 0.15), (3.2, 4.0, 0.5), P['fosc'], 0.04)
box('pont_dalt', (0, 0.6, 0.45), (3.0, 3.8, 0.12), P['casc'], 0.02)
cab = loft('cabina', [(-0.6, 1.8, 1.1, 0.9), (2.4, 1.9, 1.2, 0.95), (3.4, 1.4, 0.8, 0.85)], P['casc'], 0.35)
box('vidre', (0, 3.15, 1.1), (1.3, 0.3, 0.42), P['vidre'], 0.02, rot=(0.6, 0, 0))
for s in (-1, 1):
    box(f'vidre_lat{s}', (s * 0.96, 1.6, 1.08), (0.05, 1.2, 0.38), P['vidre'], 0.01)
# El remolc penja entre els bucs, a popa.
rod('travessa', (-1.6, -3.6, 0.3), (1.6, -3.6, 0.3), 0.3, P['fosc'])
lathe('ganxo', [(0, 0), (0.2, 0), (0.2, -0.8), (0.3, -0.9), (0.3, -1.1), (0, -1.1)], P['acer'], (0, -3.7, 0.3), 8)
cano('canoE', (-0.6, 2.4, -0.25), P, 1.6)
cano('canoD', (0.6, 2.4, -0.25), P, 1.6)
greebles('pont', R, -1.3, 1.3, -1.2, -0.7, 0.52, 6, P)
lathe('antena', [(0, 1.2), (0.04, 1.2), (0.04, 0), (0.1, 0), (0, 0)], P['acer'], (0.5, -0.4, 1.5), 6, up=True)
llums(P, (-3.2, 2.0, 0.5), (3.2, 2.0, 0.5))

acaba('p6_catamara')
