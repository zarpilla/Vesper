"""
El hangar del moll 7 de Terra-2, on comença la missió 1: la Cantimplora al fons, amb la rampa abaixada, i la teva
Gavina nova al davant, a la seva plataforma. Per la porta gran es veu Terra-2 (pols ocre, cel groguenc, el sol dur a
dalt a la dreta) i la Canonada, la columna blanca fins al cel.

Les naus són els mateixos models del joc (games/vesper/models/*.glb). Vegeu sala_comu.py.

    ~/.local/opt/blender-5.2.5-linux-x64/blender -b -P games/vesper/sales/blender/terra2_hangar.py
    python3 games/vesper/sales/blender/sala.py terra2-hangar
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sala_comu import (Camera, acaba, caixa, cel, cilindre, comença, esfera, llum, mat, model, ondulada, pla,  # noqa: E402
                       ratlles, rotul, sol, taques)

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'models')
scene = comença()
random.seed(7)

# ─── Materials ───────────────────────────────────────────────────────────────
FORMIGO = taques('formigo', '#8a8478', '#6e695e', 0.0025, (0.35, 0.7), 0.85, bump=0.15)
OLI = mat('oli', '#2a2620', 0.25)
GROC = mat('groc', '#e0b020', 0.6)
BLANC_PINTURA = mat('blanc_pintura', '#d8d2c0', 0.7)
PARET = ondulada('paret', '#5e6a70', '#4a5258', 22.0)
PARET2 = ondulada('paret2', '#7a6a50', '#5c4e3c', 22.0)
BIGA = taques('biga', '#3a3f44', '#2c3034', 0.01, (0.4, 0.7), 0.5, 0.5)
PERILL = ratlles('perill', '#e0a818', '#1c1c1a', 30.0)
SORRA = taques('sorra', '#c8995a', '#a87a42', 0.00012, (0.3, 0.75), 0.95, bump=0.3)
SORRA2 = taques('sorra2', '#b58550', '#9a6a3c', 0.0004, (0.3, 0.7), 0.95)
ROCA = taques('roca', '#9a5a36', '#7a4428', 0.0008, (0.3, 0.7), 0.9)
CANONADA = mat('canonada', '#e8e4dc', 0.45, 0.1)
CANONADA_ANELL = mat('canonada_anell', '#8a8478', 0.4, 0.3)
MENTA = taques('menta', '#3fa88e', '#348a74', 0.02, (0.4, 0.7), 0.6)
TARONJA = taques('taronja', '#e07020', '#b85a1c', 0.02, (0.4, 0.7), 0.55)
CREMA = mat('crema', '#ecdfbf', 0.7)
VERMELL = taques('vermell', '#b02a22', '#8a201a', 0.02, (0.4, 0.7), 0.5, 0.2)
ACER = mat('acer', '#8a8e94', 0.35, 0.7)
NEGRE = mat('negre', '#1a1a1c', 0.6)
GOMA = mat('goma', '#222220', 0.9)
BIDO = taques('bido', '#2f5a8a', '#24466c', 0.02, (0.4, 0.7), 0.5, 0.4)
ANUNCI = mat('anunci', '#9c1c16', 0.5, 0, '#c02818', 1.6)
ANUNCI_TEXT = mat('anunci_text', '#ffecc8', 0.5, 0, '#ffe8c0', 5)
OR = mat('or', '#f0c050', 0.3, 0.6, '#f0b040', 1.2)
BOMBETA = mat('bombeta', '#fff0c0', 0.3, 0, '#ffd890', 40)
INTERIOR = mat('interior_cantimplora', '#ffb070', 0.6, 0, '#ff9a50', 3.5)
FUM = mat('pols_fons', '#e8c890', 1.0)

# ─── El terra del hangar ─────────────────────────────────────────────────────
YB = 3200                      # la paret del fons
pla('terra', -3000, 4200, -900, YB, 0, FORMIGO)
for i in range(14):            # taques d'oli
    x, y, r = -600 + random.random() * 2200, 200 + random.random() * 2600, 20 + random.random() * 60
    o = cilindre(f'taca{i}', (x, y, 0.0), (x, y, 0.3 + i * 0.01), r, OLI, 20)
    o.scale = (1.0, 0.5 + random.random() * 0.8, 1.0)
# Les línies pintades: el carril de la porta a la plataforma, i la plataforma de la Gavina.
for x in (-120, 1080):
    pla(f'carril{x}', x - 6, x + 6, -900, YB, 0.6, GROC)
GX, GY = 560, 540              # la Gavina
cilindre('plataforma', (GX, GY, 0), (GX, GY, 0.8), 330, GROC, 64)
cilindre('plataforma_dins', (GX, GY, 0), (GX, GY, 1.0), 312, FORMIGO, 64)
pla('llindar', -320, 1420, YB - 60, YB, 1.0, PERILL)

# ─── La paret del fons, amb la porta gran, i les dels costats ───────────────
PX0, PX1, PZ = -300, 1400, 760  # la porta
caixa('paret_esq', -1600, PX0, YB, YB + 30, 0, 1400, PARET)
caixa('paret_dre', PX1, 2800, YB, YB + 30, 0, 1400, PARET)
caixa('paret_llinda', PX0, PX1, YB, YB + 30, PZ, 1400, PARET)
caixa('porta_marc_e', PX0 - 50, PX0, YB - 40, YB, 0, PZ + 50, PERILL, 3)
caixa('porta_marc_d', PX1, PX1 + 50, YB - 40, YB, 0, PZ + 50, PERILL, 3)
caixa('porta_marc_dalt', PX0 - 50, PX1 + 50, YB - 40, YB, PZ, PZ + 50, BIGA, 3)
# La porta corredissa, oberta: plegada a la dreta, darrere la paret.
for k in range(4):
    caixa(f'porta_full{k}', PX1 + 80 + k * 30, PX1 + 100 + k * 30, YB + 40 + k * 20, YB + 60 + k * 20, 0, PZ - 10, PARET2)
caixa('paret_costat_e', -1630, -1600, -900, YB + 30, 0, 1400, PARET2)
caixa('paret_costat_d', 2800, 2830, -900, YB + 30, 0, 1400, PARET2)
for x in range(-1500, 2800, 400):  # els pilars de la paret del fons
    if PX0 - 60 < x < PX1 + 60:
        continue
    caixa(f'pilar{x}', x - 25, x + 25, YB - 50, YB, 0, 1400, BIGA, 2)

# L'anunci d'Aire Kessel, a la dreta de la porta.
caixa('anunci_marc', 1520, 2140, YB - 30, YB, 290, 650, NEGRE, 3)
caixa('anunci', 1535, 2125, YB - 32, YB - 30, 305, 635, ANUNCI)
cilindre('anunci_bombona', (1575, YB - 40, 340), (1575, YB - 40, 540), 28, OR, 24)
esfera('anunci_bombona_cap', (1575, YB - 40, 545), 24, OR)
rotul('anunci1', 'AIRE', (1650, YB - 34, 500), 96, ANUNCI_TEXT, align='LEFT', extrude=1)
rotul('anunci2', 'KESSEL', (1650, YB - 34, 400), 82, ANUNCI_TEXT, align='LEFT', extrude=1)
rotul('anunci4', '0,30 ₡', (1650, YB - 34, 322), 56, OR, align='LEFT', extrude=1)

# ─── Fora: Terra-2 ───────────────────────────────────────────────────────────
pla('desert', -80000, 80000, YB + 30, 120000, -2, SORRA)
for i in range(16):            # dunes
    x = -9000 + random.random() * 24000
    y = 7000 + random.random() * 30000
    r = 1500 + random.random() * 4000
    esfera(f'duna{i}', (x, y, -r * 0.92), r, SORRA2, escala=(1.6, 1.0, 1.0), segs=32)
for i in range(9):             # els altiplans, lluny
    x = -30000 + i * 7500 + random.random() * 3000
    y = 60000 + random.random() * 25000
    h = 1500 + random.random() * 3500
    caixa(f'altipla{i}', x, x + 3000 + random.random() * 6000, y, y + 4000, -10, h, ROCA, 60)
# La Canonada: la columna blanca, fins al cel.
CX, CY = 2600, 30000
cilindre('canonada', (CX, CY, -10), (CX, CY, 400000), 260, CANONADA, 32)
for k in range(30):
    z = 600 + k * 2200
    cilindre(f'canonada_anell{k}', (CX, CY, z), (CX, CY, z + 140), 300, CANONADA_ANELL, 32)
caixa('canonada_base', CX - 900, CX + 900, CY - 600, CY + 600, -10, 500, ROCA, 40)
# Uns hangars veïns, a fora.
for i, (x, y) in enumerate(((-2600, 6800), (4200, 7600))):
    caixa(f'hangar_vei{i}', x - 900, x + 900, y, y + 1400, 0, 900, PARET2, 10)
    caixa(f'hangar_vei_porta{i}', x - 500, x + 500, y - 2, y, 0, 600, NEGRE)
# Una mànega de vent.
cilindre('pal_manega', (300, 5200, 0), (300, 5200, 520), 6, ACER, 8)
cilindre('manega', (300, 5200, 510), (420, 5170, 470), 22, TARONJA, 12, r2=10)

# ─── La Cantimplora, amb la rampa abaixada ──────────────────────────────────
K = 28                         # 36 unitats del joc → ≈1.100 aquí (unes onze persones)
CAN = Vector((-250, 2000, 282))
cant, peces = model(os.path.join(MODELS, 'cantimplora.glb'), K, CAN, math.pi / 2, 'Cantimplora')
for o in peces:
    if o.name.startswith('flama'):
        o.hide_render = True     # els motors, apagats
    if o.name.split('.')[0] == 'porta' and o.type == 'MESH':
        o.data.materials.clear()
        o.data.materials.append(INTERIOR)


def can(x, y, z):
    """Un punt del model de la Cantimplora (unitats del joc, eixos de Blender) al hangar."""
    return CAN + Vector((-y, x, z)) * K


# La porta de la bodega (babord, cap a la càmera) i la rampa fins a terra.
d_bot = can(-7.0, -5.53, -4.4)
rx0, rx1 = d_bot.x - 52, d_bot.x + 52
bm = bmesh.new()
peu = d_bot.y - 360
vs = [bm.verts.new(v) for v in ((rx0, d_bot.y, d_bot.z), (rx1, d_bot.y, d_bot.z), (rx1, peu, 1), (rx0, peu, 1),
                                (rx0, d_bot.y, d_bot.z - 12), (rx1, d_bot.y, d_bot.z - 12), (rx1, peu, 0), (rx0, peu, 0))]
for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 3, 7, 4), (1, 5, 6, 2), (3, 2, 6, 7), (0, 4, 5, 1)):
    bm.faces.new([vs[i] for i in f])
me = bpy.data.meshes.new('rampa')
bm.to_mesh(me)
bm.free()
me.materials.append(PERILL)
rampa = bpy.data.objects.new('rampa', me)
scene.collection.objects.link(rampa)
for s in (rx0, rx1):           # les baranes
    cilindre(f'barana{s}', (s, d_bot.y - 10, d_bot.z + 70), (s, peu + 20, 70), 3, ACER, 8)
    cilindre(f'barana_peu{s}', (s, peu + 20, 0), (s, peu + 20, 70), 3, ACER, 8)
llum('bodega', (d_bot.x, d_bot.y - 30, d_bot.z + 110), 60000, '#ffa860', 30)

# Les potes d'aterratge, desplegades.
potes = []
for ly in (-16.0, -2.0, 12.0):
    for lx in (-6.0, 6.0):
        a = can(lx * 0.8, ly, -6.0)
        b = Vector((a.x, a.y + (-60 if lx < 0 else 60), 0))
        potes.append(cilindre(f'pota{lx}{ly}', a, b + Vector((0, 0, 30)), 16, ACER, 12))
        cilindre(f'pota_peu{lx}{ly}', b, b + Vector((0, 0, 30)), 50, GOMA, 16, r2=30)

# ─── La Gavina, a la seva plataforma ────────────────────────────────────────
G = 34
gav, _ = model(os.path.join(MODELS, 'gavina.glb'), G, (GX, GY, 75), math.radians(140), 'Gavina')
for dx, dy in ((0, 90), (-90, -60), (90, -60)):  # els cavallets
    cilindre(f'cavallet{dx}{dy}', (GX + dx, GY + dy, 0), (GX + dx, GY + dy, 50), 16, PERILL, 10, r2=10)
# El llum que penja damunt la plataforma.
cilindre('cable_llum', (GX - 40, GY - 40, 2000), (GX - 40, GY - 40, 340), 2, NEGRE, 6)
cilindre('pantalla_llum', (GX - 40, GY - 40, 345), (GX - 40, GY - 40, 310), 12, BIGA, 20, r2=46)
esfera('bombeta_g', (GX - 40, GY - 40, 312), 10, BOMBETA)
llum('llum_g', (GX - 40, GY - 40, 290), 260000, '#ffd8a0', 20)

# ─── El carro d'eines i els bidons ──────────────────────────────────────────
CX0, CY0 = 150, 520
caixa('carro', CX0, CX0 + 90, CY0, CY0 + 55, 22, 110, VERMELL, 3, 0.2)
for k in range(3):
    caixa(f'carro_calaix{k}', CX0 + 6, CX0 + 84, CY0 - 3, CY0 + 2, 34 + k * 24, 52 + k * 24, ACER, 1, 0.2)
for dx in (10, 80):
    cilindre(f'roda{dx}', (CX0 + dx, CY0 + 5, 11), (CX0 + dx, CY0 + 50, 11), 11, GOMA, 12)
caixa('clau', CX0 + 20, CX0 + 70, CY0 + 20, CY0 + 30, 110, 114, ACER, 0, 0.5)
bidons = []
for i, (x, y) in enumerate(((1060, 960), (1130, 1000), (1095, 1060), (1180, 930))):
    bidons.append(cilindre(f'bido{i}', (x, y, 0), (x, y, 88), 30, BIDO, 20))
    cilindre(f'bido_anell{i}', (x, y, 30), (x, y, 36), 31, NEGRE, 20)

# ─── Les caixes de la Vet («per si de cas») ─────────────────────────────────
caixes = []
for i, (x, y, z, w, d, h, m, r) in enumerate((
        (-150, 120, 0, 90, 70, 60, MENTA, 0.1),
        (-60, 150, 0, 80, 70, 55, TARONJA, -0.15),
        (-140, 125, 60, 70, 60, 50, MENTA, 0.25),
        (-230, 200, 0, 70, 60, 46, CREMA, 0.4),
        (-100, 150, 55, 60, 50, 40, MENTA, -0.3))):
    o = caixa(f'caixa{i}', x - w / 2, x + w / 2, y - d / 2, y + d / 2, z, z + h, m, 2, r)
    caixes.append(o)
caixa('placa', -185, -115, 83, 85, 18, 44, CREMA, 0, 0.1)
rotul('etiqueta', 'PER SI DE CAS', (-150, 82, 27), 8, NEGRE, rot=(math.pi / 2, 0, 0.1), extrude=0.2)
rotul('etiqueta2', '(3)', (-140, 94, 84), 11, NEGRE, rot=(math.pi / 2, 0, 0.25), extrude=0.2)

# ─── El sostre (no es veu, però fa ombra) i els llums ───────────────────────
caixa('sostre', -1600, 2800, -900, YB + 30, 1400, 1430, BIGA)
for y in range(0, YB, 500):
    caixa(f'biga{y}', -1600, 2800, y, y + 30, 1300, 1400, BIGA)
for x, y in ((-700, 1200), (200, 2400), (1500, 1800), (-300, 400), (1300, 500)):
    cilindre(f'cable{x}{y}', (x, y, 1400), (x, y, 560), 2, NEGRE, 6)
    cilindre(f'pantalla{x}{y}', (x, y, 565), (x, y, 530), 12, BIGA, 20, r2=50)
    esfera(f'bombeta{x}{y}', (x, y, 532), 10, BOMBETA)
    llum(f'llum{x}{y}', (x, y, 500), 380000, '#ffd8a0', 25)
llum('farciment', (300, 600, 1300), 6.0e6, '#c8d0e0', 2400, 'AREA', mira=(300, 600, 0))
llum('rebot_porta', (550, YB - 200, 300), 4.0e6, '#ffd8a0', 1500, 'AREA', mira=(450, 0, 100))
llum('davant', (250, -500, 600), 1.2e6, '#e0d8c8', 800, 'AREA', mira=(250, 600, 0))

# El sol de Terra-2: dur, a dalt a la dreta; entra per la porta i fa les ombres cap a l'esquerra.
sol((-0.55, -0.5, -0.67), 5.0, '#ffe8c0')
cel('#eccb8a', '#c8924a', força=1.15)

# ─── Càmera i on és cada cosa ───────────────────────────────────────────────
cam = Camera((250, -620, 140), f=620, horitzo=110)
porta_rect = cam.rect([(PX0, YB, 0), (PX1, YB, PZ)])
acaba('terra2-hangar', cam, {
    'gavina': cam.rect(gav, 2),
    'cantimplora': cam.rect([cant] + potes),
    'rampa': cam.rect(rampa, 2),
    'porta': porta_rect,
    'canonada': cam.rect([(CX - 300, CY, 0), (CX + 300, CY, 0), (CX, CY, 400000)], 5),
    'anunci': cam.rect(bpy.data.objects['anunci_marc'], 2),
    'carro': cam.rect(bpy.data.objects['carro'], 3),
    'bidons': cam.rect(bidons, 3),
    'caixes': cam.rect(caixes, 2),
}, gent={'vet': (60, 70, 0), 'iri': (410, 60, 0)}, exposicio=float(os.environ.get('EXPOSICIO', 0.5)))
