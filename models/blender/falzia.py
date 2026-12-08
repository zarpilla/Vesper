"""La Falzia: la nau ràpida de la Confraria (correu, missatges, carreres). Ales de falç, un sol motor gros, poc escut. Vegeu comu.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402

from comu import begin, bevel, box, carve, cutter, disc, finish, lathe, make, marker, paleta, prism, sphere  # noqa: E402

begin('Falzia')
P = paleta()
WHITE, CORAL, DARK, STEEL, GLASS, FLAME = (P[k] for k in ('casc', 'coral', 'fosc', 'acer', 'vidre', 'flama'))

# El cos: una agulla.
body = lathe('cos', [(0, 7.6), (0.3, 6.6), (0.7, 4.0), (0.9, 1.0), (0.92, -1.5), (0.8, -3.2), (0.0, -3.3)], WHITE, segs=8, scale=(1, 1, 0.8))
carve(body, [cutter((0, y, 0.72), (2.0, 0.06, 0.3), mat=DARK) for y in (-1.6, 0.6)])
bevel(body, 0.03, 30)
lathe('cabina', [(0, 4.3), (0.3, 3.9), (0.48, 3.0), (0.45, 1.8), (0.0, 1.3)], GLASS, (0, 0, 0.5), 8, scale=(1, 1, 0.75))
box('franja', (0, 5.4, 0.42), (0.5, 1.6, 0.12), CORAL, 0.02)

# Ales de falç, cap enrere.
for s in (-1, 1):
    wing = [(0.6, 1.0), (2.6, -0.6), (5.4, -3.4), (6.5, -5.6), (4.4, -4.1), (2.0, -2.6), (0.6, -2.3)]
    w = make(f'ala{s}', prism([(s * x, y) for x, y in wing], -0.15, 0.2, lambda x: 1 - 0.5 * min(1, abs(x) / 6.5)), [WHITE])
    carve(w, [cutter((s * 2.6, -1.6, -0.15), (2.6, 0.06, 0.4), (0, 0, s * 0.5), mat=DARK)])
    bevel(w, 0.02)
    tip = [(5.2, -3.3), (6.5, -5.6), (5.0, -4.6)]
    bevel(make(f'ala_punta{s}', prism([(s * x, y) for x, y in tip], -0.15, 0.26), [CORAL]), 0.02)
    canard = [(0.6, 4.6), (1.7, 3.6), (1.7, 3.2), (0.6, 3.5)]
    bevel(make(f'canard{s}', prism([(s * x, y) for x, y in canard], 0.0, 0.14), [CORAL]), 0.015)
    sphere(f'llum{s}', (s * 6.5, -5.6, -0.1), 0.12, P['estribord'] if s > 0 else P['babord'])

# L'aleta de cua.
fin = prism([(-0.8, 0.4), (-3.0, 0.4), (-3.5, 2.3), (-2.4, 2.3)], 0, 0.16, plane='YZ')
bevel(make('aleta', fin, [WHITE]), 0.015)
fin2 = prism([(-2.2, 1.85), (-3.4, 1.85), (-3.5, 2.32), (-2.35, 2.32)], 0, 0.22, plane='YZ')
bevel(make('aleta_punta', fin2, [CORAL]), 0.015)

# Un motor gros.
lathe('motor', [(0.0, -2.0), (0.8, -2.4), (0.95, -4.4), (1.05, -4.9), (0.85, -5.2), (0.6, -5.0)], STEEL, (0, 0, -0.05), 10)
lathe('motor_anell', [(0.97, -3.2), (1.0, -3.3), (1.0, -3.8), (0.97, -3.9)], CORAL, (0, 0, -0.05), 10)
disc('flama', (0, -4.9, -0.05), 0.62, FLAME)
marker('sortida', (0, -5.3, -0.05))

finish('falzia', ao_distance=0.8, cam_dir=(-1.0, 0.9, 0.6))
