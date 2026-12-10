"""
Els plans d'espai del final de la temporada 1 (vegeu intro_comu.py i munta.py --final). La Draga ja no xucla, les
xucladores tornen a la mare, i a les llunes hi tornen els núvols.

  apagada — la Draga a les fosques, a tocar de la Lluna Tèbia: sense el raig, sense llums. «La Draga s'ha apagat.»
  mare    — la xucladora mare, quieta, i les cries que s'hi tornen, a poc a poc. Darrere, la Tèbia amb núvols.
  pluja   — la Lluna Gris de prop: els núvols tornen a cobrir-la.

    blender -b -P final.py -- --pla apagada [--prova | --fotograma N]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from intro_comu import *  # noqa: E402,F403
import intro_comu as C  # noqa: E402

PLA = sys.argv[sys.argv.index('--pla') + 1] if '--pla' in sys.argv else 'apagada'
DUR = {'apagada': 132, 'mare': 144, 'pluja': 144}[PLA]

comença(48)
cel_espai(1.0, '#1c3a52', 1.0)
resplendor(1.0, 9, 0.9)
ESTEL = Vector((-0.75, 0.55, 0.18)).normalized()
sol = llum('vesper', (0, 0, 0), 4.5, '#ffc890', 0.02, 'SUN')
sol.rotation_euler = (-ESTEL).to_track_quat('-Z', 'Y').to_euler()
cam = camera(35)


def núvols(nom, c, r, llavor, cobert=0.5, gira=0.0):
    """Una capa de núvols damunt d'un planeta: una esfera una mica més gran, blanca on el soroll passa del llindar i
    transparent a la resta. `cobert` (0-1): quant en tapa. Giren a poc a poc (`gira`, radiants en tot el pla)."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=r * 1.012, location=c)
    o = bpy.context.object
    o.name = nom
    bpy.ops.object.shade_smooth()
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    p = N['Principled BSDF']
    p.inputs['Base Color'].default_value = col('#f4f6fa')
    p.inputs['Roughness'].default_value = 1.0
    tc = N.new('ShaderNodeTexCoord')
    nz = N.new('ShaderNodeTexNoise')
    nz.noise_dimensions = '4D'
    nz.inputs['Scale'].default_value = 2.2
    nz.inputs['Detail'].default_value = 9
    nz.inputs['Roughness'].default_value = 0.62
    nz.inputs['W'].default_value = llavor
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    rp = N.new('ShaderNodeValToRGB')
    rp.color_ramp.elements[0].position = 0.62 - cobert * 0.2
    rp.color_ramp.elements[0].color = (0, 0, 0, 1)
    rp.color_ramp.elements[1].position = 0.72 - cobert * 0.15
    rp.color_ramp.elements[1].color = (1, 1, 1, 1)
    L.new(nz.outputs['Fac'], rp.inputs['Fac'])
    L.new(rp.outputs['Color'], p.inputs['Alpha'])
    o.data.materials.append(m)
    # (el soroll va amb les coordenades de l'objecte: cal que siguin d'1 de radi, i per això l'escala va al soroll)
    nz.inputs['Scale'].default_value = 3.4 / r
    if gira:
        o.rotation_euler = (0, 0, 0)
        o.keyframe_insert('rotation_euler', frame=1)
        o.rotation_euler = (0, 0, gira)
        o.keyframe_insert('rotation_euler', frame=DUR)
        lineal(o)
    # La forma dels núvols canvia una mica mentre passen.
    nz.inputs['W'].keyframe_insert('default_value', frame=1)
    nz.inputs['W'].default_value = llavor + 0.05
    nz.inputs['W'].keyframe_insert('default_value', frame=DUR)
    return o


def apaga(peces):
    """Sense llum: totes les emissions del model, gairebé a zero (la Draga apagada), i sense les flames dels motors."""
    for o in peces:
        if o.type != 'MESH':
            continue
        if o.name.startswith('flama'):
            o.hide_render = True
            continue
        for m in o.data.materials:
            if not m or not m.use_nodes:
                continue
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED' and n.inputs['Emission Strength'].default_value > 0:
                    n.inputs['Emission Strength'].default_value *= 0.01
                elif n.type == 'EMISSION':
                    n.inputs['Strength'].default_value *= 0.01


if PLA == 'apagada':
    # Com el pla «lluna» de la intro, però a la Tèbia i sense raig: la Draga, morta, davant de la lluna; la càmera
    # s'hi acosta pel costat del sol, molt a poc a poc. Només una llumeta vermella de posició, que fa pampallugues.
    # (el sol ve de ESTEL: la lluna és a l'altra banda, perquè se'n vegi la cara il·luminada)
    tdir = Vector((0.9, -0.1, -0.2)).normalized()
    dr, peces = model('draga', 1.0, (0, 0, 0), nom='Draga')
    dr.rotation_euler = tdir.to_track_quat('Y', 'Z').to_euler()
    realista(peces, escala=0.02, brutor=0.55, panell=7, colors=colors_glb('draga'))
    apaga(peces)
    tebia = planeta('lluna_tebia', tdir * 10500, 4200, 'lluna-tebia', 'lluna-tebia-relleu', '#9fd8ff', 0.8, rot=(0.4, 0, 2.2))
    núvols('tebia_nuvols', tebia.location, 4200, 3.7, 0.25, 0.02)
    posicio = llum('draga_posicio', dr.matrix_world @ Vector((0, -210, 140)), 0, '#ff3a2a', 2)
    for f in range(1, DUR + 1, 24):
        for df, e in ((0, 0), (2, 3.0e5), (6, 0)):
            posicio.data.energy = e
            posicio.data.keyframe_insert('energy', frame=f + df)
    costat = -tdir.cross(Vector((0, 0, 1))).normalized()     # (la banda del sol)
    mira(cam, -tdir * 1300 + costat * 2100 + Vector((0, 0, 480)), tdir * 900, 1)
    mira(cam, -tdir * 1150 + costat * 1900 + Vector((0, 0, 430)), tdir * 1000, DUR)
    cam.data.lens = 32
elif PLA == 'mare':
    # La mare, quieta, de tres quarts; quatre cries hi arriben des de la dreta i s'hi aturen a sota. Al fons, la
    # Tèbia amb núvols.
    def mida(nom, llargada, lloc, rot):
        pare, peces = model(nom, 1.0, (0, 0, 0), nom=nom)
        bpy.context.view_layer.update()
        pts = [o.matrix_world @ Vector(c) for o in peces if o.type == 'MESH' for c in o.bound_box]
        mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        pare.scale = (llargada / max(mx - mn),) * 3
        pare.rotation_euler = rot
        pare.location = lloc
        bpy.context.view_layer.update()
        return pare, peces

    tdir = Vector((0.9, -0.1, -0.2)).normalized()
    mare, mpeces = mida('xucladora_mare', 260, (0, 0, 0), (0, 0, 0))
    # (la boca, cap a la lluna: la marca `boca` diu cap on mira l'embut)
    boca = next((o for o in mpeces if o.name.startswith('boca')), None)
    eix = (boca.matrix_world.translation - mare.location).normalized() if boca else Vector((0, 1, 0))
    mare.rotation_mode = 'QUATERNION'
    mare.rotation_quaternion = eix.rotation_difference(tdir)
    bpy.context.view_layer.update()
    realista(mpeces, escala=0.05, brutor=0.5, panell=4, colors=colors_glb('xucladora_mare'))
    # Quieta: sense raig ni motors (les finestres sí: hi viu gent).
    apaga([o for o in mpeces if o.name.startswith('flama') or 'aire' in (o.active_material.name if o.active_material else '') or 'gola' in (o.active_material.name if o.active_material else '')])
    tebia = planeta('lluna_tebia', tdir * 6500, 2600, 'lluna-tebia', 'lluna-tebia-relleu', '#9fd8ff', 0.8, rot=(0.4, 0, 2.2))
    núvols('tebia_nuvols', tebia.location, 2600, 3.7, 0.45, 0.03)
    costat = -tdir.cross(Vector((0, 0, 1))).normalized()
    sota = -tdir.cross(costat).normalized()
    # Les cries tornen de la lluna i s'aturen sota la panxa de la mare, una darrere l'altra.
    for k, (dx, dz, f0) in enumerate(((-40, 0, 1), (0, 10, 16), (40, -5, 32), (80, 8, 48))):
        cria, cpeces = mida('xucladora', 30, (0, 0, 0), (0, 0, 0))
        realista(cpeces, escala=0.1, brutor=0.5, colors=colors_glb('xucladora'))
        fi = tdir * dx + sota * (-70 + dz) + costat * 20
        ini = fi + tdir * 1400 + costat * (200 + 60 * k) - sota * 100
        cria.rotation_mode = 'QUATERNION'
        cria.rotation_quaternion = Vector((0, 1, 0)).rotation_difference((fi - ini).normalized())
        cria.location = ini
        cria.keyframe_insert('location', frame=f0)
        cria.location = fi + (ini - fi).normalized() * 60
        cria.keyframe_insert('location', frame=f0 + 110)
        cria.location = fi
        cria.keyframe_insert('location', frame=DUR + 40)
        suau([cria])
    mira(cam, -tdir * 420 + costat * 520 + Vector((0, 0, 110)), tdir * 260, 1)
    mira(cam, -tdir * 380 + costat * 470 + Vector((0, 0, 95)), tdir * 300, DUR)
    cam.data.lens = 32
elif PLA == 'pluja':
    # La Lluna Gris de prop, al cantell del sol: els núvols nous hi passen per damunt. La càmera s'hi acosta.
    gris = planeta('lluna_gris', (0, 0, 0), 3800, 'lluna-gris', 'lluna-gris-relleu', '#9fd8ff', 0.9, rot=(0.4, 0, 1.0))
    núvols('gris_nuvols', (0, 0, 0), 3800, 11.3, 0.6, 0.06)
    planeta('helix', (-30000, 52000, 12000), 16000, 'helix', None, '#ffd8a0', 1.2, rot=(0.25, 0.1, 0.4))
    dalt = ESTEL.cross(Vector((0, 0, 1))).normalized()
    p0 = ESTEL * 5200 + dalt * 7400 + Vector((0, 0, 900))
    mira(cam, p0, dalt * 3400 + ESTEL * 900, 1)
    mira(cam, p0 * 0.93, dalt * 3300 + ESTEL * 1000, DUR)
    cam.data.lens = 30

suau([cam])
renderitza(PLA, 1, DUR)
