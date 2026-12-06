"""
Peces comunes de les sales de Vesper fetes amb Blender (sense obrir-lo). Una sala és un programa d'aquesta carpeta que
construeix l'escena i acaba amb `acaba(...)`: fa el render i apunta on són les coses i la gent a la imatge. Després,
`sala.py` en fa l'art del joc (game/sales/<sala>/): el fons a 640×260 amb la paleta reduïda (48 colors), sala.json i
els sprites de l'Iri i la Vet.

    ~/.local/opt/blender-5.2.5-linux-x64/blender -b -P games/vesper/sales/blender/<sala>.py
    python3 games/vesper/sales/blender/sala.py <sala>

(o les dues coses alhora: `npm run sales -w vesper`).

Unitats: una persona fa 100 (com a les sales d'Aigua Verne). Eixos de Blender: X a la dreta, Y cap al fons, Z amunt.
"""
import json
import math
import os
import sys

import bmesh
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'models', 'blender'))
from comu import col  # noqa: E402

W, H = 640, 260          # la sala al joc
RES = 2                  # el render, al doble

scene = None


def comença():
    global scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    return scene


# ─── Materials ───────────────────────────────────────────────────────────────

def mat(name, hexc, rough=0.6, metal=0.0, emit=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = col(hexc)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if emit:
        p.inputs['Emission Color'].default_value = col(emit)
        p.inputs['Emission Strength'].default_value = strength
    return m


def _nodes(m):
    return m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']


def taques(name, c1, c2, escala=0.004, contrast=(0.4, 0.62), rough=0.8, metal=0.0, bump=0.0):
    """Un color amb taques d'un altre (soroll): formigó, sorra, planxa bruta."""
    m = mat(name, c1, rough, metal)
    N, L, p = _nodes(m)
    tc = N.new('ShaderNodeTexCoord')
    nz = N.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = escala
    nz.inputs['Detail'].default_value = 8
    nz.inputs['Roughness'].default_value = 0.62
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position = contrast[0]
    r.color_ramp.elements[0].color = col(c1)
    r.color_ramp.elements[1].position = contrast[1]
    r.color_ramp.elements[1].color = col(c2)
    L.new(nz.outputs['Fac'], r.inputs['Fac'])
    L.new(r.outputs['Color'], p.inputs['Base Color'])
    if bump:
        b = N.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = bump
        L.new(nz.outputs['Fac'], b.inputs['Height'])
        L.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def ondulada(name, c1, c2, pas=18.0, rough=0.55, metal=0.35, eix='X'):
    """Planxa ondulada (les parets del hangar), amb brutícia."""
    m = taques(name, c1, c2, 0.003, (0.45, 0.75), rough, metal)
    N, L, p = _nodes(m)
    tc = N.new('ShaderNodeTexCoord')
    w = N.new('ShaderNodeTexWave')
    w.wave_type = 'BANDS'
    w.bands_direction = eix
    w.wave_profile = 'SIN'
    w.inputs['Scale'].default_value = 1 / pas
    L.new(tc.outputs['Object'], w.inputs['Vector'])
    b = N.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = 0.6
    L.new(w.outputs['Fac'], b.inputs['Height'])
    L.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def ratlles(name, a='#e8b020', b='#1a1a18', mida=24.0):
    """Banda de perill: ratlles en diagonal."""
    m = mat(name, a, 0.55)
    N, L, p = _nodes(m)
    tc = N.new('ShaderNodeTexCoord')
    w = N.new('ShaderNodeTexWave')
    w.wave_type = 'BANDS'
    w.bands_direction = 'DIAGONAL'
    w.inputs['Scale'].default_value = 1 / mida
    L.new(tc.outputs['Object'], w.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB')
    r.color_ramp.interpolation = 'CONSTANT'
    r.color_ramp.elements[0].color = col(b)
    r.color_ramp.elements[1].position = 0.5
    r.color_ramp.elements[1].color = col(a)
    L.new(w.outputs['Fac'], r.inputs['Fac'])
    L.new(r.outputs['Color'], p.inputs['Base Color'])
    return m


def cel(baix, dalt, sol_dir=None, sol_color='#fff2c0', força=1.0):
    """El cel (el fons del món): un degradat d'horitzó a zenit, i el disc del sol si se'n dona la direcció."""
    w = bpy.data.worlds.new('cel')
    scene.world = w
    w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    bg = N['Background']
    tc = N.new('ShaderNodeTexCoord')
    sep = N.new('ShaderNodeSeparateXYZ')
    L.new(tc.outputs['Generated'], sep.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position = 0.0
    r.color_ramp.elements[0].color = col(baix)
    r.color_ramp.elements[1].position = 0.45
    r.color_ramp.elements[1].color = col(dalt)
    L.new(sep.outputs['Z'], r.inputs['Fac'])
    L.new(r.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = força
    return w


# ─── Peces ───────────────────────────────────────────────────────────────────

def _link(o):
    scene.collection.objects.link(o)
    return o


def caixa(name, x0, x1, y0, y1, z0, z1, m, bev=0.0, rot_z=0.0):
    """Una caixa entre dos punts (X, Y, Z de Blender); `rot_z` la gira sobre el seu centre."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(x1 - x0, y1 - y0, z1 - z0), verts=bm.verts)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(m)
    o = _link(bpy.data.objects.new(name, me))
    o.location = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    o.rotation_euler = (0, 0, rot_z)
    if bev:
        b = o.modifiers.new('b', 'BEVEL')
        b.width = bev
        b.segments = 2
    return o


def cilindre(name, a, b, r, m, segs=16, r2=None):
    a, b = Vector(a), Vector(b)
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=(b - a).length, location=(a + b) / 2)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r, radius2=r2, depth=(b - a).length, location=(a + b) / 2)
    o = bpy.context.active_object
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = (b - a).normalized().to_track_quat('Z', 'Y')
    o.data.materials.append(m)
    o.name = name
    return o


def esfera(name, p, r, m, escala=(1, 1, 1), segs=24):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=p, segments=segs, ring_count=segs // 2)
    o = bpy.context.active_object
    o.scale = escala
    o.data.materials.append(m)
    o.name = name
    bpy.ops.object.shade_smooth()
    return o


def pla(name, x0, x1, y0, y1, z, m):
    return caixa(name, x0, x1, y0, y1, z - 0.5, z, m)


def rotul(name, s, p, size, m, rot=(math.pi / 2, 0, 0), align='CENTER', extrude=0.5):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = s
    cu.size = size
    cu.extrude = extrude
    cu.align_x = align
    o = _link(bpy.data.objects.new(name, cu))
    o.location = p
    o.rotation_euler = rot
    o.data.materials.append(m)
    return o


def llum(name, p, energia, color='#ffffff', mida=10.0, tipus='POINT', mira=None, spot=None):
    d = bpy.data.lights.new(name, tipus)
    d.energy = energia
    d.color = col(color)[:3]
    if tipus == 'AREA':
        d.size = mida
    else:
        d.shadow_soft_size = mida
    if spot:
        d.spot_size = spot
        d.spot_blend = 0.5
    o = _link(bpy.data.objects.new(name, d))
    o.location = p
    if mira:
        o.rotation_euler = (Vector(mira) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    return o


def sol(direccio, energia=4.0, color='#fff0d0', angle=0.02):
    d = bpy.data.lights.new('sol', 'SUN')
    d.energy = energia
    d.color = col(color)[:3]
    d.angle = angle
    o = _link(bpy.data.objects.new('sol', d))
    o.rotation_euler = (-Vector(direccio)).to_track_quat('-Z', 'Y').to_euler()
    return o


def model(path, escala, lloc, rot_z=0.0, nom=None):
    """Un model .glb del joc (games/vesper/models/), posat a l'escena. Torna l'arrel i els objectes."""
    abans = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    nous = [o for o in scene.objects if o not in abans]
    arrels = [o for o in nous if o.parent is None]
    pare = _link(bpy.data.objects.new(nom or os.path.basename(path), None))
    for o in arrels:
        o.parent = pare
    pare.scale = (escala,) * 3
    pare.location = lloc
    pare.rotation_euler = (0, 0, rot_z)
    bpy.context.view_layer.update()
    return pare, nous


# ─── Càmera, render i on és cada cosa ─────────────────────────────────────────

class Camera:
    """Una càmera recta (sense inclinar: les verticals queden verticals). `f` són píxels de sala (sobre 640) i
    `horitzo` la y de la sala on cau l'horitzó."""

    def __init__(self, pos, f, horitzo, yaw=0.0):
        d = bpy.data.cameras.new('cam')
        d.sensor_fit = 'HORIZONTAL'
        d.sensor_width = 36
        d.lens = f * 36 / W
        d.shift_y = -(H / 2 - horitzo) / W
        d.clip_end = 200000
        self.f = f
        self.obj = _link(bpy.data.objects.new('cam', d))
        self.obj.location = pos
        fwd = Vector((math.sin(yaw), math.cos(yaw), 0))
        self.obj.rotation_mode = 'QUATERNION'
        self.obj.rotation_quaternion = fwd.to_track_quat('-Z', 'Z')
        scene.camera = self.obj
        scene.render.resolution_x, scene.render.resolution_y = W * RES, H * RES

    def projecta(self, p):
        bpy.context.view_layer.update()
        v = world_to_camera_view(scene, self.obj, Vector(p))
        return v.x * W, (1 - v.y) * H, v.z

    def escala(self, peus):
        """Píxels per unitat a la profunditat dels peus: la mida d'una persona allà (com `_escala_a` d'Aigua Verne)."""
        return self.f / self.projecta(peus)[2]

    def rect(self, objs, marge=0):
        """El rectangle de pantalla (x0, y0, x1, y1) que ocupen uns objectes (o una llista de punts)."""
        bpy.context.view_layer.update()
        pts = []
        for o in objs if isinstance(objs, (list, tuple)) else [objs]:
            if isinstance(o, (tuple, Vector)):
                pts.append(Vector(o))
                continue
            for ob in [o] + list(o.children_recursive):
                if ob.type in ('MESH', 'FONT', 'CURVE'):
                    pts += [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        xs, ys = zip(*[self.projecta(p)[:2] for p in pts])
        return [max(0, round(min(xs)) - marge), max(0, round(min(ys)) - marge),
                min(W, round(max(xs)) + marge), min(H, round(max(ys)) + marge)]


def acaba(id_sala, cam, coses, gent, mostres=None, exposicio=0.0):
    """Fa el render i escriu sortida/<sala>/render.png i meta.json (les coses i la gent, a píxels de sala)."""
    out = os.path.join(HERE, 'sortida', id_sala)
    os.makedirs(out, exist_ok=True)
    meta = {'coses': {k: {'rect': v} for k, v in coses.items()},
            'gent': {k: {'x': round(x), 'y': round(y), 'scale': round(cam.escala(peus), 3)}
                     for k, peus in gent.items() for x, y, _ in [cam.projecta(peus)]}}
    with open(os.path.join(out, 'meta.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    print('META', json.dumps(meta))
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = int(os.environ.get('MOSTRES', mostres or 128))
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = exposicio
    scene.render.filepath = os.path.join(out, 'render.png')
    if os.environ.get('NOMES_META'):
        return
    bpy.ops.render.render(write_still=True)
    print('RENDER', scene.render.filepath)
