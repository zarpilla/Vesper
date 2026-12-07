"""Proposta 4 — Arrossegador: pont alt al davant, coberta oberta amb el torn i la mànega, quatre propulsors."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from peces import acaba, comu, cano, greebles, llums, loft, motor, rcs, rng, rod  # noqa: E402
from comu import begin, box, cutter, disc, lathe, paleta, prism, make, sphere, bevel, tube  # noqa: E402

begin('P4_Arrossegador')
P = paleta()
R = rng(4)

# Buc de pesquer: proa alta, coberta baixa a popa.
hull = loft('buc', [(-4.6, 3.6, 1.4, -0.3), (-3.6, 3.8, 1.6, -0.3), (1.0, 3.8, 1.8, -0.2), (3.6, 3.2, 2.0, 0.0),
                    (5.0, 1.8, 1.2, 0.1)], P['casc'], 0.45)
comu.carve(hull, [cutter((s * 1.9, y, -0.4), (0.12, 2.0, 0.1), mat=P['fosc']) for s in (-1, 1) for y in (-2.0, 1.5)])
box('franja', (0, 0, -0.95), (3.9, 8.6, 0.25), P['coral'], 0.02)
# Pont alt amb finestres, damunt la proa.
loft('pont', [(1.2, 2.8, 1.6, 1.4), (3.0, 2.8, 1.6, 1.4), (3.5, 2.2, 1.2, 1.3)], P['casc'], 0.3)
box('vidre_front', (0, 3.35, 1.55), (2.1, 0.2, 0.5), P['vidre'], 0.02, rot=(0.5, 0, 0))
for s in (-1, 1):
    box(f'vidre_lat{s}', (s * 1.41, 2.2, 1.6), (0.05, 1.5, 0.45), P['vidre'], 0.01)
box('mastil', (0, 1.6, 2.6), (0.25, 0.25, 1.0), P['acer'], 0.01)
box('mastil_creu', (0, 1.6, 2.95), (1.6, 0.15, 0.15), P['acer'], 0.01)
# Coberta oberta a popa: baranes, el torn (tambor) i la mànega enrotllada, i el pòrtic de remolc.
box('coberta', (0, -2.0, 0.62), (3.3, 4.8, 0.08), P['fosc'], 0.0)
for s in (-1, 1):
    box(f'borda{s}', (s * 1.7, -2.0, 0.9), (0.12, 4.8, 0.5), P['casc'], 0.02)
lathe('torn', [(0, 1.1), (0.7, 1.1), (0.7, 0.9), (0.5, 0.9), (0.5, -0.9), (0.7, -0.9), (0.7, -1.1), (0, -1.1)], P['acer'],
      (0, -1.2, 1.35), 12, rot=(0, 0, math.pi / 2))
lathe('manega_rotllo', [(0.52, 0.85), (0.62, 0.85), (0.62, -0.85), (0.52, -0.85)], P['coral'], (0, -1.2, 1.35), 12, rot=(0, 0, math.pi / 2))
for s in (-1, 1):
    rod(f'portic{s}', (s * 1.5, -4.3, 0.6), (s * 1.2, -4.3, 2.8), 0.2, P['fosc'])
rod('portic_dalt', (-1.3, -4.3, 2.8), (1.3, -4.3, 2.8), 0.22, P['fosc'])
tube('manega', [(0, -1.2, 1.95), (0, -3.0, 2.6), (0, -4.3, 2.65), (0, -4.6, 1.8), (0, -4.8, 0.6)], 0.09, P['coral'])
# Propulsors: dos de principals a popa, sota la coberta, i quatre gòndoles de maniobra a les cantonades.
for s in (-1, 1):
    motor(f'principal{s}', (s * 1.0, -4.5, -0.5), 0.45, 0.4, P, anell=False, side=f'_{s}')
    for y in (-3.6, 3.0):
        motor(f'manio{s}{y}', (s * 2.25, y + 0.5, -0.4), 0.3, 0.8, P, bell=False, side=f'_m{s}{y}')
        box(f'brac{s}{y}', (s * 2.0, y, -0.4), (0.4, 0.5, 0.3), P['fosc'], 0.02)
cano('canoE', (-0.8, 4.4, -0.55), P, 1.0)
cano('canoD', (0.8, 4.4, -0.55), P, 1.0)
greebles('pont', R, -1.0, 1.0, 1.4, 2.8, 2.2, 6, P)
llums(P, (-1.45, 1.4, 2.0), (1.45, 1.4, 2.0))

acaba('p4_arrossegador')
