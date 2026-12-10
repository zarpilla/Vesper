"""
Les roques dels cinturons i dels camps (world.ts, rocksFrom): sis formes, cadascuna en tres detalls (`roca<k>` ~500
triangles per a les petites, `roca<k>_gran` ~1200 per a les grosses, `roca<k>_pols` ~120 per a la pols llunyana), amb el relleu fi cuit en textures:

  1. una roca de detall alt (~80.000 triangles): forma gran amb soroll, cràters de mides diferents amb la vora
     aixecada, dues o tres cares de fractura planes (aspres), i gra fi; el color als vèrtexs (fosc als clots i a les
     parets, clar a les crestes, capes de sediment, rovell, alguna pedreta que brilla);
  2. la mateixa roca reduïda (Decimate), desplegada (Smart UV Project);
  3. es cou del detall alt al baix (selected to active): les normals (mapa de normals, OpenGL, el del glTF), el
     color i l'oclusió ambiental, que es multiplica al color;
  4. la petita surt de reduir la gran (es queda les UV i el color, i té el seu mapa de normals, més petit).

Tot a `models/roques.glb`, amb les textures en WebP. Radi ≈ 0,75..1,3 (com les de world.ts: la col·lisió és 0,9 de
la mida). Els colors, els de `type` a world.ts.

    ~/.local/opt/blender-5.2.5-linux-x64/blender -b -P models/blender/roques.py -- [--render]
"""
import math
import os
import random
import sys
import tempfile

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comu import OUT, RENDER, col  # noqa: E402

TEX = 1024
TYPES = [
    ('#3e3858', '#8a82b4', '#7a4a3a'),
    ('#3a3644', '#8c8796', '#6a4030'),
    ('#2e2a38', '#6d6487', '#9a5a36'),
    ('#463a40', '#a0909a', '#b5653f'),
    ('#36324a', '#7d76a0', '#7a4a3a'),
    ('#3a3036', '#7a6a6a', '#c07a4a'),
]
TMP = tempfile.mkdtemp(prefix='roques-')


def rdir(rng):
    v = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1)))
    return v.normalized()


def fbm(p, octaves=5):
    return noise.fractal(p, 0.9, 2.0, octaves, noise_basis='PERLIN_NEW')


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def high_rock(seed, dark, light, rust):
    """La roca de detall alt, amb el color als vèrtexs."""
    rng = random.Random(seed * 7919)
    off = Vector((seed * 13.7, seed * 5.3, seed * 9.1))
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0)
    craters = []
    for n, (r0, r1, d) in ((3, (0.28, 0.5, 0.16)), (9, (0.1, 0.22, 0.08)), (40, (0.03, 0.08, 0.03))):
        for _ in range(n):
            craters.append((rdir(rng), r0 + rng.random() * (r1 - r0), d * (0.6 + rng.random() * 0.6)))
    cuts = [(rdir(rng), 0.72 + rng.random() * 0.2) for _ in range(2 + rng.randrange(2))]
    stretch = Vector((1.0, 0.8 + rng.random() * 0.3, 0.9 + rng.random() * 0.25))

    for v in bm.verts:
        u = v.co.normalized()
        # La forma gran.
        h = 1.0 + 0.32 * fbm(u * 1.3 + off, 3)
        # Cràters: un bol, i la vora una mica aixecada.
        for c, r, depth in craters:
            a = u.angle(c)
            x = a / r
            if x < 1:
                h -= depth * (1 - x * x)
            elif x < 1.6:
                h += depth * 0.35 * (1 - (x - 1) / 0.6) ** 2
        p = Vector((u.x * stretch.x, u.y * stretch.y, u.z * stretch.z)) * h
        # Les cares de fractura: el que passa d'un pla es talla a ran del pla.
        flat = 0.0
        for n, d in cuts:
            k = p.dot(n)
            if k > d:
                p -= n * (k - d)
                flat = 1.0
        # Gra fi (més suau a les cares de fractura, que són més noves) i esquerdes.
        ridge = 1 - abs(noise.noise(u * 9 + off))
        fine = 0.03 * fbm(u * 22 + off, 4) + 0.025 * ridge ** 4 + 0.012 * noise.noise(u * 60 + off)
        p += u * fine * (0.6 if flat else 1.0)
        v.co = p
    bm.normal_update()

    me = bpy.data.meshes.new(f'alta{seed}')
    bm.to_mesh(me)
    bm.free()
    attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    da, li, ru = col(dark), col(light), col(rust)
    bright = col('#e8e0ff')
    layer = rdir(rng)
    for i, v in enumerate(me.vertices):
        u = v.co.normalized()
        h = v.co.length
        shot = max(0.0, min(1.0, v.normal.dot(u)))
        k = (h - 0.85) * 1.6 + (shot - 0.8) * 1.1 + noise.noise(u * 40 + off) * 0.12
        k += math.sin(v.co.dot(layer) * 16 + seed) * 0.1
        k -= max(0.0, fbm(u * 3.5 + off * 2, 3) - 0.3) * 0.5
        c = lerp(da, li, max(0.0, min(0.85, k)))
        rr = fbm(u * 2.2 + off * 3, 3)
        if rr > 0.38:
            c = lerp(c, ru, min(0.6, (rr - 0.38) * 2.0))
        if noise.noise(u * 140 + off) > 0.72:
            c = lerp(c, bright, 0.55)
        attr.data[i].color = c
    o = bpy.data.objects.new(f'alta{seed}', me)
    bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new(f'alta{seed}')
    m.use_nodes = True
    nt = m.node_tree
    ca = nt.nodes.new('ShaderNodeVertexColor')
    ca.layer_name = 'Col'
    nt.links.new(ca.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    return o


def apply_mods(o):
    with bpy.context.temp_override(object=o, active_object=o):
        for md in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=md.name)


def decimated(src, name, tris):
    me = src.data.copy()
    me.name = name
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    md = o.modifiers.new('redueix', 'DECIMATE')
    md.ratio = tris / max(1, sum(len(p.vertices) - 2 for p in me.polygons))
    apply_mods(o)
    return o


def image(name, non_color=False, size=TEX):
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=False)
    if non_color:
        img.colorspace_settings.name = 'Non-Color'
    return img


def bake(high, low, kind, img, **kw):
    nt = low.data.materials[0].node_tree
    node = nt.nodes['bake']
    node.image = img
    nt.nodes.active = node
    bpy.ops.object.select_all(action='DESELECT')
    high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=0.12, max_ray_distance=0.0, margin=8, **kw)


def rock(k, dark, light, rust):
    seed = k + 1
    hi = high_rock(seed, dark, light, rust)
    lo = decimated(hi, f'roca{seed}_gran', 1200)
    # Les UV.
    bpy.ops.object.select_all(action='DESELECT')
    lo.select_set(True)
    bpy.context.view_layer.objects.active = lo
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.01)
    bpy.ops.object.mode_set(mode='OBJECT')
    lo.data.materials.clear()
    for p in lo.data.polygons:
        p.use_smooth = True

    # El material de la baixa: un node d'imatge temporal on es cou.
    m = bpy.data.materials.new(f'roca{seed}')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tmp = nt.nodes.new('ShaderNodeTexImage')
    tmp.name = 'bake'
    lo.data.materials.append(m)

    nrm = image(f'roca{seed}_normal', non_color=True)
    bake(hi, lo, 'NORMAL', nrm, normal_space='TANGENT')
    colr = image(f'roca{seed}_color')
    bake(hi, lo, 'DIFFUSE', colr, pass_filter={'COLOR'})
    ao = image(f'roca{seed}_ao', non_color=True)
    bpy.context.scene.world.light_settings.distance = 0.35
    bake(hi, lo, 'AO', ao)
    # Color × oclusió (suau: la llum del joc ja fa ombra a les cares que no miren el sol).
    c = np.array(colr.pixels[:]).reshape(-1, 4)
    a = np.array(ao.pixels[:]).reshape(-1, 4)[:, :1]
    c[:, :3] *= 0.55 + 0.45 * a
    colr.pixels[:] = c.ravel()
    # La petita: reduïda de la gran (les mateixes UV i el mateix color), amb el seu mapa de normals (les normals
    # cuites depenen de la malla on es posen).
    small = decimated(lo, f'roca{seed}', 500)
    m2 = m.copy()
    m2.name = f'roca{seed}_petita'
    small.data.materials.clear()
    small.data.materials.append(m2)
    nrm2 = image(f'roca{seed}_normal_petita', non_color=True, size=TEX // 2)
    bake(hi, small, 'NORMAL', nrm2, normal_space='TANGENT')
    # La de la pols llunyana (world.ts, `dust`): molt reduïda, amb el material de la petita.
    dust = decimated(small, f'roca{seed}_pols', 120)
    dust.data.materials.clear()
    dust.data.materials.append(m2)
    done_dust.append(dust)
    for img in (colr, nrm, nrm2):
        img.filepath_raw = os.path.join(TMP, f'{img.name}.png')
        img.file_format = 'PNG'
        img.save()
    bpy.data.images.remove(ao)

    # Els materials de debò: color + normals.
    for mat, nimg in ((m, nrm), (m2, nrm2)):
        nt = mat.node_tree
        bsdf = nt.nodes['Principled BSDF']
        nt.nodes.remove(nt.nodes['bake'])
        tc = nt.nodes.new('ShaderNodeTexImage')
        tc.image = colr
        nt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.image = nimg
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        bsdf.inputs['Roughness'].default_value = 0.9
        bsdf.inputs['Metallic'].default_value = 0.0
    bpy.data.objects.remove(hi)
    tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)  # noqa: E731
    print(f'ROCA {seed}: gran {tris(lo)} triangles, petita {tris(small)}')
    return lo, small


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 48
scene.world = bpy.data.worlds.new('mon')
done = []
done_dust = []
for k, (d, l, r) in enumerate(TYPES):
    done += rock(k, d, l, r)
# Una al costat de l'altra, per al render; a l'exportació, totes al centre.
glb = os.path.join(OUT, 'roques.glb')
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_apply=True, export_yup=True,
                          export_image_format='WEBP', export_image_quality=88, export_materials='EXPORT')
print(f'MODEL roques: {len(done) + len(done_dust)} peces, {os.path.getsize(glb) // 1024} KB -> {glb}')

if RENDER:
    for i, o in enumerate(o for o in done if o.name.endswith('_gran')):
        o.location = ((i % 3) * 2.8 - 2.8, 0, (i // 3) * -2.8 + 1.4)
    for o in done + done_dust:
        if not o.name.endswith('_gran'):
            o.hide_render = True
    bg = scene.world
    bg.use_nodes = True
    bg.node_tree.nodes['Background'].inputs['Color'].default_value = col('#0d0a1d')
    bg.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.4
    sun = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN'))
    sun.data.energy = 4
    sun.data.color = col('#ffe6cc')[:3]
    sun.rotation_euler = (math.radians(50), math.radians(-30), math.radians(-40))
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    cam.location = (0, -11, 0)
    cam.rotation_euler = (math.radians(90), 0, 0)
    cam.data.lens = 45
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    scene.cycles.samples = 64
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.filepath = os.path.join(OUT, 'roques-render.jpg')
    bpy.ops.render.render(write_still=True)
    print('RENDER ->', scene.render.filepath)
