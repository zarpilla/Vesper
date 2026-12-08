"""Peces per als models ràpids de les propostes de la nova Bessona (tasca 945). No són del joc: els .glb i els renders
surten a la carpeta que diu OUT_PROP (per defecte, models/propostes/)."""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import comu  # noqa: E402
from comu import bevel, box, disc, lathe, make, marker  # noqa: E402

comu.OUT = os.environ.get('OUT_PROP') or os.path.normpath(os.path.join(comu.HERE, '..', 'propostes'))
os.makedirs(comu.OUT, exist_ok=True)


def ring(cx, cz, w, h, c):
    """Un rectangle amb els cantons aixamfranats (8 punts)."""
    a, b = w / 2, h / 2
    c = min(c, a * 0.9, b * 0.9)
    return [(cx + a - c, cz + b), (cx + a, cz + b - c), (cx + a, cz - b + c), (cx + a - c, cz - b),
            (cx - a + c, cz - b), (cx - a, cz - b + c), (cx - a, cz + b - c), (cx - a + c, cz + b)]


def loft(name, secs, mat, chamfer=0.35, x=0.0, bev=0.04, parent='root'):
    """Un buc fet de seccions (y, ample, alt, z) de cantons aixamfranats, de la popa a la proa."""
    bm = bmesh.new()
    rings = []
    for y, w, h, z in secs:
        rings.append([bm.verts.new((px, y, pz)) for px, pz in ring(x, z, w, h, chamfer)])
    for r1, r2 in zip(rings, rings[1:]):
        for i in range(8):
            bm.faces.new((r1[i], r1[(i + 1) % 8], r2[(i + 1) % 8], r2[i]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    o = make(name, bm, [mat] if not isinstance(mat, list) else mat, parent)
    if bev:
        bevel(o, bev, 30)
    return o


def rod(name, p1, p2, t, mat, parent='root'):
    """Una barra quadrada d'un punt a un altre (gelosies, braços)."""
    p1, p2 = Vector(p1), Vector(p2)
    d = p2 - p1
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(t, d.length, t), verts=bm.verts)
    rot = Vector((0, 1, 0)).rotation_difference(d.normalized()).to_matrix()
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rot)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(p1 + p2) / 2)
    return make(name, bm, [mat], parent)


def motor(name, loc, r, length, P, bell=True, anell=True, side=''):
    """Un motor de coet: carcassa, anell de corall, tovera i flama, amb la marca `sortida`."""
    x, y, z = loc
    o = lathe(f'{name}_carcassa', [(0, 0.2), (r * 0.7, 0.2), (r, 0), (r, -length), (r * 0.82, -length - 0.12), (0, -length - 0.12)],
              P['acer'], (x, y, z), 12)
    if anell:
        lathe(f'{name}_anell', [(r * 1.04, 0.18), (r * 1.06, 0.1), (r * 1.06, -0.1), (r * 1.04, -0.18)], P['coral'],
              (x, y - length * 0.35, z), 12)
    yb = y - length - 0.12
    if bell:
        lathe(f'{name}_tovera', [(r * 0.5, 0), (r * 0.62, -0.25), (r * 0.82, -0.6), (r * 0.95, -0.85), (r * 0.88, -0.85),
                                 (r * 0.74, -0.6), (r * 0.52, -0.25), (r * 0.42, 0)], P['fosc'], (x, yb, z), 12)
        disc(f'{name}_flama', (x, yb - 0.3, z), r * 0.5, P['flama'], segs=12)
        marker(f'sortida{side}', (x, yb - 0.95, z))
    else:
        disc(f'{name}_flama', (x, yb - 0.01, z), r * 0.7, P['flama'], segs=12)
        marker(f'sortida{side}', (x, yb - 0.2, z))
    return o


def rcs(name, loc, P, facing=(1, 0, 0)):
    """Un bloc de propulsors de maniobra (quatre broquets)."""
    x, y, z = loc
    box(f'{name}', loc, (0.34, 0.34, 0.34), P['fosc'], 0.03)
    fx, fy, fz = facing
    for k, (dx, dz) in enumerate(((0, 0.2), (0, -0.2))):
        box(f'{name}_b{k}', (x + fx * 0.2, y + 0.1 * (k * 2 - 1), z), (0.12 if fx else 0.1, 0.1, 0.1), P['acer'], 0)


def greebles(name, rng, x0, x1, y0, y1, z, n, P, h=0.14):
    """Peces petites damunt d'una superfície (caixes, tapes, conductes)."""
    for i in range(n):
        w, ln = 0.15 + rng.random() * 0.5, 0.2 + rng.random() * 0.9
        x = x0 + rng.random() * (x1 - x0)
        y = y0 + rng.random() * (y1 - y0)
        mat = (P['fosc'], P['acer'], P['casc'], P['fosc'])[i % 4]
        box(f'{name}{i}', (x, y, z + h / 2), (w, ln, h * (0.6 + rng.random())), mat, 0.015)


def ranures(o, cuts):
    comu.carve(o, cuts)


def llums(P, left, right):
    comu.sphere('llum_babord', left, 0.12, P['babord'])
    comu.sphere('llum_estribord', right, 0.12, P['estribord'])


def cano(name, loc, P, length=2.0):
    x, y, z = loc
    lathe(name, [(0, 0), (0.1, 0), (0.1, -0.3), (0.07, -0.35), (0.07, -length), (0.15, -length - 0.1), (0.15, -length - 0.5), (0, -length - 0.5)],
          P['acer'], (x, y + length + 0.5, z), 8)
    marker(f'cano_{name}', (x, y + length + 0.6, z))


def rng(seed):
    return random.Random(seed)


def acaba(name, cam_dir=(-1.0, 0.95, 0.55)):
    """Exporta i fa dos renders: el de 3/4 de davant (com els altres models) i un de 3/4 de darrere, des de dalt."""
    import bpy
    comu.finish(name, cam_dir=cam_dir, lens=40)
    if not comu.RENDER:
        return
    scene = bpy.context.scene
    cam = scene.camera
    from mathutils import Vector as V
    meshes = [o for o in scene.objects if o.type == 'MESH']
    lo = V((1e9, 1e9, 1e9))
    hi = -lo
    for o in meshes:
        for v in o.bound_box:
            w = o.matrix_world @ V(v)
            lo = V(map(min, lo, w))
            hi = V(map(max, hi, w))
    size, center = (hi - lo).length, (lo + hi) / 2
    cam.location = center + V((1.0, -1.1, 0.9)).normalized() * size * 1.25
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(comu.OUT, f'{name}-render2.jpg')
    bpy.ops.render.render(write_still=True)
