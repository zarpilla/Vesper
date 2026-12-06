"""La Gavina, la nau de la jugadora (i, amb un altre color, la de l'Iri i la Vet). Vegeu comu.py."""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix  # noqa: E402

from comu import (begin, bevel, box, carve, cutter, disc, finish, lathe, make, marker, paleta, prism,  # noqa: E402
                  sphere)

begin('Gavina')
P = paleta()
WHITE, CORAL, DARK, STEEL, GLASS, FLAME, MINT = (P[k] for k in ('casc', 'coral', 'fosc', 'acer', 'vidre', 'flama', 'junta'))

# ─── El fuselatge ──────────────────────────────────────────────────────────────
bm = bmesh.new()
N = 8
profile = [(-5.0, 1.0, 0.85), (-4.4, 1.3, 1.05), (-3.0, 1.42, 1.15), (-1.0, 1.52, 1.22), (1.5, 1.44, 1.15),
           (3.4, 1.18, 0.95), (5.0, 0.78, 0.62), (6.2, 0.36, 0.3)]
rings = []
for y, rx, rz in profile:
    ring = []
    for i in range(N):
        a = 2 * math.pi * i / N + math.pi / N
        x, z = math.cos(a) * rx, math.sin(a) * rz
        if z < 0:
            z *= 0.75
        ring.append(bm.verts.new((x, y, z)))
    rings.append(ring)
for r1, r2 in zip(rings, rings[1:]):
    for i in range(N):
        bm.faces.new((r1[i], r1[(i + 1) % N], r2[(i + 1) % N], r2[i]))
tip = bm.verts.new((0, 6.95, 0.05))
for i in range(N):
    bm.faces.new((rings[-1][i], rings[-1][(i + 1) % N], tip))
tail = bm.faces.new(list(reversed(rings[0])))
# La cua: un rebaix fosc on hi ha el motor principal.
bmesh.ops.inset_individual(bm, faces=[tail], thickness=0.22)
ext = bmesh.ops.extrude_face_region(bm, geom=[tail])
bmesh.ops.delete(bm, geom=[tail], context='FACES_ONLY')
moved = [v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)]
bmesh.ops.translate(bm, verts=moved, vec=(0, 0.45, 0))
for f in ext['geom']:
    if isinstance(f, bmesh.types.BMFace):
        f.material_index = 1
        for e in f.edges:
            for lf in e.link_faces:
                if -4.99 < lf.calc_center_median().y < -4.5:
                    lf.material_index = 1
fus = make('fuselatge', bm, [WHITE, DARK])

# Ranures de panell, preses d'aire als costats i reixetes a la cua.
cuts = [cutter((0, y, 1.33), (3.6, 0.07, 0.5), mat=DARK) for y in (-2.3, 0.4, 3.2)]
cuts += [cutter((s * 1.55, 1.1, 0.15), (0.6, 1.7, 0.5), (0, 0, s * 0.12), mat=DARK) for s in (-1, 1)]
cuts += [cutter((s * 1.42, -3.4 + k * 0.32, 0.45), (0.3, 0.11, 0.42), mat=DARK) for s in (-1, 1) for k in range(5)]
carve(fus, cuts)
bevel(fus, 0.035, 30)

# Cabina
bm = bmesh.new()
bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=8, radius=1)
bmesh.ops.scale(bm, vec=(0.86, 2.3, 0.78), verts=bm.verts)
bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 2.5, 0.92))
make('cabina', bm, [GLASS])
box('cabina_marc', (0, 2.5, 1.66), (0.1, 2.0, 0.09), DARK, 0.02)
box('cabina_marc2', (0, 1.4, 1.55), (1.3, 0.12, 0.12), DARK, 0.02)


# ─── Ales ──────────────────────────────────────────────────────────────────────
def wing_taper(x):
    return 1 - 0.45 * max(0.0, (abs(x) - 1.1) / 5.5)


for s in (-1, 1):
    inner = [(1.1, 2.4), (5.4, -0.13), (5.4, -2.46), (1.1, -2.3)]
    tipp = [(5.4, -0.13), (6.2, -0.6), (6.6, -2.5), (5.4, -2.46)]
    w = make(f'ala{s}', prism([(s * x, y) for x, y in inner], -0.25, 0.36, wing_taper), [WHITE])
    carve(w, [cutter((s * 3.3, -1.75, 0.0), (4.0, 0.07, 0.4), mat=DARK),
              cutter((s * 3.3, 0.9, -0.02), (0.07, 1.6, 0.4), (0, 0, s * -0.53), mat=DARK)])
    bevel(w, 0.03)
    t = make(f'ala_punta{s}', prism([(s * x, y) for x, y in tipp], -0.25, 0.42, wing_taper), [CORAL])
    bevel(t, 0.03)
    lathe(f'cano{s}', [(0, 4.6), (0.13, 4.6), (0.13, 4.3), (0.09, 4.25), (0.09, 2.6), (0.18, 2.5), (0.18, 2.0), (0, 2.0)],
          STEEL, (s * 1.75, 0, -0.28), 8)
    marker(f'cano_{"e" if s < 0 else "d"}', (s * 1.75, 4.7, -0.28))
    lathe(f'contenidor{s}', [(0, 1.4), (0.16, 1.2), (0.3, 0.7), (0.3, -1.0), (0.22, -1.3), (0, -1.3)], WHITE, (s * 4.1, -0.6, -0.78), 8)
    box(f'pilo{s}', (s * 4.1, -0.6, -0.5), (0.12, 1.2, 0.3), DARK, 0.02)
    sphere(f'llum{s}', (s * 6.62, -1.6, -0.25), 0.13, P['estribord'] if s > 0 else P['babord'])

# Escut de la Junta damunt l'ala esquerra
bpy.ops.mesh.primitive_torus_add(major_radius=0.45, minor_radius=0.07, major_segments=18, minor_segments=4, location=(-3.9, -0.9, -0.08))
logo = bpy.context.active_object
logo.name = 'logo'
logo.scale.z = 0.4
logo.data.materials.append(MINT)
logo.parent = bpy.data.objects['Gavina']
disc('logo_centre', (-3.9, -0.9, -0.065), 0.16, MINT, facing='+Z')

# ─── Motors ────────────────────────────────────────────────────────────────────
for s in (-1, 1):
    lathe(f'motor{s}', [(0, 2.4), (0.42, 2.0), (0.62, 1.2), (0.64, -1.4), (0.8, -1.75), (0.74, -2.1), (0.52, -2.1), (0.44, -1.6)],
          STEEL, (s * 2.05, -3.1, -0.35), 10)
    lathe(f'motor_anell{s}', [(0.66, 0.4), (0.7, 0.3), (0.7, -0.3), (0.66, -0.4)], CORAL, (s * 2.05, -3.4, -0.35), 10)
    disc(f'flama{s}', (s * 2.05, -4.65, -0.35), 0.46, FLAME)
    marker(f'sortida_{"e" if s < 0 else "d"}', (s * 2.05, -4.9, -0.35))
    box(f'suport{s}', (s * 1.4, -3.0, -0.3), (0.9, 1.9, 0.28), DARK, 0.03)
    for k in (-1, 1):
        box(f'aleta_motor{s}{k}', (s * 2.05 + k * 0.62, -3.6, -0.35), (0.06, 1.2, 0.5), DARK, 0.01)
disc('flama_cua', (0, -4.6, -0.02), 0.55, FLAME, segs=8)
marker('sortida_cua', (0, -4.8, -0.02))

# ─── Aletes de cua ─────────────────────────────────────────────────────────────
for s in (-1, 1):
    for name, poly, mat in (('aleta', [(-2.6, 0), (-4.9, 0), (-5.15, 2.1), (-3.9, 2.1)], WHITE),
                            ('aleta_punta', [(-3.65, 1.65), (-4.95, 1.65), (-5.15, 2.12), (-3.88, 2.12)], CORAL)):
        bm = prism(poly, 0, 0.2 if mat is WHITE else 0.26, plane='YZ')
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(s * 0.38, 3, 'Y'))
        bmesh.ops.translate(bm, verts=bm.verts, vec=(s * 0.55, 0, 0.85))
        bevel(make(f'{name}{s}', bm, [mat]), 0.025)

# ─── Detalls al llom ──────────────────────────────────────────────────────────
random.seed(11)
for i in range(10):
    w, ln = 0.2 + random.random() * 0.45, 0.25 + random.random() * 0.8
    x = (random.random() - 0.5) * 1.1
    y = -4.0 + random.random() * 3.6
    box(f'peca{i}', (x, y, 1.12 + random.random() * 0.06), (w, ln, 0.16), DARK if i % 3 else STEEL, 0.02)
lathe('antena', [(0, 1.5), (0.04, 1.5), (0.04, 0), (0.1, 0), (0.1, -0.1), (0, -0.1)], STEEL, (0.45, -3.7, 1.15), 6, up=True)

finish('gavina', cam_dir=(-1.0, 0.95, 0.55))
