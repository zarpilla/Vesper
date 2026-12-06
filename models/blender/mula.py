"""La Mula: la nau de càrrega. Una cabina al davant, un llom amb sis contenidors enganxats i quatre motors. Lenta i
forta. Els contenidors són a part (`carrega*`): el joc els amaga quan va buida. Vegeu comu.py."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from comu import begin, bevel, box, carve, cutter, disc, finish, group, lathe, marker, paleta, sphere  # noqa: E402

begin('Mula')
P = paleta()
WHITE, CORAL, DARK, STEEL, GLASS, FLAME, BOX, CREAM, MINT = (P[k] for k in ('casc', 'coral', 'fosc', 'acer', 'vidre', 'flama', 'contenidor', 'crema', 'junta'))

# La cabina.
cab = lathe('cabina', [(0, 9.4), (1.0, 9.0), (1.7, 7.9), (1.9, 6.4), (1.9, 5.0), (0, 4.9)], WHITE, segs=8, scale=(1, 1, 0.85))
carve(cab, [cutter((0, 8.55, 0.75), (2.6, 0.9, 0.55), (-0.5, 0, 0), mat=GLASS)])
bevel(cab, 0.03, 30)
box('vidre', (0, 8.45, 0.62), (2.1, 0.55, 0.45), GLASS, 0.03, rot=(-0.5, 0, 0))
box('franja', (0, 6.0, 1.45), (1.2, 1.4, 0.2), CORAL, 0.03)

# El llom i la bigueta dels contenidors.
box('llom', (0, -1.2, 0), (1.3, 13.6, 1.2), STEEL, 0.04)
for y in (3.6, 0.0, -3.6, -6.9):
    box(f'costella{y}', (0, y, 0), (5.4, 0.35, 0.35), DARK, 0.03)

# Sis contenidors (tres per banda).
colors = [BOX, CORAL, CREAM, BOX, CREAM, BOX]
k = 0
for s in (-1, 1):
    for y in (2.0, -1.6, -5.2):
        g = group(f'carrega{k}')
        c = box(f'contenidor{k}', (s * 1.85, y, 0), (2.3, 3.2, 2.3), colors[k], 0.05, parent=g)
        carve(c, [cutter((s * 1.85, y + d, 0), (2.5, 0.08, 2.5), mat=DARK) for d in (-0.9, 0.0, 0.9)])
        k += 1

# El bloc dels motors, amb quatre toveres.
eng = box('bloc_motors', (0, -8.6, 0), (4.4, 2.2, 2.4), WHITE, 0.06)
carve(eng, [cutter((s * 2.2, -8.6, 0), (0.3, 1.6, 1.6), mat=DARK) for s in (-1, 1)])
for i, (x, z) in enumerate(((-1.2, 0.65), (1.2, 0.65), (-1.2, -0.65), (1.2, -0.65))):
    lathe(f'motor{i}', [(0.0, -9.4), (0.5, -9.6), (0.62, -10.6), (0.5, -10.8), (0.36, -10.6)], STEEL, (x, 0, z), 8)
    disc(f'flama{i}', (x, -10.6, z), 0.42, FLAME, segs=8)
    marker(f'sortida{i}', (x, -10.9, z))
for s in (-1, 1):
    sphere(f'llum{s}', (s * 2.3, -8.6, 1.15), 0.14, P['estribord'] if s > 0 else P['babord'])
    sphere(f'senyal{s}', (s * 1.0, 9.0, -0.6), 0.12, MINT)
lathe('antena', [(0, 1.2), (0.03, 1.2), (0.03, 0), (0.1, 0), (0, -0.1)], STEEL, (0.5, 6.0, 1.5), 6, up=True)

finish('mula', ao_distance=1.0, cam_dir=(-1.0, 0.8, 0.6))
