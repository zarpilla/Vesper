"""
Peces comunes dels models de Vesper fets amb Blender (sense obrir-lo). Cada model és un fitxer d'aquesta carpeta:

    ~/.local/opt/blender-5.2.5-linux-x64/blender -b -P games/vesper/models/blender/<model>.py -- [--render]

o tots alhora amb `npm run models -w vesper` (amb `RENDER=1` davant, també els renders).

Eixos de Blender: X dreta, Y endavant (el morro), Z amunt. El glTF ho passa a Y amunt i el morro a -Z, com al joc.

Marques (objectes buits amb nom) que el joc fa servir:
  sortida*  on surt la flama d'un motor (el joc hi posa la llum)
  cano*     on surten els trets
  boca      d'on surt el raig de la xucladora
  anell     el grup que gira, al far
  col_*     una caixa de xoc (cub buit: l'escala és la meitat de la mida); colesf_* una esfera (l'escala, el radi)
  pad*      on s'atraca (a terra d'un moll), valvula* on es fa una feina
Materials amb nom que el joc toca: coral (el color de cada pilot), far_llum i far_bombetes (la llum del far).
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..'))
RENDER = '--render' in sys.argv

CUTTERS: list = []
_root = None


def begin(name: str):
    """Escena buida i l'objecte arrel del model."""
    global _root
    bpy.ops.wm.read_factory_settings(use_empty=True)
    CUTTERS.clear()
    _root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(_root)
    return _root


def lin(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def col(h: str):
    h = h.lstrip('#')
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def material(name, hexc, rough=0.5, metal=0.1, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = col(hexc)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = col(emit)
        b.inputs['Emission Strength'].default_value = strength
    return m


def emissive(m) -> bool:
    b = m.node_tree.nodes.get('Principled BSDF') if m and m.node_tree else None
    return bool(b and b.inputs['Emission Strength'].default_value > 0)


def rotm(rot):
    return Matrix.Rotation(rot[2], 3, 'Z') @ Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X')


def make(name, bm, mats, parent='root'):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = _root if parent == 'root' else parent
    return o


def group(name, parent='root', loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.parent = _root if parent == 'root' else parent
    o.location = loc
    return o


def marker(name, loc, parent='root'):
    return group(name, parent, loc)


def xoc(name, loc, dims, rot=(0, 0, 0), parent='root'):
    """Una caixa de xoc: un cub buit que el joc fa servir per no deixar passar les naus (no es veu)."""
    o = group(f'col_{name}', parent, loc)
    o.empty_display_type = 'CUBE'
    o.scale = (dims[0] / 2, dims[1] / 2, dims[2] / 2)
    o.rotation_euler = rot
    return o


def xocesf(name, loc, r, parent='root'):
    """Una esfera de xoc."""
    o = group(f'colesf_{name}', parent, loc)
    o.empty_display_type = 'SPHERE'
    o.scale = (r, r, r)
    return o


def bevel(o, width=0.04, angle=35):
    m = o.modifiers.new('bisell', 'BEVEL')
    m.width = width
    m.segments = 1
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    return m


def solidify(o, thick):
    m = o.modifiers.new('gruix', 'SOLIDIFY')
    m.thickness = thick
    return m


def cutter(loc, dims, rot=(0, 0, 0), mat=None):
    """Una caixa que talla (booleà): ranures de panell, preses d'aire, reixetes."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=dims, verts=bm.verts)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rotm(rot))
    bmesh.ops.translate(bm, verts=bm.verts, vec=loc)
    o = make(f'tall{len(CUTTERS)}', bm, [mat] if mat else [], parent=None)
    o.display_type = 'WIRE'
    o.hide_render = True
    CUTTERS.append(o)
    return o


def carve(o, cutters):
    for c in cutters:
        m = o.modifiers.new('tall', 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.object = c
        m.solver = 'EXACT'
        try:
            m.material_mode = 'TRANSFER'
        except Exception:
            pass


def box(name, loc, dims, mat, bev=0.03, rot=(0, 0, 0), parent='root'):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=dims, verts=bm.verts)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rotm(rot))
    bmesh.ops.translate(bm, verts=bm.verts, vec=loc)
    o = make(name, bm, [mat], parent)
    if bev:
        bevel(o, bev)
    return o


def lathe(name, profile, mats, loc=(0, 0, 0), segs=10, up=False, scale=(1, 1, 1), rot=None, parent='root'):
    """Un perfil (radi, alçada) que gira. Sense `up`, l'eix és Y (endavant); amb `up`, Z (amunt)."""
    bm = bmesh.new()
    vs = [bm.verts.new((r, y, 0)) for r, y in profile]
    es = [bm.edges.new((a, b)) for a, b in zip(vs, vs[1:])]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 1, 0), angle=2 * math.pi, steps=segs, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    if up:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    if rot:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=rotm(rot))
    bmesh.ops.translate(bm, verts=bm.verts, vec=loc)
    return make(name, bm, mats if isinstance(mats, (list, tuple)) else [mats], parent)


def prism(poly, center, thick, taper=None, plane='XY'):
    """Una peça plana amb gruix (ales, aletes). XY: gruix a Z. YZ: (y, z) i gruix a X. XZ: (x, z) i gruix a Y."""
    bm = bmesh.new()
    bot, top = [], []
    for a, b in poly:
        t = thick * (taper(a) if taper else 1)
        if plane == 'XY':
            bot.append(bm.verts.new((a, b, center - t / 2)))
            top.append(bm.verts.new((a, b, center + t / 2)))
        elif plane == 'YZ':
            bot.append(bm.verts.new((center - t / 2, a, b)))
            top.append(bm.verts.new((center + t / 2, a, b)))
        else:
            bot.append(bm.verts.new((a, center - t / 2, b)))
            top.append(bm.verts.new((a, center + t / 2, b)))
    bm.faces.new(bot)
    bm.faces.new(list(reversed(top)))
    n = len(poly)
    for i in range(n):
        bm.faces.new((bot[i], bot[(i + 1) % n], top[(i + 1) % n], top[i]))
    return bm


def sphere(name, loc, r, mat, sub=1, parent='root'):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.translate(bm, verts=bm.verts, vec=loc)
    return make(name, bm, [mat], parent)


def disc(name, loc, r, mat, facing='-Y', segs=10, parent='root'):
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, segments=segs, radius=r)
    axis = {'-Y': Matrix.Rotation(math.pi / 2, 3, 'X'), '+Y': Matrix.Rotation(-math.pi / 2, 3, 'X'), '+Z': Matrix.Identity(3)}[facing]
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=axis)
    bmesh.ops.translate(bm, verts=bm.verts, vec=loc)
    return make(name, bm, [mat], parent)


def _catmull(pts, n=8):
    P = [Vector(p) for p in pts]
    P = [P[0]] + P + [P[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-2])
    return out


def _to_mesh(name, o, mat, parent):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    mo = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(mo)
    mo.parent = _root if parent == 'root' else parent
    mo.location, mo.rotation_euler, mo.scale = o.location, o.rotation_euler, o.scale
    me.materials.clear()
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = False
    bpy.data.objects.remove(o)
    return mo


def tube(name, pts, radius, mat, parent='root'):
    """Un tub que passa per uns punts (canonades)."""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 1
    sp = cu.splines.new('POLY')
    path = _catmull(pts)
    sp.points.add(len(path) - 1)
    for p, v in zip(sp.points, path):
        p.co = (v.x, v.y, v.z, 1)
    o = bpy.data.objects.new(name + '_corba', cu)
    bpy.context.scene.collection.objects.link(o)
    return _to_mesh(name, o, mat, parent)


def text(name, s, size, mat, loc, rot, depth=0.05, parent='root'):
    """Lletres de debò, en 3D (rètols)."""
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = s
    cu.size = size
    cu.extrude = depth
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    o = bpy.data.objects.new(name + '_text', cu)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = rot
    return _to_mesh(name, o, mat, parent)


def join(prefixes):
    """Ajunta en una sola peça les peces petites que comencen per algun d'aquests prefixos i tenen el mateix material i
    el mateix pare (menys peces al joc: menys crides de dibuix). Els modificadors s'apliquen abans."""
    groups = {}
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH' or o in CUTTERS or not any(o.name.startswith(p) for p in prefixes):
            continue
        key = (o.parent.name if o.parent else '', tuple(m.name for m in o.data.materials))
        groups.setdefault(key, []).append(o)
    for objs in groups.values():
        if len(objs) < 2:
            continue
        for o in objs:
            for m in list(o.modifiers):
                with bpy.context.temp_override(object=o, active_object=o):
                    bpy.ops.object.modifier_apply(modifier=m.name)
        with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs):
            bpy.ops.object.join()


def finish(name, ao_distance=1.2, cam_dir=(-1.0, 1.0, 0.55), lens=50, cam_target=(0, 0, 0)):
    """Aplica els modificadors, cou l'oclusió ambiental als colors dels vèrtexs i exporta el .glb (i el render)."""
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    meshes = [o for o in scene.objects if o.type == 'MESH' and o not in CUTTERS]
    for o in meshes:
        if not o.modifiers:
            continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        o.modifiers.clear()
        o.data = me
    for c in CUTTERS:
        bpy.data.objects.remove(c)
    CUTTERS.clear()
    # Ombrejat suau, amb les arestes de més de 30° vives: els cilindres i els bucs es veuen rodons, i els cantons i
    # els bisells continuen tallats (el glTF en treu les normals; el joc ja no força l'ombrejat pla).
    for o in meshes:
        o.data.shade_smooth()
        o.data.set_sharp_from_angle(angle=math.radians(30))

    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 96
    if scene.world is None:
        scene.world = bpy.data.worlds.new('mon')
    scene.world.light_settings.distance = ao_distance
    for o in meshes:
        o.data.color_attributes.new(name='AO', type='BYTE_COLOR', domain='CORNER')
        o.data.color_attributes.active_color = o.data.color_attributes['AO']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    scene.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='AO')
    # Les parts que fan llum no s'enfosqueixen.
    for o in meshes:
        if any(emissive(m) for m in o.data.materials):
            for d in o.data.color_attributes['AO'].data:
                d.color = (1, 1, 1, 1)

    tris = sum(len(p.vertices) - 2 for o in meshes for p in o.data.polygons)
    glb = os.path.join(OUT, f'{name}.glb')
    kw = dict(filepath=glb, export_format='GLB', export_apply=True, export_yup=True)
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE')
    except TypeError:
        bpy.ops.export_scene.gltf(**kw, export_colors=True)
    print(f'MODEL {name}: {len(meshes)} peces, {tris} triangles, {os.path.getsize(glb) // 1024} KB -> {glb}')

    if not RENDER:
        return
    lo = Vector((1e9, 1e9, 1e9))
    hi = -lo
    for o in meshes:
        for v in o.bound_box:
            w = o.matrix_world @ Vector(v)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
    size = (hi - lo).length
    center = (lo + hi) / 2 + Vector(cam_target)
    w = scene.world
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = w.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = col('#0d0a1d')
    bg.inputs['Strength'].default_value = 0.6

    def light(n, loc, energy, color, sz):
        d = bpy.data.lights.new(n, 'AREA')
        d.energy = energy * (size / 14) ** 2
        d.color = col(color)[:3]
        d.size = sz * size / 14
        o = bpy.data.objects.new(n, d)
        o.location = center + Vector(loc) * size / 14
        o.rotation_euler = (center - o.location).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)

    light('clau', (-9, 8, 10), 2200, '#ffe6cc', 8)
    light('contrallum', (8, -9, 4), 1500, '#7ef0d0', 6)
    light('farciment', (6, 10, -4), 300, '#a99cff', 8)
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    cam.data.lens = lens
    cam.data.clip_end = size * 20
    cam.location = center + Vector(cam_dir).normalized() * size * 1.25
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 86
    scene.render.filepath = os.path.join(OUT, f'{name}-render.jpg')
    bpy.ops.render.render(write_still=True)
    print('RENDER ->', scene.render.filepath)


def paleta():
    """Els colors de Vesper. Cal cridar-la després de begin()."""
    return {
        'casc': material('casc', '#eeeaf7', 0.42, 0.05),
        'coral': material('coral', '#ff8e6e', 0.5),
        'fosc': material('fosc', '#2e2850', 0.75),
        'acer': material('acer', '#9a93bf', 0.32, 0.65),
        'vidre': material('vidre', '#10333a', 0.06, 0.3, '#2a9f86', 0.6),
        'flama': material('flama', '#ffcf9e', 0.5, 0, '#ffb27a', 3),
        'junta': material('junta', '#7ef0d0', 0.4, 0, '#7ef0d0', 2),
        'babord': material('llum_babord', '#ff4a4a', 0.4, 0, '#ff4a4a', 3),
        'estribord': material('llum_estribord', '#4aff9a', 0.4, 0, '#4aff9a', 3),
        # La Draga (Kessel S.A.)
        'draga': material('draga', '#5c1c27', 0.7, 0.1),
        'draga2': material('draga2', '#7a2833', 0.6, 0.15),
        'vermell': material('vermell', '#e0564a', 0.5, 0, '#a02018', 0.8),
        'ull': material('ull', '#ff3a2a', 0.4, 0, '#ff3a2a', 4),
        'crema': material('crema', '#ece8f6', 0.5),
        'tanc': material('tanc', '#9a93bf', 0.35, 0.5),
        # El far
        'far_casc': material('far_casc', '#d9d3ee', 0.45, 0.1),
        'far_lila': material('far_lila', '#a99cff', 0.35, 0.4),
        'far_llum': material('far_llum', '#9ff7e0', 0.4, 0, '#7ef0d0', 3),
        'far_bombetes': material('far_bombetes', '#7ef0d0', 0.4, 0, '#7ef0d0', 2),
        'placa': material('placa', '#2c4590', 0.25, 0.5),
        # La flota de la Confraria
        'groc': material('groc', '#ffc94a', 0.45, 0.05),
        'mat': material('mat', '#2a2342', 0.95, 0.0),
        'mat2': material('mat2', '#3b3260', 0.9, 0.0),
        'senyal': material('senyal', '#ffd9a0', 0.4, 0, '#ffb27a', 2.5),
        'contenidor': material('contenidor', '#c9a06a', 0.6, 0.05),
    }
