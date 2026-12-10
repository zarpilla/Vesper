"""
Peces comunes de la intro de Vesper (Blender, sense obrir-lo). Aquí l'art no és pixelat: Cycles amb la GPU, llum
volumètrica i materials amb brutícia, per a un aire de ciència-ficció més real (Andor, Dune, Vendetta Online).

Cada pla és un programa d'aquesta carpeta que construeix l'escena, posa la càmera i les persones, i en fa els
fotogrames (sortida/<pla>/0001.png...). Després, `munta.py` en fa el vídeo (game/intro/intro.mp4).

    ~/.local/opt/blender-5.2.5-linux-x64/blender -b -P games/vesper/intro/blender/<pla>.py [-- --prova]

Unitats: metres. Eixos de Blender: X a la dreta, Y cap al fons, Z amunt. Les persones miren cap a -Y.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'sortida')
MODELS = os.path.join(HERE, '..', '..', 'models')
FPS = 24
PROVA = '--prova' in sys.argv          # un sol fotograma, menys mostres
NOMES = None                            # --fotograma N: només aquest
if '--fotograma' in sys.argv:
    NOMES = int(sys.argv[sys.argv.index('--fotograma') + 1])
# --esborrany: per mirar el moviment abans del render bo: 1 fotograma de cada 3 (8 fps), a mitja mida i amb poques
# mostres, a sortida/esborrany/<pla>/ (munta.py --esborrany el munta)
ESBORRANY = '--esborrany' in sys.argv

scene = None


def col(h, a=1.0):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, a)


def comença(mostres=96):
    global scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    scene.cycles.device = 'GPU'
    scene.cycles.samples = 24 if PROVA else 16 if ESBORRANY else mostres
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = 'OPTIX'
    scene.cycles.max_bounces = 6
    scene.cycles.volume_bounces = 1
    scene.cycles.volume_step_rate = 6.0
    scene.render.resolution_x, scene.render.resolution_y = 1280, 536   # panoràmic (2,39:1)
    scene.render.fps = FPS
    scene.view_settings.view_transform = 'AgX'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except TypeError:
        pass
    scene.render.image_settings.file_format = 'PNG'
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = 0.4
    return scene


def _link(o):
    scene.collection.objects.link(o)
    return o


# ─── Materials ───────────────────────────────────────────────────────────────

def mat(name, hexc, rough=0.6, metal=0.0, emit=None, strength=0.0, sss=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = col(hexc)
    p.inputs['Roughness'].default_value = rough
    p.inputs['Metallic'].default_value = metal
    if emit:
        p.inputs['Emission Color'].default_value = col(emit)
        p.inputs['Emission Strength'].default_value = strength
    if sss:
        p.inputs['Subsurface Weight'].default_value = sss
        p.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.2)
        p.inputs['Subsurface Scale'].default_value = 0.01
    if coat:
        p.inputs['Coat Weight'].default_value = coat
    return m


def _nodes(m):
    return m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes['Principled BSDF']


def brut(name, c1, c2, escala=3.0, rough=(0.45, 0.8), metal=0.0, bump=0.15, coords='Object'):
    """Un material amb brutícia: dos colors i dues rugositats barrejats amb soroll, i un relleu fi."""
    m = mat(name, c1, rough[0], metal)
    N, L, p = _nodes(m)
    tc = N.new('ShaderNodeTexCoord')
    n = N.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = escala
    n.inputs['Detail'].default_value = 8
    n.inputs['Roughness'].default_value = 0.6
    L.new(tc.outputs[coords], n.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position = 0.38
    r.color_ramp.elements[0].color = col(c1)
    r.color_ramp.elements[1].position = 0.68
    r.color_ramp.elements[1].color = col(c2)
    L.new(n.outputs['Fac'], r.inputs['Fac'])
    L.new(r.outputs['Color'], p.inputs['Base Color'])
    mr = N.new('ShaderNodeMapRange')
    mr.inputs['To Min'].default_value = rough[0]
    mr.inputs['To Max'].default_value = rough[1]
    L.new(n.outputs['Fac'], mr.inputs['Value'])
    L.new(mr.outputs['Result'], p.inputs['Roughness'])
    if bump:
        n2 = N.new('ShaderNodeTexNoise')
        n2.inputs['Scale'].default_value = escala * 40
        n2.inputs['Detail'].default_value = 4
        L.new(tc.outputs[coords], n2.inputs['Vector'])
        b = N.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = bump
        b.inputs['Distance'].default_value = 0.01
        L.new(n2.outputs['Fac'], b.inputs['Height'])
        L.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def panells(name, c1, c2, mida=1.2, junta='#101214', rough=(0.35, 0.7), metal=0.4, brutor=0.5):
    """Planxes de metall amb juntes (les parets i el terra del hangar): una quadrícula de panells de mides diferents,
    cadascun d'un to una mica diferent, amb les juntes fosques i en relleu, i brutícia per sobre."""
    m = mat(name, c1, rough[0], metal)
    N, L, p = _nodes(m)
    tc = N.new('ShaderNodeTexCoord')
    br = N.new('ShaderNodeTexBrick')
    br.inputs['Scale'].default_value = 1 / mida
    br.inputs['Mortar Size'].default_value = 0.012
    br.inputs['Mortar Smooth'].default_value = 0.1
    br.inputs['Bias'].default_value = 0.0
    br.inputs['Brick Width'].default_value = 1.6
    br.inputs['Row Height'].default_value = 0.8
    br.offset = 0.5
    br.inputs['Color1'].default_value = col(c1)
    br.inputs['Color2'].default_value = col(c2)
    br.inputs['Mortar'].default_value = col(junta)
    L.new(tc.outputs['Object'], br.inputs['Vector'])
    n = N.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 0.6
    n.inputs['Detail'].default_value = 10
    L.new(tc.outputs['Object'], n.inputs['Vector'])
    mix = N.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    r = N.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position = 0.4
    r.color_ramp.elements[0].color = (1, 1, 1, 1)
    r.color_ramp.elements[1].position = 0.75
    r.color_ramp.elements[1].color = col('#6a5a48')
    L.new(n.outputs['Fac'], r.inputs['Fac'])
    mix.inputs['Factor'].default_value = brutor
    L.new(br.outputs['Color'], mix.inputs['A'])
    L.new(r.outputs['Color'], mix.inputs['B'])
    L.new(mix.outputs['Result'], p.inputs['Base Color'])
    mr = N.new('ShaderNodeMapRange')
    mr.inputs['To Min'].default_value = rough[0]
    mr.inputs['To Max'].default_value = rough[1]
    L.new(n.outputs['Fac'], mr.inputs['Value'])
    L.new(mr.outputs['Result'], p.inputs['Roughness'])
    b = N.new('ShaderNodeBump')
    b.inputs['Strength'].default_value = 0.5
    b.inputs['Distance'].default_value = 0.004
    b.invert = True
    L.new(br.outputs['Fac'], b.inputs['Height'])
    L.new(b.outputs['Normal'], p.inputs['Normal'])
    return m


def ratlles(name, a='#e0a818', b='#16161a', mida=0.25):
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


def llum_mat(name, hexc, força=8.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.remove(N['Principled BSDF'])
    e = N.new('ShaderNodeEmission')
    e.inputs['Color'].default_value = col(hexc)
    e.inputs['Strength'].default_value = força
    L.new(e.outputs['Emission'], N['Material Output'].inputs['Surface'])
    return m


def boira(name, densitat=0.01, color='#d8c8b0', anisotropia=0.3):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.remove(N['Principled BSDF'])
    v = N.new('ShaderNodeVolumePrincipled')
    v.inputs['Density'].default_value = densitat
    v.inputs['Color'].default_value = col(color)
    v.inputs['Anisotropy'].default_value = anisotropia
    L.new(v.outputs['Volume'], N['Material Output'].inputs['Volume'])
    return m


# ─── Peces ───────────────────────────────────────────────────────────────────

def caixa(name, c, mida, m, bev=0.0, rot=(0, 0, 0), pare=None):
    """Una caixa amb centre `c` i mides `mida` (amb bisell, si n'hi ha)."""
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.name = name
    o.scale = mida
    o.location = c
    o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev:
        mo = o.modifiers.new('bev', 'BEVEL')
        mo.width = bev
        mo.segments = 2
        mo.limit_method = 'ANGLE'
    o.data.materials.append(m)
    if pare:
        o.parent = pare
    return o


def cilindre(name, a, b, r, m, segs=24, r2=None, pare=None, llis=True):
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cone_add(vertices=segs, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    o = bpy.context.object
    o.name = name
    o.location = (a + b) / 2
    o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    o.data.materials.append(m)
    if llis:
        bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
    if pare:
        o.parent = pare
    return o


def esfera(name, c, r, m, escala=(1, 1, 1), segs=32, pare=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=segs // 2, radius=r, location=c)
    o = bpy.context.object
    o.name = name
    o.scale = escala
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    if pare:
        o.parent = pare
    return o


def tor(name, c, r, gruix, m, rot=(0, 0, 0), pare=None, escala=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=gruix, location=c, rotation=rot, major_segments=40, minor_segments=12)
    o = bpy.context.object
    o.name = name
    o.scale = escala
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    if pare:
        o.parent = pare
    return o


def rotul(name, s, p, size, m, rot=(math.pi / 2, 0, 0), align='CENTER', extrude=0.01):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = s
    cu.size = size
    cu.align_x = align
    cu.align_y = 'CENTER'
    cu.extrude = extrude
    o = _link(bpy.data.objects.new(name, cu))
    o.location = p
    o.rotation_euler = rot
    o.data.materials.append(m)
    return o


def llum(name, p, energia, color='#ffffff', mida=0.2, tipus='POINT', mira=None, spot=None):
    d = bpy.data.lights.new(name, tipus)
    d.energy = energia
    d.color = col(color)[:3]
    if tipus == 'AREA':
        d.size = mida
    elif tipus == 'SUN':
        d.angle = mida
    else:
        d.shadow_soft_size = mida
    if spot:
        d.spot_size = math.radians(spot)
        d.spot_blend = 0.4
    o = _link(bpy.data.objects.new(name, d))
    o.location = p
    if mira is not None:
        o.rotation_euler = (Vector(mira) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    return o


def model(nom_glb, escala, lloc, rot=(0, 0, 0), nom=None):
    """Un model del joc (games/vesper/models/<nom>.glb). Torna l'arrel (un buit) i els objectes."""
    abans = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, f'{nom_glb}.glb'))
    nous = [o for o in scene.objects if o not in abans]
    pare = _link(bpy.data.objects.new(nom or nom_glb, None))
    for o in nous:
        if o.parent is None:
            o.parent = pare
    pare.scale = (escala,) * 3
    pare.location = lloc
    pare.rotation_euler = rot
    bpy.context.view_layer.update()
    return pare, nous


def cel_espai(estrelles=1.0, nebulosa='#1a3550', força=1.0):
    """Un cel d'espai: negre, estrelles i una nebulosa tènue (soroll de colors)."""
    w = bpy.data.worlds.new('espai')
    scene.world = w
    w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    bg = N['Background']
    tc = N.new('ShaderNodeTexCoord')
    # Les estrelles: un voronoi molt fi, només els punts més brillants.
    vo = N.new('ShaderNodeTexVoronoi')
    vo.feature = 'DISTANCE_TO_EDGE' if False else 'F1'
    vo.inputs['Scale'].default_value = 420
    vo.inputs['Randomness'].default_value = 1
    L.new(tc.outputs['Generated'], vo.inputs['Vector'])
    st = N.new('ShaderNodeValToRGB')
    st.color_ramp.elements[0].position = 0.0
    st.color_ramp.elements[0].color = (1, 1, 1, 1)
    st.color_ramp.elements[1].position = 0.035
    st.color_ramp.elements[1].color = (0, 0, 0, 1)
    L.new(vo.outputs['Distance'], st.inputs['Fac'])
    nz = N.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 2.2
    nz.inputs['Detail'].default_value = 12
    nz.inputs['Roughness'].default_value = 0.62
    L.new(tc.outputs['Generated'], nz.inputs['Vector'])
    nb = N.new('ShaderNodeValToRGB')
    nb.color_ramp.elements[0].position = 0.45
    nb.color_ramp.elements[0].color = (0, 0, 0, 1)
    nb.color_ramp.elements[1].position = 0.8
    nb.color_ramp.elements[1].color = col(nebulosa)
    L.new(nz.outputs['Fac'], nb.inputs['Fac'])
    mx = N.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.blend_type = 'ADD'
    mx.inputs['Factor'].default_value = estrelles
    L.new(nb.outputs['Color'], mx.inputs['A'])
    L.new(st.outputs['Color'], mx.inputs['B'])
    L.new(mx.outputs['Result'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = força
    return w


def cel_color(hexc, força=1.0):
    w = bpy.data.worlds.new('cel')
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = col(hexc)
    bg.inputs['Strength'].default_value = força
    return w


# ─── Persones ────────────────────────────────────────────────────────────────
#
# Una persona és un arbre de peces amb el pivot a l'articulació (maluc, genolls, espatlles, colzes, coll), així es pot
# posar en una postura o fer caminar girant les peces. Cada peça és una cadena de punts amb un gruix a cada punt
# (un modificador Skin, amb dues subdivisions): surt una forma orgànica, com d'argila. La roba és el material de
# cada peça. La cara: el cap, el nas, les orelles, els ulls (blanc i nina), les celles i la boca, simple.

def _skin(name, punts, m, pare=None, subdiv=2, arestes=None):
    """Una peça orgànica: `punts` = [(x, y, z, rx, ry)], relatius al pivot (l'origen de l'objecte)."""
    me = bpy.data.meshes.new(name)
    vs = [p[:3] for p in punts]
    ed = arestes if arestes is not None else [(i, i + 1) for i in range(len(vs) - 1)]
    me.from_pydata(vs, ed, [])
    o = _link(bpy.data.objects.new(name, me))
    sk = o.modifiers.new('skin', 'SKIN')
    sk.use_smooth_shade = True
    for i, p in enumerate(punts):
        o.data.skin_vertices[0].data[i].radius = (p[3], p[4])
    o.data.skin_vertices[0].data[0].use_root = True
    sd = o.modifiers.new('subd', 'SUBSURF')
    sd.levels = sd.render_levels = subdiv
    o.data.materials.append(m)
    if pare:
        o.parent = pare
    return o


def _buit(name, p, pare=None):
    o = _link(bpy.data.objects.new(name, None))
    o.location = p
    o.empty_display_size = 0.05
    if pare:
        o.parent = pare
    return o


def _ombra(name, pare, mida=(0.42, 0.52), força=0.95):
    """Una taca fosca i difosa a terra, sota els peus (una ombra de contacte): un pla amb un degradat radial."""
    m = bpy.data.materials.get('ombra_contacte')
    if m is None:
        m = bpy.data.materials.new('ombra_contacte')
        m.use_nodes = True
        N, L = m.node_tree.nodes, m.node_tree.links
        N.clear()
        tc = N.new('ShaderNodeTexCoord')
        gr = N.new('ShaderNodeTexGradient')
        gr.gradient_type = 'SPHERICAL'
        pw = N.new('ShaderNodeMath')
        pw.operation = 'POWER'
        pw.inputs[1].default_value = 1.2
        mu = N.new('ShaderNodeMath')
        mu.operation = 'MULTIPLY'
        mu.inputs[1].default_value = força
        tr = N.new('ShaderNodeBsdfTransparent')
        df = N.new('ShaderNodeBsdfDiffuse')
        df.inputs['Color'].default_value = (0.0, 0.0, 0.0, 1)
        mx = N.new('ShaderNodeMixShader')
        out = N.new('ShaderNodeOutputMaterial')
        L.new(tc.outputs['Object'], gr.inputs['Vector'])
        L.new(gr.outputs['Fac'], pw.inputs[0])
        L.new(pw.outputs[0], mu.inputs[0])
        L.new(mu.outputs[0], mx.inputs['Fac'])
        L.new(tr.outputs[0], mx.inputs[1])
        L.new(df.outputs[0], mx.inputs[2])
        L.new(mx.outputs[0], out.inputs['Surface'])
    me = bpy.data.meshes.new(name)
    me.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)])
    o = _link(bpy.data.objects.new(name, me))
    o.data.materials.append(m)
    o.parent = pare
    o.location = (0, -0.03, 0.004)
    o.scale = (mida[0], mida[1], 1)
    o.visible_shadow = False
    return o


def _rampa(u):
    """Un esvaïment de 0 a 1 (per a u fora de [0, 1] es queda a 0 o a 1)."""
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def _cosí(u):
    """Com _rampa(), amb un cosí: també el canvi de pendent és suau."""
    return (1 - math.cos(math.pi * min(1.0, max(0.0, u)))) / 2


def _cua(esvaïx, u):
    """Un esvaïment (`_rampa` o `_cosí`) que arriba abans: la segona meitat ja és gairebé al final, i acaba aturat."""
    a = esvaïx(u)
    return a + (1 - a) * esvaïx(2 * u - 1)


class Sola:
    """La sola d'una bota de costat: l'envolupant convexa inferior, de la punta al taló, tal com surt a la bota
    renderitzada (és corbada, no plana). El peu roda sobre ella: per a cada pas `phi` del peu (negatiu, de talons;
    positiu, de puntetes) sap on és el contacte amb el terra i, per tant, on ha de ser el turmell perquè la sola hi toqui
    sense enfonsar-s'hi ni lliscar-hi. `k` és l'escala del personatge: la sola es mesura en les seves unitats i les
    posicions que torna són al món."""

    def __init__(self, bot, turmell, k):
        self.k = k
        oe = bot.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = oe.to_mesh()
        canvi = turmell.matrix_world.inverted() @ oe.matrix_world
        punts = sorted({(round(p.y, 6), round(p.z, 6)) for p in (canvi @ v.co for v in me.vertices)})
        oe.to_mesh_clear()
        env = []
        for p in punts:          # l'envolupant convexa inferior, de la punta (y petit) al taló
            while len(env) >= 2 and (env[-1][0] - env[-2][0]) * (p[1] - env[-1][1]) - (env[-1][1] - env[-2][1]) * (p[0] - env[-1][0]) <= 1e-12:
                env.pop()
            env.append(p)
        v = self.v = [Vector((0, y, z)) for y, z in env]
        self.pla = min(range(len(v)), key=lambda i: v[i].z)       # el punt més baix: el peu pla
        # El pendent de cada segment (respecte a l'horitzontal, pujant cap al taló) diu a partir de quin pas del peu
        # el vèrtex del davant és el pivot: el peu roda d'un segment a l'altre.
        a = [math.atan2(v[i + 1].z - v[i].z, v[i + 1].y - v[i].y) for i in range(len(v) - 1)]
        self.de = [-x for x in a] + [float('-inf')]
        # On toca a terra cada vèrtex amb el peu pla i el turmell a l'origen: entre un vèrtex i el següent el peu
        # roda quan el segment que els uneix queda pla, i el contacte avança el que ha rodat (no llisca).
        p = self.pla
        H = self.H = [None] * len(v)
        H[p] = v[p].copy()
        for i in range(p, len(v) - 1):
            H[i + 1] = H[i] + Matrix.Rotation(-a[i], 3, 'X') @ (v[i + 1] - v[i])
        for i in range(p, 0, -1):
            H[i - 1] = H[i] + Matrix.Rotation(-a[i - 1], 3, 'X') @ (v[i - 1] - v[i])

    def turmell(self, phi, pla, gir):
        """On ha de ser el turmell (al món) amb el peu al pas `phi`: `pla` és on seria el turmell amb el peu pla, i
        `gir`, cap on mira el peu (radians, com a `posa`)."""
        i = next(j for j in range(len(self.v)) if self.de[j] <= phi)
        return pla + Matrix.Rotation(gir, 3, 'Z') @ ((self.H[i] - Matrix.Rotation(phi, 3, 'X') @ self.v[i]) * self.k)

    def baix(self, phi):
        """El punt més baix de la sola al món, per sota del turmell (un nombre negatiu), amb el peu al pas `phi`."""
        return min((Matrix.Rotation(phi, 3, 'X') @ p).z for p in self.v) * self.k


class Persona:
    """Una persona: `arrel` (als peus; es mou i es gira) i les articulacions (`maluc`, `tronc`, `cap`, `espatlla_e`,
    `colze_e`, `cuixa_e`, `genoll_e`... `_e` és l'esquerra de la persona, a +X quan mira cap a -Y)."""

    def __init__(self, nom, roba, alçada=1.68):
        self.nom = nom
        R = roba
        k = alçada / 1.68
        self.k = k
        A = self.arrel = _buit(nom, (0, 0, 0))
        A.scale = (k, k, k)
        # (0,908: les soles de les botes toquen a terra; amb 0,93 quedaven a dos o tres dits)
        self.maluc = _buit(f'{nom}_maluc', (0, 0, 0.908), A)
        self.repos_maluc = self.maluc.location.copy()
        # L'ombra de contacte: amb la llum a contrallum i la pols, sense ella semblava que flotessin.
        self.ombra = _ombra(f'{nom}_ombra', A)
        self.tronc = _buit(f'{nom}_tronc', (0, 0, 0.08), self.maluc)
        # Les cames.
        for s, c in ((1, 'e'), (-1, 'd')):
            cu = _buit(f'{nom}_cuixa_{c}', (s * 0.095, 0, 0), self.maluc)
            _skin(f'{nom}_cuixa_m_{c}', [(0, 0, 0.06, 0.09, 0.095), (s * 0.004, 0, -0.22, 0.07, 0.075), (0, 0.005, -0.44, 0.056, 0.058), (0, 0.005, -0.5, 0.05, 0.052)], R['cames'], cu)
            ge = _buit(f'{nom}_genoll_{c}', (0, 0.005, -0.445), cu)
            _skin(f'{nom}_canyella_{c}', [(0, 0, 0.05, 0.054, 0.056), (0, 0.012, -0.18, 0.05, 0.052), (0, 0, -0.36, 0.042, 0.044), (0, 0, -0.42, 0.04, 0.042)], R['cames'], ge)
            pe = _buit(f'{nom}_turmell_{c}', (0, 0, -0.39), ge)
            _skin(f'{nom}_bota_{c}', [(0, 0.03, 0.1, 0.048, 0.05), (0, 0.02, -0.01, 0.048, 0.06), (0, -0.07, -0.04, 0.045, 0.04), (0, -0.14, -0.045, 0.04, 0.03)], R['botes'], pe)
            setattr(self, f'cuixa_{c}', cu)
            setattr(self, f'genoll_{c}', ge)
            setattr(self, f'turmell_{c}', pe)
        # La pelvis i el tronc (la jaqueta o la granota).
        _skin(f'{nom}_pelvis', [(-0.1, 0, 0.0, 0.1, 0.1), (0, 0.01, 0.02, 0.13, 0.11), (0.1, 0, 0.0, 0.1, 0.1)], R['cames'], self.maluc, arestes=[(0, 1), (1, 2)])
        T = self.tronc
        _skin(f'{nom}_tronc_m', [(0, 0, -0.12, 0.13, 0.1), (0, 0, -0.02, 0.135, 0.1), (0, -0.005, 0.14, 0.15, 0.1), (0, -0.01, 0.3, 0.18, 0.11), (0, 0.0, 0.38, 0.17, 0.09), (0, 0.0, 0.45, 0.07, 0.06)], R['tronc'], T)
        if R.get('faldons'):     # la jaqueta, per sota de la cintura
            _skin(f'{nom}_faldons', [(0, 0.0, 0.04, 0.15, 0.115), (0, 0.0, -0.14, 0.165, 0.125)], R['tronc'], T)
        coll = _buit(f'{nom}_coll', (0, 0.0, 0.42), T)
        _skin(f'{nom}_coll_m', [(0, 0, -0.06, 0.055, 0.055), (0, -0.005, 0.12, 0.045, 0.045)], R['pell'], coll)
        if R.get('coll_roba'):
            tor(f'{nom}_coll_roba', (0, 0.0, 0.01), 0.07, 0.025, R['coll_roba'], pare=coll, escala=(1.15, 1, 1))
        self.cap = cap = _buit(f'{nom}_cap', (0, 0, 0.11), coll)
        esfera(f'{nom}_crani', (0, 0.005, 0.1), 0.1, R['pell'], escala=(0.92, 1.0, 1.18), pare=cap)
        _skin(f'{nom}_barbeta', [(0, -0.04, 0.03, 0.05, 0.05), (0, -0.07, 0.035, 0.032, 0.03)], R['pell'], cap, subdiv=2)
        _skin(f'{nom}_nas', [(0, -0.088, 0.115, 0.014, 0.012), (0, -0.108, 0.085, 0.016, 0.014)], R['pell'], cap)
        for s in (1, -1):
            esfera(f'{nom}_orella{s}', (s * 0.092, 0.01, 0.1), 0.026, R['pell'], escala=(0.45, 0.8, 1.15), pare=cap)
            esfera(f'{nom}_ull{s}', (s * 0.036, -0.082, 0.115), 0.015, R['ulls_blanc'], pare=cap)
            esfera(f'{nom}_nina{s}', (s * 0.036, -0.095, 0.115), 0.0075, R['ulls'], pare=cap)
            caixa(f'{nom}_cella{s}', (s * 0.038, -0.094, 0.142), (0.034, 0.008, 0.007), R['cabell'], rot=(0, s * 0.12, 0), pare=cap)
        caixa(f'{nom}_boca', (0, -0.094, 0.058), (0.03, 0.006, 0.006), R['boca'], 0.002, pare=cap)
        # Els braços.
        for s, c in ((1, 'e'), (-1, 'd')):
            es = _buit(f'{nom}_espatlla_{c}', (s * 0.175, 0.0, 0.36), T)
            _skin(f'{nom}_braç_{c}', [(-s * 0.02, 0, 0.03, 0.06, 0.06), (s * 0.012, 0, -0.14, 0.048, 0.048), (s * 0.016, 0, -0.27, 0.042, 0.042), (s * 0.016, 0, -0.31, 0.04, 0.04)], R['braços'], es)
            co = _buit(f'{nom}_colze_{c}', (s * 0.016, 0, -0.28), es)
            _skin(f'{nom}_avantbraç_{c}', [(0, 0, 0.03, 0.04, 0.04), (0, -0.003, -0.13, 0.036, 0.034), (0, -0.005, -0.235, 0.028, 0.025), (0, -0.005, -0.27, 0.025, 0.022)], R['avantbraços'], co)
            ma = _buit(f'{nom}_canell_{c}', (0, -0.005, -0.25), co)
            _skin(f'{nom}_ma_{c}', [(0, 0, 0.0, 0.025, 0.018), (0, -0.004, -0.06, 0.03, 0.016), (0, -0.01, -0.1, 0.022, 0.013)], R['mans'], ma)
            _skin(f'{nom}_polze_{c}', [(-s * 0.01, -0.015, -0.02, 0.01, 0.01), (-s * 0.006, -0.03, -0.06, 0.009, 0.009)], R['mans'], ma)
            setattr(self, f'espatlla_{c}', es)
            setattr(self, f'colze_{c}', co)
            setattr(self, f'canell_{c}', ma)
        self.repos()

    # ─── Postures i moviment ─────────────────────────────────────────────────

    def repos(self, f=None):
        """Dempeus, amb els braços una mica separats."""
        for c, s in (('e', 1), ('d', -1)):
            self.rot(f'espatlla_{c}', (0.05, 0, s * 0.06), f)
            self.rot(f'colze_{c}', (-0.25, 0, 0), f)
            self.rot(f'cuixa_{c}', (0, 0, 0), f)
            self.rot(f'genoll_{c}', (0, 0, 0), f)
            self.rot(f'turmell_{c}', (0, 0, 0), f)
        self.rot('tronc', (0, 0, 0), f)
        self.rot('cap', (0, 0, 0), f)
        self.maluc.location = self.repos_maluc
        self.rot('maluc', (0, 0, 0), f)
        if f is not None:
            self.maluc.keyframe_insert('location', frame=f)

    def rot(self, part, e, f=None):
        o = getattr(self, part)
        o.rotation_euler = Euler(e)
        if f is not None:
            o.keyframe_insert('rotation_euler', frame=f)

    def posa(self, p, yaw=0.0, f=None):
        """Posa la persona a `p`, mirant cap a `yaw` (radians; 0 = mira cap a -Y)."""
        self.arrel.location = p
        self.arrel.rotation_euler = (0, 0, yaw)
        if f is not None:
            self.arrel.keyframe_insert('location', frame=f)
            self.arrel.keyframe_insert('rotation_euler', frame=f)

    def _llargada(self, kappa):
        """La distància del maluc al turmell amb el genoll doblegat `kappa` radians."""
        return (self.genoll_e.location + Matrix.Rotation(kappa, 3, 'X') @ self.turmell_e.location).length

    def _cama(self, c, A, gir, phi, M, Rm, f):
        """La cama `c` perquè el turmell arribi a `A` (al món) i el peu miri cap a `gir` amb el pas `phi`: es resol
        amb dos ossos (la cuixa i la canyella), amb el genoll cap endavant. `M` és la matriu del maluc i `Rm` la seva
        rotació al món (junt amb la de l'arrel), sense esperar l'actualització de l'escena."""
        K = self.genoll_e.location                      # on és el genoll respecte al maluc
        T = self.turmell_e.location                     # i el turmell respecte al genoll
        w = M.inverted() @ A - Vector((0.095 * (1 if c == 'e' else -1), 0, 0))
        # El genoll: l'angle a què la cuixa (K) i la canyella (T) arriben a la distància w (i no més estirades).
        kappa = math.atan2(K.y, -K.z) + math.acos(max(-1.0, min(1.0, (w.length_squared - K.length_squared - T.length_squared) / (2 * T.length * K.length))))
        v = K + Matrix.Rotation(kappa, 3, 'X') @ T      # el turmell respecte al maluc, amb la cuixa quieta
        gamma = math.atan2(v.y, -v.z)                   # amb el genoll doblegat, el turmell queda una mica enrere de l'eixa
        u = w.normalized()
        front = Vector((0, -1, 0))
        denant = (front - u * front.dot(u)).normalized()                 # cap endavant, en el pla de la cama
        amunt = -(u * math.cos(gamma) + denant * math.sin(gamma))        # l'eixa de la cuixa, cap amunt
        lateral = denant.cross(u)                                          # perpendicular al pla de la cama: el genoll hi doblega cap endavant
        cuixa = Matrix((lateral, amunt.cross(lateral), amunt)).transposed()
        self.rot(f'cuixa_{c}', cuixa.to_euler(), f)
        self.rot(f'genoll_{c}', (kappa, 0, 0), f)
        peu = Matrix.Rotation(gir, 3, 'Z') @ Matrix.Rotation(phi, 3, 'X')
        self.rot(f'turmell_{c}', ((Rm @ cuixa @ Matrix.Rotation(kappa, 3, 'X')).inverted() @ peu).to_euler(), f)

    def camina(self, punts, f0, velocitat=1.25, pas=0.6, aturada=True, braços=(1.0, 1.0), frenada=1.1):
        """Camina per una línia de punts (x, y) a partir del fotograma f0 i torna el fotograma on arriba. Si `aturada`,
        els últims `frenada` metres alenteix i es para, amb els peus junts, en repòs. `braços` és quant balancega cada
        braç (esquerra, dreta): menys, si porta alguna cosa a la mà.

        Els peus no llisquen: cada passa cau on li toca (mig pas per davant del cos) i el peu hi queda clavat mentre
        fa suport, rodant sobre la sola (de taló, pla i de punta), i les cames es resolen per arribar-hi (`_cama`).
        El maluc és on arriben les cames: és on més baix quan les dues fan suport i puja al mig de la passa; es gira i
        s'inclina cap al costat que queda lliure, el tronc i els braços hi van al contrari i el cap s'aguanta."""
        bpy.context.view_layer.update()
        k, v0 = self.k, velocitat
        sola = Sola(bpy.data.objects[f'{self.nom}_bota_e'], self.turmell_e, k)
        P = [Vector((x, y, 0.0)) for x, y in punts]
        tros, D = [], 0.0
        for a, b in zip(P, P[1:]):
            if (b - a).length > 1e-9:
                tros.append((a, b - a, D))
                D += (b - a).length

        def lloc(s):                       # el punt del camí a la longitud recorreguda s (abans del començament es perllonga)
            for a, d, s0 in tros:
                if s <= s0 + d.length:
                    return a + d * ((s - s0) / d.length)
            return P[-1]

        def rumbo(s):                      # cap on va el camí a la longitud s
            for a, d, s0 in tros:
                if s <= s0 + d.length:
                    return d.normalized()
            return tros[-1][1].normalized()

        L = min(frenada, D / 2) if aturada else 0.0         # els últims metres, alentint
        t_recta, t_frena = (D - L) / v0, 2 * L / v0
        n = int(math.ceil((t_recta + t_frena) * FPS - 1e-6))

        def marxa(t):                      # (longitud recorreguda, velocitat) del cos al temps t
            if t <= t_recta:
                return min(D, t * v0), v0
            u = min(1.0, (t - t_recta) / t_frena) if t_frena else 1.0   # alenteix amb un cosí, suau als dos caps
            return D - L + L * (u + math.sin(math.pi * u) / math.pi), v0 * (1 + math.cos(math.pi * u)) / 2

        def passa(v):                      # la llargada d'una passa segons la velocitat (més curta quan alenteix)
            return pas * math.sqrt(min(1.0, v / v0))

        def davant(v):                     # quant cau el peu per davant del cos
            return 0.42 * passa(v)

        def darrere(v):                    # quant queda el peu per darrere del cos quan s'aixeca
            return max(0.15, 0.78 * passa(v))

        def aire(v):                       # els segons que un peu passa a l'aire
            return min(0.5, max(0.35, 0.8 * pas / math.sqrt(max(v, 0.2) * v0)))

        def pas_peu(v):                    # el pas del peu en arribar (de puntetes) i en marxar (de talons)
            q = min(1.0, v / v0)
            return -0.45 * q, 0.87 * q

        def passa_peu(c, p, i, v):          # una passa del peu `c`: arriba al fotograma i a la longitud p del camí
            r = rumbo(p)
            cama = (self.genoll_e.location + self.turmell_e.location) if c == 'e' else (self.genoll_d.location + self.turmell_d.location)
            pla = lloc(p) + Vector((-r.y, r.x, 0)) * (0.095 * k * (1 if c == 'e' else -1)) - r * (cama.y * k)   # el turmell del peu pla, on el deixa la cama en repòs
            pla.z = -sola.v[sola.pla].z * k                # i a l'alçada de la sola
            return {'creu': i, 'p': p, 'pla': pla, 'gir': math.atan2(r.x, -r.y), 'arribar': pas_peu(v)[0], 'marxar': 0.0, 'v': v, 'A0': None, 'aixeca': None}

        # On cau cada passa. Es camina des d'una mica abans de f0 (ja venia caminant), així el pla comença en plena
        # marxa: un peu s'aixeca quan l'altre és a terra i el cos ja l'ha deixat prou enrere, i va a l'aire cap a on
        # trobarà el cos.
        i0 = -int(2.4 * pas / v0 * FPS) - 1
        s0 = marxa(i0 / FPS)[0]
        passos = {'e': [passa_peu('e', s0 - darrere(v0), i0, v0)], 'd': [passa_peu('d', s0 - darrere(v0) + pas, i0 - 4, v0)]}
        seg = {'e': None, 'd': None}       # la passa cap a on va cada peu, si és a l'aire
        i = i0
        while i <= n + 30 and (i <= n or seg['e'] or seg['d']):   # fins que, un cop parat, els dos peus siguin a terra
            s, v = marxa(i / FPS)
            for c in 'ed':                 # els peus que arriben a terra
                if seg[c] and i >= seg[c]['creu']:
                    passos[c].append(seg[c])
                    seg[c] = None
            for c in 'ed':                 # els peus que s'aixequen
                o = 'd' if c == 'e' else 'e'
                if not seg[c] and not seg[o] and i >= passos[o][-1]['creu'] + 2 and s >= passos[c][-1]['p'] + darrere(v):
                    il = i + max(2, round(aire(v) * FPS))
                    sl, vl = marxa(il / FPS)
                    pn = min(D, sl + davant(vl))
                    if aturada and pn >= D - 0.3:      # la passa per aturar-se: el peu cau on acabarà el cos
                        pn = D
                    x = passos[c][-1]
                    x['marxar'], x['aixeca'] = pas_peu(v)[1], i
                    x['A0'] = sola.turmell(x['marxar'], x['pla'], x['gir'])
                    seg[c] = passa_peu(c, pn, il, marxa(il / FPS)[1])
            i += 1
        n = i - 1

        # Les postures, fotograma a fotograma: on és cada peu (a terra, rodant sobre la sola, o a l'aire), quant pesa,
        # i fins a quina alçada arribarien les cames.
        h_repos = self.repos_maluc.z
        h_mig = -sola.v[sola.pla].z + self._llargada(0.3)         # el maluc al mig de la passa, el genoll una mica doblegat
        l_max = self._llargada(0.07)                              # la cama gairebé estirada: més no arriba caminant
        l_dret = self._llargada(0)                                # i estirada del tot (parada, no llisqui)
        files, g = [], 0.0
        for i in range(n + 1):
            s, v = marxa(i / FPS)
            r = rumbo(s)
            pos = lloc(s)
            A, phi, gir_peu, pes, terra = {}, {}, {}, {}, {}
            for c in 'ed':
                st = [q for q in passos[c] if q['creu'] <= i]
                x, u = st[-1], i - st[-1]['creu']
                if x['aixeca'] is None or i <= x['aixeca']:      # a terra: arriba de taló, s'aplana i marxa de punta
                    dur = (x['aixeca'] if x['aixeca'] is not None else n + 12) - x['creu']
                    r1, r0 = min(0.11 * FPS, 0.25 * dur), 0.55 * dur
                    if u < r1:
                        phi[c], pes[c] = x['arribar'] * (1 - math.sin(math.pi / 2 * u / r1)), u / r1
                    elif u < r0:
                        phi[c], pes[c] = 0.0, 1.0
                    else:
                        w = (u - r0) / max(1.0, dur - r0)
                        phi[c], pes[c] = x['marxar'] * w * w, 1 - w
                    A[c], gir_peu[c], terra[c] = sola.turmell(phi[c], x['pla'], x['gir']), x['gir'], True
                else:                                            # a l'aire: puja, avança i es posa de taló
                    y = passos[c][len(st)]
                    u = (i - x['aixeca']) / (y['creu'] - x['aixeca'])
                    A1 = sola.turmell(y['arribar'], y['pla'], y['gir'])
                    dalt = -sola.v[sola.pla].z * k + 0.13 * math.sqrt(min(1.0, x['v'] / v0))
                    if u < 0.3:
                        z, phi[c] = x['A0'].z + (dalt - x['A0'].z) * _cosí(u / 0.3), x['marxar'] + 0.25 * _cosí(u / 0.3)
                    else:
                        t = _cua(_cosí, (u - 0.3) / 0.7)           # baixa, es posa de taló i arriba gairebé aturat
                        z, phi[c] = dalt + (A1.z - dalt) * t, x['marxar'] + 0.25 + (y['arribar'] - x['marxar'] - 0.25) * t
                    A[c] = x['A0'].lerp(A1, _cua(_rampa, u))
                    A[c].z = max(z, -sola.baix(phi[c]) + 0.012 * math.sin(math.pi * u))     # per sobre del terra
                    gir_peu[c], pes[c], terra[c] = x['gir'] + (y['gir'] - x['gir']) * _rampa(u), 0.0, False
            g += (max(-1.0, min(1.0, (A['e'] - A['d']).dot(r) / (1.1 * pas))) - g) * (1 - math.exp(-1 / (0.07 * FPS)))
            qv = min(1.0, v / v0)
            lat = (pes['e'] - pes['d']) / (pes['e'] + pes['d']) if pes['e'] + pes['d'] > 1e-6 else 0.0
            gir = math.atan2(r.x, -r.y)
            inclina, gira = -0.07 * lat * qv, -0.085 * g * qv     # el maluc cap al costat lliure; +1 a `g`: l'esquerra davant
            M = (Matrix.Translation(pos) @ Euler((0, 0, gir)).to_matrix().to_4x4() @ Matrix.Diagonal((k, k, k, 1.0))
                 @ Matrix.Translation((0.022 * lat * qv, 0, 0)) @ Euler((inclina, 0, gira)).to_matrix().to_4x4())
            llarg = {c: (M @ Vector((0.095 * (1 if c == 'e' else -1), 0, 0)) - A[c]).xy.length for c in 'ed'}   # maluc–turmell, en horitzontal

            def fins(l):                   # l'alçada màxima del maluc perquè les cames arribin on van, estirant-se fins a `l` (també el peu
                return min((A[c].z + math.sqrt(max(0.0, (k * l) ** 2 - llarg[c] ** 2))) / k for c in 'ed')   # a l'aire: així baixa a poc a poc a rebre'l)

            files.append(dict(v=v, qv=qv, g=g, lat=lat, pos=pos, gir=gir, A=A, phi=phi, gir_peu=gir_peu, terra=terra,
                              lim=fins(l_max), dur=fins(l_dret)))

        # L'alçada del maluc: les cames no arriben més amunt de `lim`, i és just quan un peu arriba (estirat) queden
        # més curtes: és la vall. D'una arribada a l'altra el maluc puja fins al mig de la passa i torna a baixar; en
        # aturar-se, torna a l'alçada de repòs.
        valls = sorted(x['creu'] for c in 'ed' for x in passos[c] if -3 <= x['creu'] <= n)       # les arribades de peu
        mig = round(pas / v0 * FPS)                                                        # mitja passa, en fotogrames
        if valls:
            valls = ([valls[0] - mig] if valls[0] > 0 else []) + valls + ([valls[-1] + mig] if valls[-1] < n else [])
        sostre = files[0]['lim']                   # el límit de les cames pot baixar de cop (cal, perquè el peu arribi al terra), però
        for i, F in enumerate(files):              # no pot pujar de cop: si no, en deixar anar el peu de darrere el maluc saltaria
            b = h_mig
            if valls:
                kk = max(x for x in range(len(valls) - 1) if valls[x] <= i)
                w = (i - valls[kk]) / (valls[kk + 1] - valls[kk])
                baix = [min(F_['lim'] for F_ in files[max(0, min(n, t) - 1):min(n, max(0, t)) + 2]) for t in valls[kk:kk + 2]]   # fons de cada vall
                b = baix[0] * (1 - w) + baix[1] * w + (h_mig - (baix[0] + baix[1]) / 2) * (1 - math.cos(2 * math.pi * w)) / 2
            q = 1 - min(1.0, F['v'] / (0.25 * v0))                # en parar-se, el maluc torna a l'alçada de repòs
            sostre = min(F['lim'], sostre + 0.012)
            F['h'] = min(min(min(b, h_mig), sostre) * (1 - q) + h_repos * q, F['dur'])

        # Les claus.
        for i, F in enumerate(files):
            fi = f0 + i
            qv, g, lat = F['qv'], F['g'], F['lat']
            inclina, gira = -0.07 * lat * qv, -0.085 * g * qv
            self.posa(F['pos'], F['gir'], fi)
            self.maluc.location = (0.022 * lat * qv, 0, F['h'])
            self.maluc.rotation_euler = (inclina, 0, gira)
            self.maluc.keyframe_insert('location', frame=fi)
            self.maluc.keyframe_insert('rotation_euler', frame=fi)
            Rm = Euler((0, 0, F['gir'])).to_matrix() @ self.maluc.rotation_euler.to_matrix()
            M = (Matrix.Translation(F['pos']) @ Euler((0, 0, F['gir'])).to_matrix().to_4x4() @ Matrix.Diagonal((k, k, k, 1.0))
                 @ Matrix.Translation(self.maluc.location) @ Rm.to_4x4())
            for c in 'ed':
                self._cama(c, F['A'][c], F['gir_peu'][c], F['phi'][c], M, Rm, fi)
            for c, sgn, b in (('e', 1, braços[0]), ('d', -1, braços[1])):
                enrere = sgn * g                                  # cada braç va al contrari de la cama del mateix costat
                self.rot(f'espatlla_{c}', (0.05 + 0.42 * qv * enrere * b, 0, sgn * (0.06 + 0.04 * qv)), fi)
                self.rot(f'colze_{c}', (-(0.25 + 0.4 * qv * b * max(0.0, -enrere)), 0, 0), fi)
            tronc = (0.05 * qv, -0.6 * inclina, 0.1 * g * qv)     # el tronc, al contrari del maluc; el cap, quiet
            self.rot('tronc', tronc, fi)
            self.rot('cap', (-0.6 * tronc[0], -0.75 * (inclina + tronc[1]), -0.85 * (gira + tronc[2])), fi)
        if aturada:
            self.repos(f0 + n)
        return f0 + n

    # ─── Dreta: el pes, la respiració, la mirada i els gestos ────────────────

    def dempeus(self, f0, f1, pes=((0, 0.0),), mira=(), assenteix=(), separa=0.115, avança=0.07, obre=0.14,
                baixa=0.018, respira=3.8, fase=0.0):
        """Dreta i quieta de f0 a f1, a on l'ha deixat `posa` (sense claus a l'arrel: els peus no es mouen), però viva:
        respira, i el pes passa d'una cama a l'altra (el maluc va cap a la cama que aguanta i hi puja, la de l'altra
        banda s'afluixa i doblega el genoll; el tronc i el cap compensen). Les cames es resolen cada fotograma
        (`_cama`), amb els peus clavats.

        `pes` = [(f, w)]: a partir del fotograma f el pes va cap a w (+1 a l'esquerra, -1 a la dreta, 0 repartit), en
        un segon. `mira` = [(f, (x, y, z))]: a partir de f gira el cap cap a aquell punt del món (el cap primer, el tronc
        darrere i menys); el primer, des de f0. `assenteix` = fotogrames on fa que sí amb el cap. `separa`, `avança` i
        `obre`: els peus (meitat de la distància entre ells, quant va endavant l'esquerre, quant s'obren les puntes)."""
        bpy.context.view_layer.update()
        k = self.k
        pos = self.arrel.location.copy()
        yaw = self.arrel.rotation_euler.z
        Ry = Matrix.Rotation(yaw, 3, 'Z')
        Ma = Matrix.Translation(pos) @ Ry.to_4x4() @ Matrix.Diagonal((k, k, k, 1.0))
        h0 = self.repos_maluc.z
        cama = self.genoll_e.location + self.turmell_e.location
        peus = {}
        for c, s in (('e', 1), ('d', -1)):
            local = Vector((s * separa, cama.y - s * avança / 2, h0 + cama.z))
            peus[c] = (Ma @ local, yaw + s * obre)

        def corba(claus, f, dur):          # el valor de `claus` [(f, v)] al fotograma f: cada canvi, amb un cosí de `dur` fotogrames
            v = claus[0][1]
            for fa, va in claus[1:]:
                if f >= fa:
                    v = v + (va - v) * _cosí((f - fa) / dur)
            return v

        def angle(p):                      # cap on cau el punt p, respecte a on mira el cos (radians, com Z del cap)
            d = Ry.inverted() @ (Vector(p) - (pos + Vector((0, 0, 1.5 * k))))
            return math.atan2(d.x, -d.y), math.atan2(d.z, d.xy.length)

        girs = [(f0 if i == 0 else f, angle(p)) for i, (f, p) in enumerate(mira)] or [(f0, (0.0, 0.0))]
        gz = [(f, a[0]) for f, a in girs]
        gx = [(f, a[1]) for f, a in girs]
        for f in range(f0, f1 + 1):
            t = f / FPS
            w = corba(list(pes), f, 1.0 * FPS)
            b = math.sin(2 * math.pi * (t / respira + fase))
            sway = 0.006 * math.sin(2 * math.pi * (t / (2.7 * respira) + fase * 0.7))   # un vaivé molt lent, de costat
            self.maluc.location = (0.03 * w + sway, 0.004 * b, h0 - baixa + 0.0015 * b)
            self.maluc.rotation_euler = (0.0, -0.06 * w, 0.04 * w)
            self.maluc.keyframe_insert('location', frame=f)
            self.maluc.keyframe_insert('rotation_euler', frame=f)
            Rm = Ry @ self.maluc.rotation_euler.to_matrix()
            M = Ma @ Matrix.Translation(self.maluc.location) @ self.maluc.rotation_euler.to_matrix().to_4x4()
            for c in 'ed':
                self._cama(c, peus[c][0], peus[c][1], 0.0, M, Rm, f)
            # La mirada: el cap hi va en uns 0,4 s, el tronc el segueix més a poc a poc i només una part.
            cz, tz = corba(gz, f, 0.4 * FPS), corba(gz, f, 0.9 * FPS)
            cx = corba(gx, f, 0.4 * FPS)
            tronc_z = 0.35 * tz
            self.rot('tronc', (0.012 * b, 0.6 * 0.06 * w, tronc_z - 0.03 * w), f)
            nod = sum(0.16 * math.sin(math.pi * min(1.0, max(0.0, (f - fa) / (0.55 * FPS)))) ** 2 for fa in assenteix)
            self.rot('cap', (-0.85 * cx - 0.008 * b + nod, -0.5 * 0.6 * 0.06 * w, cz - tronc_z), f)

    def gesticula(self, c, f0, f1, amunt=1.0, llavor=0):
        """Parla amb el braç `c` ('e' o 'd') de f0 a f1: l'aixeca, amb l'avantbraç endavant i el palmell obert, hi fa uns
        quants cops al ritme de la frase i el torna a baixar. `amunt`, quant l'aixeca."""
        s = 1 if c == 'e' else -1
        rnd = random.Random(llavor)
        esp0 = tuple(getattr(self, f'espatlla_{c}').rotation_euler)
        col0 = tuple(getattr(self, f'colze_{c}').rotation_euler)
        can0 = tuple(getattr(self, f'canell_{c}').rotation_euler)
        self.rot(f'espatlla_{c}', esp0, f0)
        self.rot(f'colze_{c}', col0, f0)
        self.rot(f'canell_{c}', can0, f0)
        f = f0 + 8
        while f < f1 - 10:
            e = (-0.32 * amunt + rnd.uniform(-0.1, 0.06), 0, -s * (0.18 + rnd.uniform(0, 0.12)) * amunt)
            self.rot(f'espatlla_{c}', e, f)
            self.rot(f'colze_{c}', (-1.25 * amunt + rnd.uniform(-0.25, 0.2), 0, 0), f)
            self.rot(f'canell_{c}', (rnd.uniform(-0.3, 0.1), s * rnd.uniform(0.3, 0.8), 0), f)
            f += rnd.randint(7, 11)
        self.rot(f'espatlla_{c}', esp0, f1)
        self.rot(f'colze_{c}', col0, f1)
        self.rot(f'canell_{c}', can0, f1)

    def saluda(self, c, f0, durada=30):
        """Aixeca la mà `c` per saludar (la mà a l'alçada de la cara, un moviment curt del canell) i la torna a baixar."""
        s = 1 if c == 'e' else -1
        esp0 = tuple(getattr(self, f'espatlla_{c}').rotation_euler)
        col0 = tuple(getattr(self, f'colze_{c}').rotation_euler)
        can0 = tuple(getattr(self, f'canell_{c}').rotation_euler)
        self.rot(f'espatlla_{c}', esp0, f0)
        self.rot(f'colze_{c}', col0, f0)
        self.rot(f'canell_{c}', can0, f0)
        dalt = f0 + 10
        for i, f in enumerate(range(dalt, f0 + durada - 8, 5)):
            self.rot(f'espatlla_{c}', (-0.75, -s * 0.5, 0), f)
            self.rot(f'colze_{c}', (-2.0, 0, 0), f)
            self.rot(f'canell_{c}', (0, (s * 0.25) * (1 if i % 2 else -1), 0), f)
        fi = f0 + durada + 6
        self.rot(f'espatlla_{c}', esp0, fi)
        self.rot(f'colze_{c}', col0, fi)
        self.rot(f'canell_{c}', can0, fi)


def materials_persones():
    """Els materials de les tres: la pell, els cabells, i la roba de cadascuna."""
    M = {}
    M['ulls_blanc'] = mat('ulls_blanc', '#e8e2da', 0.25)
    M['boca'] = mat('boca', '#8a3a36', 0.5)
    iri = dict(
        pell=mat('pell_iri', '#e8b896', 0.5, sss=0.25),
        ulls=mat('ulls_iri', '#2a1a10', 0.15),
        cabell=brut('cabell_iri', '#3a2416', '#5a3a22', 30, (0.4, 0.6), bump=0.4),
        tronc=brut('jaqueta_iri', '#6a4028', '#4a2a18', 6, (0.35, 0.65), bump=0.25),
        braços=None, avantbraços=None,
        cames=brut('pantalons_iri', '#3a4a2c', '#2c3822', 8, (0.6, 0.85), bump=0.3),
        botes=brut('botes_iri', '#3a2418', '#24160e', 8, (0.3, 0.55), bump=0.1),
        coll_roba=mat('coll_iri', '#e8dcc0', 0.8),
        faldons=True,
    )
    iri['braços'] = iri['avantbraços'] = iri['tronc']
    iri['mans'] = iri['pell']
    vet = dict(
        pell=mat('pell_vet', '#b07a52', 0.5, sss=0.22),
        ulls=mat('ulls_vet', '#1a120c', 0.15),
        cabell=brut('cabell_vet', '#141210', '#24201c', 30, (0.35, 0.55), bump=0.4),
        tronc=brut('granota_vet', '#2c4a7a', '#203a62', 5, (0.55, 0.8), bump=0.3),
        cames=None, braços=None,
        botes=brut('botes_vet', '#4a2c1a', '#2a180e', 8, (0.3, 0.55), bump=0.1),
    )
    vet['cames'] = vet['braços'] = vet['tronc']
    vet['avantbraços'] = vet['mans'] = vet['pell']
    pilot = dict(
        pell=mat('pell_pilot', '#c89070', 0.5, sss=0.2),
        ulls=mat('ulls_pilot', '#1a120c', 0.15),
        cabell=mat('cabell_pilot', '#20160e', 0.5),
        tronc=brut('vestit_pilot', '#d8d0c0', '#b8ae9a', 5, (0.5, 0.75), bump=0.25),
        botes=brut('botes_pilot', '#2a2a2c', '#1a1a1c', 8, (0.3, 0.5), bump=0.1),
        mans=mat('guants_pilot', '#2a2826', 0.6),
        coll_roba=mat('coll_pilot', '#e07a5a', 0.6),
    )
    pilot['cames'] = pilot['braços'] = pilot['avantbraços'] = pilot['tronc']
    for d in (iri, vet, pilot):
        d['ulls_blanc'] = M['ulls_blanc']
        d['boca'] = M['boca']
    return iri, vet, pilot


def iri(R):
    """L'Iri: cabells castanys llargs i arrissats, jaqueta de pell marró amb insígnies, pantalons verds."""
    p = Persona('iri', R, 1.66)
    C = R['cabell']
    # Els cabells: un volum de boles al crani, i rínxols que baixen per l'esquena.
    random.seed(3)
    esfera('iri_cabell_dalt', (0, 0.02, 0.13), 0.112, C, escala=(1.0, 1.05, 1.05), pare=p.cap)
    for i in range(46):
        a = random.uniform(-1.9, 1.9)
        z = random.uniform(-0.34, 0.1)
        rr = 0.1 + 0.03 * (1 - (z + 0.34) / 0.44)
        x, y = math.sin(a) * rr, 0.02 + abs(math.cos(a)) * rr * 0.9 + (0.03 if abs(a) < 1 else 0)
        if y < 0.02:
            y = 0.04
        esfera(f'iri_rinxol{i}', (x, y, 0.1 + z), random.uniform(0.032, 0.045), C, segs=12, pare=p.cap)
    for s in (1, -1):        # el serrell, de costat
        esfera(f'iri_serrell{s}', (s * 0.06, -0.05, 0.19), 0.045, C, escala=(1, 0.8, 0.7), segs=16, pare=p.cap)
    # Les insígnies (corall i menta) al pit.
    esfera('iri_insignia1', (0.07, -0.11, 0.27), 0.016, mat('ins_corall', '#e06a4a', 0.4), escala=(1, 0.3, 1), segs=12, pare=p.tronc)
    esfera('iri_insignia2', (0.11, -0.105, 0.25), 0.016, mat('ins_menta', '#4ab88a', 0.4), escala=(1, 0.3, 1), segs=12, pare=p.tronc)
    # La cremallera.
    caixa('iri_cremallera', (0.0, -0.112, 0.1), (0.006, 0.004, 0.5), mat('metall_fosc', '#3a3634', 0.3, 1), pare=p.tronc)
    return p


def vet(R):
    """La Vet: la mecànica. Cabells negres en un monyo, les ulleres daurades al front, granota blava i cinturó."""
    p = Persona('vet', R, 1.62)
    C = R['cabell']
    esfera('vet_cabell', (0, 0.015, 0.13), 0.108, C, escala=(1.0, 1.05, 1.0), pare=p.cap)
    random.seed(5)
    for i in range(14):      # el monyo, desfet
        esfera(f'vet_monyo{i}', (random.uniform(-0.04, 0.04), 0.07 + random.uniform(-0.02, 0.03), 0.22 + random.uniform(-0.02, 0.04)),
               random.uniform(0.03, 0.045), C, segs=12, pare=p.cap)
    for i in range(5):       # els cabells que s'escapen
        esfera(f'vet_floc{i}', (random.uniform(-0.09, 0.09), -0.03, 0.17 + random.uniform(-0.01, 0.02)), 0.03, C, escala=(1, 0.7, 0.6), segs=12, pare=p.cap)
    OR = mat('ulleres_or', '#d8a838', 0.25, 1.0)
    VIDRE = mat('ulleres_vidre', '#4ac8e0', 0.05, 0.0, '#3ab8d0', 0.6)
    for s in (1, -1):
        tor(f'vet_ullera{s}', (s * 0.04, -0.09, 0.19), 0.03, 0.009, OR, rot=(math.pi / 2 - 0.5, 0, 0), pare=p.cap)
        esfera(f'vet_vidre{s}', (s * 0.04, -0.09, 0.19), 0.027, VIDRE, escala=(1, 0.35, 1), pare=p.cap)
    tor('vet_corretja', (0, 0.0, 0.17), 0.108, 0.007, mat('corretja', '#2a1c14', 0.6), rot=(0.25, 0, 0), pare=p.cap, escala=(0.95, 1.05, 1))
    # El cinturó i les mànigues arremangades.
    tor('vet_cinturo', (0, 0.0, 0.01), 0.13, 0.022, mat('cinturo', '#1a1614', 0.4), pare=p.tronc, escala=(1.06, 0.8, 1))
    caixa('vet_sivella', (0, -0.112, 0.01), (0.05, 0.01, 0.035), OR, 0.004, pare=p.tronc)
    for c in ('e', 'd'):
        tor(f'vet_maniga_{c}', (0, 0, -0.005), 0.045, 0.018, R['tronc'], pare=getattr(p, f'colze_{c}'))
    caixa('vet_butxaca', (0.075, -0.108, 0.27), (0.07, 0.01, 0.07), R['tronc'], 0.005, pare=p.tronc)
    caixa('vet_boli', (0.09, -0.115, 0.3), (0.008, 0.008, 0.05), mat('boli', '#e0b020', 0.4), pare=p.tronc)
    return p


def pilot(R, casc=True):
    """La pilot nova (la jugadora): vestit de vol crema amb el corall de la Bessona, i el casc amb la visera fosca
    (no se li veu la cara: és qui juga)."""
    p = Persona('pilot', R, 1.7)
    CORALL = mat('corall_pilot', '#e06a4a', 0.5)
    for c in ('e', 'd'):
        caixa(f'pilot_franja_{c}', (0, -0.05, -0.2), (0.11, 0.02, 0.05), CORALL, 0.01, pare=getattr(p, f'cuixa_{c}'))
    caixa('pilot_arnes', (0, -0.11, 0.2), (0.24, 0.015, 0.05), mat('arnes', '#3a3634', 0.5), 0.01, pare=p.tronc)
    caixa('pilot_pegat', (-0.09, -0.105, 0.3), (0.05, 0.01, 0.035), CORALL, 0.005, pare=p.tronc)
    if casc:
        BLANC = mat('casc', '#ece6da', 0.25, coat=0.6)
        VISERA = mat('visera', '#16121a', 0.05, 0.6, coat=1.0)
        esfera('pilot_casc', (0, 0.005, 0.11), 0.135, BLANC, escala=(0.95, 1.05, 1.0), pare=p.cap)
        esfera('pilot_visera', (0, -0.035, 0.105), 0.122, VISERA, escala=(0.86, 0.85, 0.72), pare=p.cap)
        caixa('pilot_casc_franja', (0, 0.0, 0.245), (0.03, 0.2, 0.02), CORALL, 0.008, pare=p.cap)
    return p


# ─── Càmera i render ─────────────────────────────────────────────────────────

def camera(lens=35, sensor=36):
    d = bpy.data.cameras.new('cam')
    d.lens = lens
    d.sensor_width = sensor
    d.clip_start = 0.05
    d.clip_end = 1.0e7
    o = _link(bpy.data.objects.new('cam', d))
    scene.camera = o
    return o


def mira(cam, p, objectiu, f=None, roll=0.0):
    cam.location = p
    q = (Vector(objectiu) - Vector(p)).to_track_quat('-Z', 'Y')
    e = q.to_euler()
    if roll:
        e.rotate_axis('Z', roll)
    cam.rotation_euler = e
    if f is not None:
        cam.keyframe_insert('location', frame=f)
        cam.keyframe_insert('rotation_euler', frame=f)


def enfoca(cam, dist, f_stop=2.8, f=None):
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = dist
    cam.data.dof.aperture_fstop = f_stop
    if f is not None:
        cam.data.dof.keyframe_insert('focus_distance', frame=f)


def suau(objs=None):
    """Les corbes d'animació, amb entrada i sortida suaus (de les claus posades a mà: càmeres i naus)."""
    for o in objs or scene.objects:
        ad = o.animation_data
        for a in ([ad.action] if ad and ad.action else []) + ([o.data.animation_data.action] if getattr(o, 'data', None) is not None and getattr(o.data, 'animation_data', None) and o.data.animation_data.action else []):
            for fc in _fcurves(a):
                for k in fc.keyframe_points:
                    k.interpolation = 'BEZIER'
                    k.easing = 'AUTO'


def _fcurves(action):
    if hasattr(action, 'fcurves') and action.fcurves is not None:
        try:
            return list(action.fcurves)
        except TypeError:
            pass
    out = []
    for layer in getattr(action, 'layers', []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                out.extend(bag.fcurves)
    return out


def lineal(o):
    ad = o.animation_data
    if ad and ad.action:
        for fc in _fcurves(ad.action):
            for k in fc.keyframe_points:
                k.interpolation = 'LINEAR'


def renderitza(pla, f0, f1):
    """Fa els fotogrames f0..f1 a sortida/<pla>/NNNN.png (o només un, amb --prova o --fotograma)."""
    d = os.path.join(OUT, 'esborrany', pla) if ESBORRANY else os.path.join(OUT, pla)
    os.makedirs(d, exist_ok=True)
    scene.frame_start, scene.frame_end = f0, f1
    if ESBORRANY:
        scene.frame_step = 3
        scene.render.resolution_percentage = 50
    if PROVA or NOMES is not None:
        f = NOMES if NOMES is not None else (f0 + f1) // 2
        scene.frame_set(f)
        scene.render.filepath = os.path.join(d, f'prova_{f:04d}.png')
        bpy.ops.render.render(write_still=True)
        print('PROVA ->', scene.render.filepath)
        return
    scene.render.filepath = os.path.join(d, '')
    scene.render.use_overwrite = '--continua' not in sys.argv     # amb --continua, salta els fotogrames que ja hi són
    bpy.ops.render.render(animation=True)
    print('FET ->', d)


# ─── Els models del joc, amb aire real ───────────────────────────────────────

def colors_glb(nom_glb):
    """Els colors dels materials d'un .glb del joc (el baseColorFactor de cada material, pel nom)."""
    import json as _json
    import struct
    with open(os.path.join(MODELS, f'{nom_glb}.glb'), 'rb') as f:
        f.read(12)
        n, _ = struct.unpack('<II', f.read(8))
        doc = _json.loads(f.read(n))
    return {m['name']: m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1]) for m in doc.get('materials', [])}


def realista(objs, escala=0.05, brutor=0.45, panell=None, colors=None):
    """Els materials dels models del joc (colors plans) amb brutícia: el color multiplicat per un soroll, rugositat
    que varia, un relleu fi i, si es diu `panell` (la mida en unitats del model), juntes de planxes."""
    fets = {}
    for o in objs:
        if o.type != 'MESH':
            continue
        for i, m in enumerate(o.data.materials):
            if not m or not m.use_nodes:
                continue
            if m.name in fets:
                continue
            fets[m.name] = m
            N, L = m.node_tree.nodes, m.node_tree.links
            p = next((n for n in N if n.type == 'BSDF_PRINCIPLED'), None)
            if not p or (p.inputs['Emission Strength'].default_value * max(p.inputs['Emission Color'].default_value[:3]) > 0.05) or p.inputs['Emission Color'].links:
                continue
            base_in = p.inputs['Base Color']
            src = base_in.links[0].from_socket if base_in.links else None
            rgb = N.new('ShaderNodeRGB')
            rgb.outputs[0].default_value = base_in.default_value
            nom = m.name.split('.')[0]
            if colors and nom in colors:
                # El color del material (del .glb) per l'oclusió cuita als vèrtexs (el color dels vèrtexs, en gris).
                rgb.outputs[0].default_value = tuple(colors[nom])
                ca = next((n for n in N if n.type == 'VERTEX_COLOR'), None)
                if ca:
                    bw = N.new('ShaderNodeRGBToBW')
                    L.new(ca.outputs['Color'], bw.inputs['Color'])
                    ao = N.new('ShaderNodeMix')
                    ao.data_type = 'RGBA'
                    ao.blend_type = 'MULTIPLY'
                    ao.inputs['Factor'].default_value = 1.0
                    L.new(rgb.outputs[0], ao.inputs['A'])
                    L.new(bw.outputs['Val'], ao.inputs['B'])
                    src = ao.outputs['Result']
                else:
                    src = None
            tc = N.new('ShaderNodeTexCoord')
            nz = N.new('ShaderNodeTexNoise')
            nz.inputs['Scale'].default_value = escala
            nz.inputs['Detail'].default_value = 10
            nz.inputs['Roughness'].default_value = 0.65
            L.new(tc.outputs['Object'], nz.inputs['Vector'])
            ramp = N.new('ShaderNodeValToRGB')
            ramp.color_ramp.elements[0].position = 0.35
            ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
            ramp.color_ramp.elements[1].position = 0.8
            ramp.color_ramp.elements[1].color = col('#5a4a3a')
            L.new(nz.outputs['Fac'], ramp.inputs['Fac'])
            mx = N.new('ShaderNodeMix')
            mx.data_type = 'RGBA'
            mx.blend_type = 'MULTIPLY'
            mx.inputs['Factor'].default_value = brutor
            L.new(src if src else rgb.outputs[0], mx.inputs['A'])
            L.new(ramp.outputs['Color'], mx.inputs['B'])
            out = mx.outputs['Result']
            normal = None
            if panell:
                br = N.new('ShaderNodeTexBrick')
                br.inputs['Scale'].default_value = 1 / panell
                br.inputs['Mortar Size'].default_value = 0.015
                br.inputs['Brick Width'].default_value = 1.7
                br.inputs['Row Height'].default_value = 0.6
                L.new(tc.outputs['Object'], br.inputs['Vector'])
                b = N.new('ShaderNodeBump')
                b.invert = True
                b.inputs['Strength'].default_value = 0.6
                b.inputs['Distance'].default_value = 0.02 * panell
                L.new(br.outputs['Fac'], b.inputs['Height'])
                normal = b
                # (les juntes, també una mica més fosques)
                mx2 = N.new('ShaderNodeMix')
                mx2.data_type = 'RGBA'
                mx2.blend_type = 'MULTIPLY'
                inv = N.new('ShaderNodeMath')
                inv.operation = 'SUBTRACT'
                inv.inputs[0].default_value = 1.0
                L.new(br.outputs['Fac'], inv.inputs[1])
                L.new(inv.outputs[0], mx2.inputs['Factor'])
                L.new(out, mx2.inputs['A'])
                mx2.inputs['B'].default_value = (0.35, 0.33, 0.32, 1)
                out = mx2.outputs['Result']
            L.new(out, base_in)
            mr = N.new('ShaderNodeMapRange')
            r0 = p.inputs['Roughness'].default_value
            mr.inputs['To Min'].default_value = max(0.05, r0 - 0.2)
            mr.inputs['To Max'].default_value = min(1.0, r0 + 0.25)
            L.new(nz.outputs['Fac'], mr.inputs['Value'])
            L.new(mr.outputs['Result'], p.inputs['Roughness'])
            nz2 = N.new('ShaderNodeTexNoise')
            nz2.inputs['Scale'].default_value = escala * 30
            L.new(tc.outputs['Object'], nz2.inputs['Vector'])
            b2 = N.new('ShaderNodeBump')
            b2.inputs['Strength'].default_value = 0.12
            L.new(nz2.outputs['Fac'], b2.inputs['Height'])
            if normal:
                L.new(b2.outputs['Normal'], normal.inputs['Normal'])
                L.new(normal.outputs['Normal'], p.inputs['Normal'])
            else:
                L.new(b2.outputs['Normal'], p.inputs['Normal'])
    for o in objs:
        if o.type == 'MESH':
            for poly in o.data.polygons:
                poly.use_smooth = False
    return fets


def planeta(nom, c, r, textura, relleu=None, atmosfera=None, força_atm=1.0, rot=(0, 0, 0)):
    """Un planeta amb la textura del joc (models/planetes/<textura>.jpg, equirectangular) i, si es dona, una vora
    d'atmosfera (un embolcall que brilla de cantell)."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=r, location=c, rotation=rot)
    o = bpy.context.object
    o.name = nom
    bpy.ops.object.shade_smooth()
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    p = N['Principled BSDF']
    p.inputs['Roughness'].default_value = 0.9
    tx = N.new('ShaderNodeTexImage')
    tx.image = bpy.data.images.load(os.path.join(MODELS, 'planetes', f'{textura}.jpg'))
    tc = N.new('ShaderNodeTexCoord')
    L.new(tc.outputs['UV'], tx.inputs['Vector'])
    L.new(tx.outputs['Color'], p.inputs['Base Color'])
    if relleu:
        rl = N.new('ShaderNodeTexImage')
        rl.image = bpy.data.images.load(os.path.join(MODELS, 'planetes', f'{relleu}.jpg'))
        rl.image.colorspace_settings.name = 'Non-Color'
        L.new(tc.outputs['UV'], rl.inputs['Vector'])
        b = N.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = 0.6
        b.inputs['Distance'].default_value = r * 0.004
        L.new(rl.outputs['Color'], b.inputs['Height'])
        L.new(b.outputs['Normal'], p.inputs['Normal'])
    o.data.materials.append(m)
    if atmosfera:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=r * 1.025, location=c)
        a = bpy.context.object
        a.name = f'{nom}_atmosfera'
        bpy.ops.object.shade_smooth()
        am = bpy.data.materials.new(f'{nom}_atm')
        am.use_nodes = True
        N, L = am.node_tree.nodes, am.node_tree.links
        N.remove(N['Principled BSDF'])
        lw = N.new('ShaderNodeLayerWeight')
        lw.inputs['Blend'].default_value = 0.35
        pw = N.new('ShaderNodeMath')
        pw.operation = 'POWER'
        pw.inputs[1].default_value = 4.0
        L.new(lw.outputs['Facing'], pw.inputs[0])
        e = N.new('ShaderNodeEmission')
        e.inputs['Color'].default_value = col(atmosfera)
        mul = N.new('ShaderNodeMath')
        mul.operation = 'MULTIPLY'
        mul.inputs[1].default_value = força_atm
        L.new(pw.outputs[0], mul.inputs[0])
        L.new(mul.outputs[0], e.inputs['Strength'])
        tr = N.new('ShaderNodeBsdfTransparent')
        ad = N.new('ShaderNodeAddShader')
        L.new(e.outputs[0], ad.inputs[0])
        L.new(tr.outputs[0], ad.inputs[1])
        L.new(ad.outputs[0], N['Material Output'].inputs['Surface'])
        a.data.materials.append(am)
    return o


def resplendor(llindar=1.0, mida=7, força=0.6):
    """La resplendor de les llums fortes (el compositor: Glare)."""
    scene.use_nodes = True
    try:
        tree = scene.node_tree
    except AttributeError:
        tree = None
    if tree is None:
        tree = bpy.data.node_groups.new('compositor', 'CompositorNodeTree')
        scene.compositing_node_group = tree
        out = tree.nodes.new('NodeGroupOutput')
        tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    else:
        out = tree.nodes.get('Composite')
    rl = tree.nodes.new('CompositorNodeRLayers')
    gl = tree.nodes.new('CompositorNodeGlare')
    for k, v in (('glare_type', 'BLOOM'), ('threshold', llindar), ('size', mida), ('mix', força - 1)):
        try:
            setattr(gl, k, v)
        except (AttributeError, TypeError):
            pass
    for nom, v in (('Type', 'Bloom'), ('Threshold', llindar), ('Size', mida / 9), ('Strength', força)):
        if nom in gl.inputs:
            try:
                gl.inputs[nom].default_value = v
            except (TypeError, ValueError):
                pass
    tree.links.new(rl.outputs['Image'], gl.inputs['Image'])
    tree.links.new(gl.outputs['Image'], out.inputs[0])
