"""La Bessona, la nau de la jugadora (i, amb un altre color, la de l'Iri i la Vet). Vegeu comu.py.

Un catamarà d'aigua (la proposta 6 de la tasca 945): dos bucs llargs, que són els dipòsits, units per un pont amb la
cabina al mig. Cada buc porta el seu motor a popa; el remolc penja entre els dos bucs. No té ales: és una nau de
feina, no un avió.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh  # noqa: E402

from comu import (begin, bevel, box, carve, cutter, disc, finish, lathe, make, marker, paleta, sphere)  # noqa: E402

begin('Bessona')
P = paleta()
WHITE, CORAL, DARK, STEEL, GLASS, FLAME, MINT = (P[k] for k in ('casc', 'coral', 'fosc', 'acer', 'vidre', 'flama', 'junta'))


def ring(cx, cz, w, h, c):
    """Un rectangle amb els cantons aixamfranats (8 punts)."""
    a, b = w / 2, h / 2
    c = min(c, a * 0.9, b * 0.9)
    return [(cx + a - c, cz + b), (cx + a, cz + b - c), (cx + a, cz - b + c), (cx + a - c, cz - b),
            (cx - a + c, cz - b), (cx - a, cz - b + c), (cx - a, cz + b - c), (cx - a + c, cz + b)]


def loft(name, secs, mat, chamfer=0.35, x=0.0):
    """Un buc fet de seccions (y, ample, alt, z) de cantons aixamfranats, de la popa a la proa."""
    bm = bmesh.new()
    rings = [[bm.verts.new((px, y, pz)) for px, pz in ring(x, z, w, h, chamfer)] for y, w, h, z in secs]
    for r1, r2 in zip(rings, rings[1:]):
        for i in range(8):
            bm.faces.new((r1[i], r1[(i + 1) % 8], r2[(i + 1) % 8], r2[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return make(name, bm, [mat])


HX = 2.35        # on són els bucs (a banda i banda)
L0, L1 = -5.0, 5.6  # de la popa a la proa

# ─── Els dos bucs (els dipòsits d'aigua) ───────────────────────────────────────
for s in (-1, 1):
    x = s * HX
    h = loft(f'buc{s}', [(L0, 1.45, 1.35, 0), (L0 + 0.5, 1.7, 1.6, 0), (2.6, 1.75, 1.65, 0.02), (4.2, 1.35, 1.2, -0.1),
                         (L1, 0.62, 0.5, -0.22)], WHITE, 0.45, x=x)
    cuts = [cutter((x, y, 0.84), (1.4, 0.06, 0.2), mat=DARK) for y in (-3.2, -1.4, 0.6, 2.4)]
    cuts += [cutter((x + s * 0.88, -4.0 + k * 0.3, 0.05), (0.12, 0.11, 0.75), mat=DARK) for k in range(5)]
    cuts += [cutter((x + s * 0.88, 1.5, -0.1), (0.1, 1.4, 0.08), mat=DARK)]
    carve(h, cuts)
    bevel(h, 0.04, 30)
    # El corall: una franja a la proa de cada buc (el color del pilot).
    box(f'franja{s}', (x, 3.4, -0.01), (1.62, 0.3, 1.5), CORAL, 0.02)
    # Quilla i patins d'atracament a sota.
    box(f'quilla{s}', (x, -0.6, -0.86), (0.4, 6.4, 0.16), DARK, 0.02)
    # Vàlvules d'aigua i el seu tub, a sobre.
    for k, y in enumerate((-2.4, -0.4)):
        lathe(f'valvula{s}{k}', [(0, 0.36), (0.18, 0.36), (0.18, 0.08), (0.3, 0.08), (0.3, -0.05), (0, -0.05)], STEEL,
              (x + s * 0.15, y, 0.85), 8, up=True)
        box(f'volant{s}{k}', (x + s * 0.15, y, 1.24), (0.42, 0.06, 0.06), CORAL if k else DARK, 0.0)
    box(f'tub{s}', (x - s * 0.35, -1.4, 0.9), (0.14, 4.2, 0.14), STEEL, 0.02)
    # Propulsors de maniobra: un bloc a cada cantonada de fora.
    for y in (-4.2, 3.0):
        box(f'rcs{s}{y}', (x + s * 0.92, y, 0.35), (0.3, 0.4, 0.32), DARK, 0.03)
        box(f'rcs_b{s}{y}', (x + s * 1.1, y, 0.35), (0.08, 0.14, 0.14), STEEL, 0)
    # El motor de popa: carcassa, anell de corall, tovera i flama.
    lathe(f'motor{s}', [(0, 0.3), (0.5, 0.3), (0.62, 0.1), (0.62, -0.55), (0.52, -0.7), (0, -0.7)], STEEL, (x, L0, 0), 12)
    lathe(f'motor_anell{s}', [(0.64, 0.12), (0.66, 0.05), (0.66, -0.05), (0.64, -0.12)], CORAL, (x, L0 - 0.25, 0), 12)
    lathe(f'tovera{s}', [(0.32, 0), (0.4, -0.25), (0.55, -0.6), (0.62, -0.85), (0.56, -0.85), (0.48, -0.6),
                         (0.34, -0.25), (0.26, 0)], DARK, (x, L0 - 0.7, 0), 12)
    disc(f'flama{s}', (x, L0 - 1.0, 0), 0.3, FLAME, segs=12)
    marker(f'sortida_{"e" if s < 0 else "d"}', (x, L0 - 1.6, 0))
    # Llums de posició a la punta de cada buc.
    sphere(f'llum{s}', (x + s * 0.5, 4.4, 0.25), 0.12, P['estribord'] if s > 0 else P['babord'])

# ─── El pont entre els bucs, amb la cabina ─────────────────────────────────────
box('pont', (0, 0.4, 0.12), (3.3, 4.4, 0.5), DARK, 0.04)
pont = box('pont_dalt', (0, 0.4, 0.42), (3.1, 4.2, 0.12), WHITE, 0.02)
carve(pont, [cutter((0, y, 0.48), (3.2, 0.05, 0.1), mat=DARK) for y in (-0.6, 1.4)])
for s in (-1, 1):
    for y in (-1.2, 2.0):
        box(f'costella{s}{y}', (s * 1.55, y, 0.12), (0.3, 0.5, 0.7), STEEL, 0.03)

cab = loft('cabina', [(-0.9, 1.8, 1.05, 0.95), (2.2, 1.9, 1.15, 1.0), (3.2, 1.45, 0.8, 0.9), (3.6, 1.0, 0.5, 0.82)], WHITE, 0.34)
carve(cab, [cutter((0, 0.6, 1.58), (2.0, 0.05, 0.1), mat=DARK)])
bevel(cab, 0.035, 30)
# Finestres: un vidre gran al davant (inclinat) i una franja a cada costat.
box('vidre', (0, 3.05, 1.12), (1.35, 0.42, 0.44), GLASS, 0.02, rot=(0.62, 0, 0))
box('vidre_marc', (0, 3.02, 1.12), (0.08, 0.46, 0.5), DARK, 0.0, rot=(0.62, 0, 0))
for s in (-1, 1):
    box(f'vidre_lat{s}', (s * 0.96, 1.7, 1.1), (0.05, 1.3, 0.36), GLASS, 0.01)
box('cabina_sostre', (0, 0.6, 1.6), (1.1, 1.6, 0.14), DARK, 0.02)
# On mira la pilot (la vista des de la cabina).
marker('cabina', (0, 2.55, 1.15))

# Escut de la Confraria al sostre del pont.
bpy = __import__('bpy')
bpy.ops.mesh.primitive_torus_add(major_radius=0.36, minor_radius=0.06, major_segments=18, minor_segments=4, location=(0, -1.2, 0.5))
logo = bpy.context.active_object
logo.name = 'logo'
logo.scale.z = 0.4
logo.data.materials.append(MINT)
logo.parent = bpy.data.objects['Bessona']
disc('logo_centre', (0, -1.2, 0.51), 0.13, MINT, facing='+Z')

# ─── El remolc: una travessa a popa, entre els bucs, i el ganxo ────────────────
box('travessa', (0, -3.9, 0.15), (3.4, 0.5, 0.35), DARK, 0.03)
lathe('torn', [(0, 0.5), (0.3, 0.5), (0.3, 0.42), (0.22, 0.42), (0.22, -0.42), (0.3, -0.42), (0.3, -0.5), (0, -0.5)], STEEL,
      (0, -3.9, 0.55), 10, rot=(0, 0, math.pi / 2))
lathe('ganxo', [(0, 0), (0.18, 0), (0.18, -0.7), (0.28, -0.8), (0.28, -1.0), (0, -1.0)], STEEL, (0, -4.15, 0.1), 8)

# ─── Els canons, sota el pont (només per defensar-se) ──────────────────────────
for s in (-1, 1):
    lathe(f'cano{s}', [(0, 3.6), (0.1, 3.6), (0.1, 3.3), (0.07, 3.25), (0.07, 1.8), (0.16, 1.7), (0.16, 1.2), (0, 1.2)],
          STEEL, (s * 0.7, 0, -0.25), 8)
    box(f'cano_suport{s}', (s * 0.7, 1.5, -0.08), (0.24, 0.8, 0.2), DARK, 0.02)
    marker(f'cano_{"e" if s < 0 else "d"}', (s * 0.7, 3.7, -0.25))

# ─── Detalls ───────────────────────────────────────────────────────────────────
random.seed(6)
for i in range(8):
    w, ln = 0.2 + random.random() * 0.4, 0.25 + random.random() * 0.6
    box(f'peca{i}', ((random.random() - 0.5) * 2.4, -1.5 + random.random() * 1.0, 0.52), (w, ln, 0.12),
        DARK if i % 3 else STEEL, 0.015)
lathe('antena', [(0, 1.3), (0.04, 1.3), (0.04, 0), (0.1, 0), (0, 0)], STEEL, (0.4, -0.2, 1.62), 6, up=True)
lathe('antena2', [(0, 0.7), (0.03, 0.7), (0.03, 0), (0.08, 0), (0, 0)], STEEL, (-0.4, 0.0, 1.62), 6, up=True)

finish('bessona', cam_dir=(-1.0, 0.95, 0.55), lens=38)
