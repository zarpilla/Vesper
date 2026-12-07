"""
Els plans d'espai de la intro (vegeu intro_comu.py):

  sistema — Vesper, l'estrella taronja, i Ferrum a contrallum. «Vesper. Quatre anys després.»
  lluna   — la Lluna Gris i Hèlix al fons; l'aire de la lluna puja en un raig cap a la boca de la Draga.
  draga   — la Draga passa per damunt de la càmera: els dipòsits plens, la torre amb el rètol.

    blender -b -P espai.py -- --pla lluna [--prova | --fotograma N]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from intro_comu import *  # noqa: E402,F403
import intro_comu as C  # noqa: E402

PLA = sys.argv[sys.argv.index('--pla') + 1] if '--pla' in sys.argv else 'lluna'
DUR = {'sistema': 144, 'lluna': 168, 'draga': 132}[PLA]

comença(48)
cel_espai(1.0, '#1c3a52', 1.0)
resplendor(1.0, 9, 0.9)
# L'estrella: un sol per a la llum, i una bola que brilla (es veu al pla del sistema).
ESTEL = Vector((-0.75, 0.55, 0.18)).normalized()
sol = llum('vesper', (0, 0, 0), 4.5, '#ffc890', 0.02, 'SUN')
sol.rotation_euler = (-ESTEL).to_track_quat('-Z', 'Y').to_euler()
cam = camera(35)


def bola_estel(c, r):
    m = llum_mat('estel', '#ffb070', 60)
    esfera('estel', c, r, m, segs=48)
    return None


if PLA == 'sistema':
    bola_estel(ESTEL * 60000, 1400)
    mirada = Vector((-11000, 20000, 2500)).normalized()
    dreta = mirada.cross(Vector((0, 0, 1))).normalized()
    amunt = dreta.cross(mirada)
    fc = mirada * 16000 + dreta * 7600 - amunt * 4300
    planeta('ferrum', fc, 5600, 'ferrum', 'ferrum-relleu', '#ff9a6a', 2.0, rot=(0.3, 0.1, 2.2))
    planeta('lluna_tebia', mirada * 30000 + dreta * 2500 + amunt * 2600, 700, 'lluna-tebia', 'lluna-tebia-relleu', '#9a8aff', 1.0)
    # La càmera llisca molt a poc a poc cap al cantell il·luminat de Ferrum.
    mira(cam, (0, 0, 0), (-12000, 20000, 2800), 1)
    mira(cam, (900, 1200, 150), (-11000, 20000, 2500), DUR)
    cam.data.lens = 32
elif PLA in ('lluna', 'draga'):
    # La Draga a l'origen, amb la boca (+Y) cap a la Lluna Gris.
    dr, peces = model('draga', 1.0, (0, 0, 0), nom='Draga')
    realista(peces, escala=0.02, brutor=0.5, panell=7, colors=colors_glb('draga'))
    gris = planeta('lluna_gris', (900, 9800, -2600), 4200, 'lluna-gris', 'lluna-gris-relleu', '#c8c0d8', 0.3, rot=(0.4, 0, 1.0))
    planeta('helix', (-26000, 60000, 9000), 16000, 'helix', None, '#ffd8a0', 1.2, rot=(0.25, 0.1, 0.4))
    # El raig: l'aire que puja de la lluna cap a la boca, un tub de volum que s'estreny, amb soroll que corre.
    boca = Vector((0, 262, 0))
    peu = Vector(gris.location) + (boca - Vector(gris.location)).normalized() * 4150
    d = boca - peu
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=520, radius2=60, depth=d.length, end_fill_type='NOTHING')
    raig = bpy.context.object
    raig.name = 'raig'
    raig.location = (peu + boca) / 2
    raig.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.fill_holes(sides=0)
    bpy.ops.object.mode_set(mode='OBJECT')
    vm = bpy.data.materials.new('aire')
    vm.use_nodes = True
    N, L = vm.node_tree.nodes, vm.node_tree.links
    N.remove(N['Principled BSDF'])
    v = N.new('ShaderNodeVolumePrincipled')
    v.inputs['Color'].default_value = col('#cfe6ff')
    v.inputs['Emission Color'].default_value = col('#9fd0ff')
    tc = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping')
    L.new(tc.outputs['Object'], mp.inputs['Vector'])
    nz = N.new('ShaderNodeTexNoise')
    nz.noise_dimensions = '4D'
    nz.inputs['Scale'].default_value = 0.004
    nz.inputs['Detail'].default_value = 6
    L.new(mp.outputs['Vector'], nz.inputs['Vector'])
    # (el soroll puja: la coordenada W i la z del mapping avancen amb el temps)
    mp.inputs['Location'].default_value = (0, 0, 0)
    mp.inputs['Location'].keyframe_insert('default_value', frame=1)
    mp.inputs['Location'].default_value = (0, 0, -900)
    mp.inputs['Location'].keyframe_insert('default_value', frame=DUR)
    rp = N.new('ShaderNodeValToRGB')
    rp.color_ramp.elements[0].position = 0.42
    rp.color_ramp.elements[0].color = (0, 0, 0, 1)
    rp.color_ramp.elements[1].position = 0.75
    rp.color_ramp.elements[1].color = (1, 1, 1, 1)
    L.new(nz.outputs['Fac'], rp.inputs['Fac'])
    dm = N.new('ShaderNodeMath')
    dm.operation = 'MULTIPLY'
    dm.inputs[1].default_value = 0.00006
    L.new(rp.outputs['Color'], dm.inputs[0])
    L.new(dm.outputs[0], v.inputs['Density'])
    em = N.new('ShaderNodeMath')
    em.operation = 'MULTIPLY'
    em.inputs[1].default_value = 0.0006
    L.new(rp.outputs['Color'], em.inputs[0])
    L.new(em.outputs[0], v.inputs['Emission Strength'])
    L.new(v.outputs['Volume'], N['Material Output'].inputs['Volume'])
    raig.data.materials.append(vm)
    for fc in C._fcurves(vm.node_tree.animation_data.action):
        for k in fc.keyframe_points:
            k.interpolation = 'LINEAR'
    # Llums vermelles de la Draga que fan llum de debò (els ulls del model només brillen).
    llum('draga_boca', (0, 240, 0), 2.0e6, '#ff6a4a', 30)
    llum('draga_torre', (0, -210, 140), 4.0e5, '#ff3a2a', 4)
    if PLA == 'lluna':
        # Des d'un costat i una mica per darrere: la Draga petita davant de la lluna, el raig que hi entra.
        # De costat (de la banda del sol), perpendicular a l'eix Draga-lluna: la lluna a l'esquerra, la Draga a la dreta.
        eix = Vector(gris.location).normalized()
        costat = -eix.cross(Vector((0, 0, 1))).normalized()
        M = eix * 3200
        mira(cam, M + costat * 8200 + Vector((0, 0, 1400)), eix * 3300, 1)
        mira(cam, M + costat * 7500 + Vector((0, 0, 1250)) + eix * 300, eix * 3500, DUR)
        cam.data.lens = 30
    else:
        # Per sota, a prop: la Draga passa per damunt, de la cua a la boca.
        mira(cam, (-150, -500, -105), (0, -210, 20), 1)
        mira(cam, (-190, 90, -125), (0, 300, -10), DUR)
        cam.data.lens = 24
        enfoca(cam, 160, 5.6)

suau([cam])
renderitza(PLA, 1, DUR)
