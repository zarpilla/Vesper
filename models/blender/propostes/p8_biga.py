"""Proposta 8 — Biga i bloc: proa llarga i prima (sensors, ganxo) i a popa un bloc ample amb la cabina i tres motors."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from peces import acaba, comu, cano, greebles, llums, loft, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, lathe, paleta, prism, make, sphere, bevel, tube  # noqa: E402
begin('P8_Biga')
P = paleta()
R = rng(8)

# La biga de proa: llarga i prima, de plaques, amb sensors i el ganxo a la punta.
beam = loft('biga', [(-1.0, 1.1, 0.9, 0.0), (5.4, 0.9, 0.75, 0.0), (6.6, 0.6, 0.5, 0.0)], P['casc'], 0.25)
comu.carve(beam, [cutter((0, y, 0.45), (0.9, 0.06, 0.15), mat=P['fosc']) for y in (0.8, 2.4, 4.0)])
for k, y in enumerate((1.6, 3.2)):
    box(f'abraçadora{k}', (0, y, 0), (1.2, 0.3, 1.0), P['fosc'], 0.02)
box('franja', (0, 4.8, 0), (0.95, 0.35, 0.8), P['coral'], 0.02)
box('sensor', (0, 6.1, 0.4), (0.4, 0.6, 0.25), P['fosc'], 0.02)
sphere('sensor_ull', (0, 6.3, 0.55), 0.15, P['junta'])
lathe('ganxo', [(0, 0), (0.18, 0), (0.18, 0.5), (0.3, 0.6), (0.3, 0.8), (0, 0.8)], P['acer'], (0, 6.6, -0.05), 8)
# El bloc de popa: ample, amb la cabina damunt (la T).
blk = loft('bloc', [(-4.6, 5.6, 1.8, 0.2), (-4.0, 6.0, 2.0, 0.2), (-1.0, 6.0, 2.0, 0.2), (0.0, 4.6, 1.6, 0.15)], P['casc'], 0.5)
comu.carve(blk, [cutter((s * x, -2.5, 1.2), (0.07, 3.0, 0.2), mat=P['fosc']) for s in (-1, 1) for x in (1.2, 2.2)] +
           [cutter((s * 3.0, -2.6 + k * 0.32, 0.2), (0.3, 0.12, 1.0), mat=P['fosc']) for s in (-1, 1) for k in range(5)])
loft('cabina', [(-2.6, 2.0, 0.9, 1.55), (-0.2, 2.0, 0.9, 1.55), (0.6, 1.5, 0.6, 1.45)], P['casc'], 0.3)
box('vidre', (0, 0.4, 1.6), (1.4, 0.3, 0.36), P['vidre'], 0.02, rot=(0.7, 0, 0))
for s in (-1, 1):
    box(f'vidre_lat{s}', (s * 1.01, -0.8, 1.62), (0.05, 1.4, 0.34), P['vidre'], 0.01)
    box(f'puntal{s}', (s * 2.9, -2.3, 0.2), (0.25, 3.6, 2.1), P['coral' if s < 0 else 'coral'], 0.02)
# Tres motors en línia a la popa.
for x in (-2.0, 0.0, 2.0):
    motor(f'motor{x}', (x, -4.6, 0.2), 0.62, 0.2, P, anell=False, side=f'_{x}')
for s in (-1, 1):
    rcs(f'rcs{s}', (s * 3.15, -0.6, 0.8), P, (s, 0, 0))
    rcs(f'rcsf{s}', (s * 0.65, 5.4, 0), P, (s, 0, 0))
cano('canoE', (-1.8, 0.2, -0.4), P, 1.2)
cano('canoD', (1.8, 0.2, -0.4), P, 1.2)
cano('canoC', (0, 5.0, -0.55), P, 0.8)
greebles('bloc', R, -2.6, 2.6, -4.2, -2.8, 1.2, 10, P)
lathe('antena', [(0, 1.3), (0.04, 1.3), (0.04, 0), (0.1, 0), (0, 0)], P['acer'], (0.7, -2.2, 2.0), 6, up=True)
llums(P, (-3.1, -1.0, 0.6), (3.1, -1.0, 0.6))

acaba('p8_biga')
