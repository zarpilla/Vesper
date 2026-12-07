"""La Vespa: la nau que pica (proposta 8 de la tasca 945). Una biga llarga i prima al davant, que és el fibló (la marca
`cano`: el pols que apaga els motors d'una guarda), i a popa un bloc ample, a franges grogues i fosques, amb la cabina i
tres motors."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from naus import comu, cano, greebles, llums, loft, mida, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, finish, lathe, make, marker, paleta, sphere, tube  # noqa: E402
begin('Vespa')
P = paleta()
R = rng(8)
GROC, MAT = P['groc'], P['mat']

beam = loft('biga', [(-1.0, 1.1, 0.9, 0.0), (5.4, 0.9, 0.75, 0.0), (6.6, 0.6, 0.5, 0.0)], MAT, 0.25)
for k, y in enumerate((0.6, 2.0, 3.4, 4.8)):
    box(f'anell{k}', (0, y, 0), (1.15, 0.5, 0.95), GROC, 0.02)
# El fibló: una agulla a la punta, amb el pols de menta.
lathe('fiblo', [(0, 1.6), (0.06, 1.4), (0.14, 0.4), (0.26, 0), (0, 0)], P['acer'], (0, 6.6, 0), 8)
sphere('fiblo_llum', (0, 7.6, 0), 0.12, P['junta'])
marker('cano', (0, 8.3, 0))
blk = loft('bloc', [(-4.6, 5.6, 1.8, 0.2), (-4.0, 6.0, 2.0, 0.2), (-1.0, 6.0, 2.0, 0.2), (0.0, 4.6, 1.6, 0.15)], GROC, 0.5)
# Les franges fosques del bloc (de vespa).
for k, y in enumerate((-3.6, -2.4, -1.2)):
    box(f'franja{k}', (0, y, 0.2), (6.08, 0.5, 2.08), MAT, 0.03)
loft('cabina', [(-2.6, 2.0, 0.9, 1.55), (-0.2, 2.0, 0.9, 1.55), (0.6, 1.5, 0.6, 1.45)], MAT, 0.3)
box('vidre', (0, 0.4, 1.6), (1.4, 0.3, 0.36), P['vidre'], 0.02, rot=(0.7, 0, 0))
for s in (-1, 1):
    box(f'vidre_lat{s}', (s * 1.01, -0.8, 1.62), (0.05, 1.4, 0.34), P['vidre'], 0.01)
    box(f'puntal{s}', (s * 3.05, -2.3, 0.2), (0.2, 3.4, 1.9), P['coral'], 0.02)
    # Ales de vespa: dues làmines fines i transparents (radiadors) que surten del bloc.
    box(f'ala{s}', (s * 4.4, -2.0, 1.0), (2.6, 1.6, 0.05), P['vidre'], 0.0, rot=(0, s * -0.35, s * 0.25))
for x in (-2.0, 0.0, 2.0):
    motor(f'motor{x}', (x, -4.6, 0.2), 0.62, 0.2, P, anell=False, side=f'_{x}')
for s in (-1, 1):
    rcs(f'rcs{s}', (s * 3.15, -0.6, 0.8), P, (s, 0, 0))
greebles('bloc', R, -2.4, 2.4, -4.2, -3.0, 1.2, 6, P)
llums(P, (-3.1, -1.0, 0.6), (3.1, -1.0, 0.6))

mida(12.5)
finish('vespa', ao_distance=0.8, cam_dir=(-1.0, 0.9, 0.7), lens=40)
