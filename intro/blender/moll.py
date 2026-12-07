"""
El Moll 7 de Terra-2, per dins (vegeu intro_comu.py): una nau industrial de 120 m amb la porta gran oberta al desert,
on la Junta arregla naus amb el que pot. La llum de Terra-2 entra per la porta i es veu a la pols de l'aire.

Plans:
  moll  — la càmera baixa de la passarel·la del fons: el hangar, la Cantimplora, la Gavina, l'Iri i la Vet, petites.
  pilot — a peu de terra, de cara a la porta: la pilot nova entra a contrallum; l'Iri i la Vet es giren.
  surt  — la Gavina s'enlaira i surt per la porta, cap al cel de Terra-2.
  sala  — una imatge quieta: el fons de la sala del joc (game/sales/terra2-hangar/), amb on és cada cosa.
  sala-llums — la mateixa càmera, només el tros dels llums de la plataforma de la Gavina, que fan una roda (12
          fotogrames en bucle: l'animació de la sala, `anims.llums`).

    blender -b -P moll.py -- --pla moll [--prova | --fotograma N]
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from intro_comu import *  # noqa: E402,F403
import intro_comu as C  # noqa: E402
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402

PLA = sys.argv[sys.argv.index('--pla') + 1] if '--pla' in sys.argv else 'moll'
DUR = {'moll': 192, 'pilot': 216, 'surt': 156, 'sala': 1, 'sala-llums': 12}[PLA]

comença(40)
random.seed(11)

# ─── Materials ───────────────────────────────────────────────────────────────
TERRA = panells('terra', '#5a5650', '#4e4a44', 2.4, '#2a2826', (0.55, 0.9), 0.0, 0.7)
PARET = panells('paret', '#4c5256', '#42484c', 1.6, '#16181a', (0.4, 0.75), 0.5, 0.55)
PARET_FOSCA = panells('paret_fosca', '#2c3034', '#262a2e', 1.2, '#101214', (0.4, 0.7), 0.5, 0.5)
BIGA = brut('biga', '#34383c', '#26292c', 0.5, (0.35, 0.7), 0.7, 0.1)
ACER = brut('acer', '#7a7e82', '#5a5e62', 1.0, (0.25, 0.5), 0.9, 0.05)
GROC = brut('groc', '#c89a20', '#8a6a1a', 0.8, (0.5, 0.8), 0.0, 0.1)
PERILL = ratlles('perill', '#d0a020', '#16161a', 0.6)
FORMIGO = brut('formigo', '#8a8274', '#6a6458', 0.3, (0.7, 0.95), 0.0, 0.3)
NEGRE = mat('negre', '#121214', 0.6)
GOMA = mat('goma', '#1a1a1a', 0.9)
TIRA = llum_mat('tira', '#d8e8ff', 6)
TIRA_CALIDA = llum_mat('tira_calida', '#ffd8a0', 10)
VERMELL_LLUM = llum_mat('llum_vermella', '#ff3a2a', 20)
MENTA_LLUM = llum_mat('llum_menta', '#7ef0d0', 6)
PANTALLA = llum_mat('pantalla', '#7ef0d0', 1.5)
ANUNCI = mat('anunci', '#9c1c16', 0.5, 0, '#c02818', 3)
ANUNCI_TEXT = llum_mat('anunci_text', '#ffecc8', 12)
CAIXA_MENTA = brut('caixa_menta', '#3f8a76', '#2e6a5a', 2, (0.5, 0.8), 0, 0.2)
CAIXA_TARONJA = brut('caixa_taronja', '#c06020', '#8a4418', 2, (0.5, 0.8), 0, 0.2)
CAIXA_GRIS = brut('caixa_gris', '#6a6e70', '#4a4e50', 2, (0.5, 0.8), 0.3, 0.2)
BIDO = brut('bido', '#2f5a8a', '#24466c', 2, (0.4, 0.7), 0.3, 0.2)
SORRA = brut('sorra', '#c8995a', '#a87a42', 0.002, (0.8, 0.95), 0.0, 0.3)
ROCA = brut('roca', '#9a5a36', '#7a4428', 0.002, (0.8, 0.95), 0.0, 0.2)
CANONADA = brut('canonada', '#e8e4dc', '#c8c2b8', 0.01, (0.4, 0.6), 0.1, 0.05)
STENCIL = mat('stencil', '#d8d0c0', 0.8)

# ─── La nau del hangar ───────────────────────────────────────────────────────
X0, X1 = -36, 36                # parets dels costats
Y0, YB = -24, 104               # paret del darrere i paret de la porta
HZ = 32                         # sostre
PX, PZ = 26, 22                 # la porta: mig ample i alçada
caixa('terra', (0, (Y0 + YB) / 2, -0.25), (X1 - X0, YB - Y0 + 40, 0.5), TERRA)
caixa('sostre', (0, (Y0 + YB) / 2, HZ + 0.5), (X1 - X0 + 2, YB - Y0 + 2, 1), PARET_FOSCA)
caixa('paret_fons', (0, Y0 - 0.5, HZ / 2), (X1 - X0, 1, HZ), PARET)
for s, x in ((-1, X0), (1, X1)):
    caixa(f'paret{s}', (x + s * 0.5, (Y0 + YB) / 2, HZ / 2), (1, YB - Y0, HZ), PARET)
# La paret de la porta, en tres peces.
caixa('porta_e', ((X0 - PX) / 2, YB + 0.5, HZ / 2), (-X0 - PX, 1.0, HZ), PARET)
caixa('porta_d', ((X1 + PX) / 2, YB + 0.5, HZ / 2), (X1 - PX, 1.0, HZ), PARET)
caixa('porta_llinda', (0, YB + 0.5, (HZ + PZ) / 2), (2 * PX, 1.0, HZ - PZ), PARET)
for s in (-1, 1):
    caixa(f'porta_marc{s}', (s * (PX + 0.4), YB - 0.2, PZ / 2), (0.8, 1.4, PZ), PERILL, 0.04)
caixa('porta_marc_dalt', (0, YB - 0.2, PZ + 0.4), (2 * PX + 1.6, 1.4, 0.8), BIGA, 0.04)
# Les fulles de la porta, plegades a la dreta, per fora.
for k in range(5):
    caixa(f'fulla{k}', (PX + 3 + k * 1.2, YB + 1.5 + k * 0.8, PZ / 2), (0.4, 1.0, PZ - 0.5), PARET_FOSCA)

# Els pilars i les encavallades del sostre (cada 10 m), amb les tires de llum a sota.
for y in range(int(Y0) + 4, int(YB), 10):
    for s, x in ((-1, X0), (1, X1)):
        caixa(f'pilar{y}{s}', (x - s * 0.6, y, HZ / 2), (1.2, 1.2, HZ), BIGA, 0.05)
    caixa(f'encavallada{y}', (0, y, HZ - 1.2), (X1 - X0, 0.8, 1.6), BIGA, 0.03)
    for k in range(-6, 7):   # les diagonals de l'encavallada
        caixa(f'diag{y}{k}', (k * 5, y, HZ - 2.6), (0.25, 0.25, 3.4), BIGA, rot=(0, 0.6 * (1 if k % 2 else -1), 0))
    caixa(f'cordo{y}', (0, y, HZ - 4.2), (X1 - X0, 0.5, 0.5), BIGA)
    caixa(f'tira{y}', (0, y + 0.0, HZ - 4.55), (X1 - X0 - 8, 0.25, 0.08), TIRA)
# El pont grua: dos carrils i la biga que s'hi mou.
for s in (-1, 1):
    caixa(f'carril_grua{s}', (s * 30, (Y0 + YB) / 2, HZ - 6), (0.8, YB - Y0, 1.0), BIGA)
caixa('grua', (0, 34, HZ - 6.8), (62, 1.6, 1.8), GROC, 0.05)
caixa('grua_carro', (-8, 34, HZ - 8), (3, 2.4, 1.4), BIGA, 0.05)
cilindre('grua_cable', (-8, 34, HZ - 8.5), (-8, 34, 9), 0.05, NEGRE, 6)
caixa('grua_ganxo', (-8, 34, 8.6), (0.8, 0.4, 1.0), GROC, 0.05)

# Les passarel·les dels costats (a 9 m), amb baranes i tires de llum per sota.
for s, x in ((-1, X0), (1, X1)):
    xc = x - s * 2.2
    caixa(f'passarella{s}', (xc, (Y0 + YB) / 2, 9), (4.4, YB - Y0, 0.25), ACER)
    caixa(f'passarella_tira{s}', (xc, (Y0 + YB) / 2, 8.85), (0.2, YB - Y0 - 4, 0.06), TIRA_CALIDA)
    caixa(f'barana{s}', (x - s * 4.3, (Y0 + YB) / 2, 10.1), (0.08, YB - Y0, 0.08), ACER)
    caixa(f'barana_m{s}', (x - s * 4.3, (Y0 + YB) / 2, 9.6), (0.05, YB - Y0, 0.05), ACER)
    for y in range(int(Y0) + 1, int(YB), 3):
        caixa(f'montant{s}{y}', (x - s * 4.3, y, 9.6), (0.06, 0.06, 1.0), ACER)
    # Canonades i safates de cables a la paret.
    for k, z in enumerate((4.2, 4.9, 13.5, 14.3, 21)):
        cilindre(f'canonada{s}{k}', (x - s * (0.7 + 0.25 * k), Y0, z), (x - s * (0.7 + 0.25 * k), YB, z), 0.22 - 0.02 * k, ACER if k % 2 else NEGRE, 12)
    # Finestres de les oficines, a dalt.
    for y in range(int(Y0) + 8, int(YB) - 8, 14):
        caixa(f'oficina{s}{y}', (x - s * 0.05, y, 17), (0.1, 8, 2.6), llum_mat(f'oficina_llum{s}{y}', '#ffd8a8', 2.5 if random.random() < 0.6 else 0.2))
        caixa(f'oficina_marc{s}{y}', (x - s * 0.15, y, 17), (0.12, 8.4, 3.0), NEGRE)
# Llums de treball (calides, penjades) i el rètol de la paret del fons.
for x, y in ((-18, 6), (14, 2), (-14, 46), (16, 54), (0, 78)):
    cilindre(f'cable{x}{y}', (x, y, HZ - 4), (x, y, 13), 0.03, NEGRE, 6)
    cilindre(f'pantalla{x}{y}', (x, y, 13.2), (x, y, 12.6), 0.25, BIGA, 20, r2=1.0)
    esfera(f'bombeta{x}{y}', (x, y, 12.65), 0.22, llum_mat(f'bombeta{x}{y}', '#fff0c0', 30))
    llum(f'llum{x}{y}', (x, y, 12.3), 9000, '#ffd8a0', 0.6, 'SPOT', mira=(x, y, 0), spot=80)
rotul('rotul_moll', 'MOLL 7', (0, Y0 + 0.1, 20), 6.5, STENCIL, rot=(math.pi / 2, 0, math.pi), extrude=0.02)
rotul('rotul_terra2', 'TERRA-2 · JUNTA DE TRANSPORTS', (0, Y0 + 0.1, 15.5), 1.4, STENCIL, rot=(math.pi / 2, 0, math.pi), extrude=0.01)
# Les línies del terra: el carril de la porta, i la plataforma de la Gavina.
for x in (-7, 7):
    caixa(f'linia{x}', (x, 50, 0.01), (0.3, 110, 0.02), GROC)
GX, GY = 9, 46
cilindre('plataforma', (GX, GY, 0), (GX, GY, 0.06), 9.5, GROC, 64)
cilindre('plataforma_dins', (GX, GY, 0.0), (GX, GY, 0.08), 9.0, TERRA, 64)
for k in range(24):         # els llums del cercle
    a = 2 * math.pi * k / 24
    caixa(f'llum_pad{k}', (GX + math.cos(a) * 9.25, GY + math.sin(a) * 9.25, 0.09), (0.3, 0.3, 0.04), MENTA_LLUM)
if PLA == 'sala-llums':
    # Una roda de llum que dona la volta al cercle (en bucle): cada llum, el seu material, amb la força animada.
    for k in range(24):
        m = llum_mat(f'llum_pad_m{k}', '#7ef0d0', 6)
        o = bpy.data.objects[f'llum_pad{k}']
        o.data.materials.clear()
        o.data.materials.append(m)
        força = m.node_tree.nodes['Emission'].inputs['Strength']
        for f in range(1, DUR + 2):
            fase = (k / 24 - (f - 1) / DUR) % 1
            força.default_value = 4 + 30 * max(0.0, math.cos(2 * math.pi * fase)) ** 8
            força.keyframe_insert('default_value', frame=f)

# L'anunci d'Aire Kessel, a la paret de la porta (per dins), a l'esquerra.
AX = -31
caixa('anunci_marc', (AX + 0.0, YB - 0.3, 13), (0.0 + 9.4, 0.4, 6.4), NEGRE, 0.05)
caixa('anunci', (AX, YB - 0.55, 13), (9, 0.1, 6), ANUNCI)
rotul('anunci1', 'AIRE', (AX + 0.4, YB - 0.62, 14.4), 2.2, ANUNCI_TEXT, rot=(math.pi / 2, 0, math.pi), align='LEFT')
rotul('anunci2', 'KESSEL', (AX + 0.4, YB - 0.62, 12.4), 1.9, ANUNCI_TEXT, rot=(math.pi / 2, 0, math.pi), align='LEFT')
rotul('anunci3', '0,30 ₡ el respir', (AX + 0.4, YB - 0.62, 10.9), 0.7, ANUNCI_TEXT, rot=(math.pi / 2, 0, math.pi), align='LEFT')
cilindre('anunci_bombona', (AX - 2.6, YB - 0.8, 11), (AX - 2.6, YB - 0.8, 14.6), 0.7, mat('or', '#f0c050', 0.3, 0.6, '#f0b040', 3), 24)

# ─── Fora: Terra-2 ───────────────────────────────────────────────────────────
caixa('desert', (0, YB + 3000, -1), (8000, 6000, 1.6), SORRA)
for i in range(20):
    x, y, r = random.uniform(-2500, 2500), random.uniform(300, 3000), random.uniform(60, 300)
    esfera(f'duna{i}', (x, YB + y, -r * 0.9), r, SORRA, escala=(2.2, 1.0, 1.0), segs=24)
for i in range(9):
    x, y = -3000 + i * 800 + random.uniform(0, 300), YB + 3500 + random.uniform(0, 1500)
    caixa(f'altipla{i}', (x, y, 120), (random.uniform(300, 700), 400, random.uniform(150, 420)), ROCA, 4)
# La Canonada: la columna blanca fins al cel (la d'Aigua Verne).
CX, CY = 140, YB + 1500
cilindre('canonada_gran', (CX, CY, -5), (CX, CY, 30000), 14, CANONADA, 48)
for k in range(40):
    cilindre(f'canonada_anell{k}', (CX, CY, 20 + k * 90), (CX, CY, 26 + k * 90), 16, ACER, 48)
# Hangars veïns.
for i, (x, y) in enumerate(((-160, YB + 260), (220, YB + 420))):
    caixa(f'vei{i}', (x, y, 18), (70, 50, 36), PARET, 0.2)
    caixa(f'vei_porta{i}', (x, y - 25.2, 12), (40, 0.4, 24), NEGRE)

# El cel de Terra-2 i el sol: baix, a la dreta de la porta, entra pel hangar en diagonal.
w = cel_color('#e8b878', 1.4)
N, L = w.node_tree.nodes, w.node_tree.links
sky = N.new('ShaderNodeTexSky')
try:
    sky.sky_type = 'NISHITA'
    sky.sun_elevation = math.radians(14)
    sky.sun_rotation = math.radians(150)
    sky.air_density = 3.0
    sky.dust_density = 8.0
    L.new(sky.outputs['Color'], N['Background'].inputs['Color'])
    N['Background'].inputs['Strength'].default_value = 0.35
except (AttributeError, TypeError):
    pass
SOL_DIR = Vector((0.45, -0.85, -0.28)).normalized()
sol = llum('sol', (0, 0, 0), 6.0, '#ffd8a8', 0.015, 'SUN')
sol.rotation_euler = SOL_DIR.to_track_quat('-Z', 'Y').to_euler()
# Una mica de llum de rebot i de farciment, freda, per dins.
llum('rebot', (0, YB - 10, 3), 60000, '#ffc890', 30, 'AREA', mira=(0, 20, 2))
llum('farciment', (0, 20, HZ - 6), 25000, '#a8b8d0', 50, 'AREA', mira=(0, 20, 0))

# La pols de l'aire (dins el hangar i una mica fora): és el que fa veure els raigs de llum.
pols = caixa('pols', (0, (Y0 + YB) / 2 + 20, HZ / 2 - 0.5), (X1 - X0 - 1, YB - Y0 + 40, HZ - 1.2), boira('pols', 0.0045, '#e8d0b0', 0.6))

# ─── Les naus ────────────────────────────────────────────────────────────────

def model_mida(nom, llargada, lloc, rot):
    pare, peces = model(nom, 1.0, (0, 0, 0), nom=nom)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in peces if o.type == 'MESH' for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    k = llargada / max(mx - mn)
    pare.scale = (k, k, k)
    pare.rotation_euler = rot
    pare.location = lloc
    bpy.context.view_layer.update()
    realista(peces, escala=0.3, brutor=0.45, panell=1.2, colors=colors_glb(nom))
    return pare, peces, k, (mn * k, mx * k)


cant, cpeces, ck, (cmn, cmx) = model_mida('cantimplora', 40, (-14, 58, 0), (0, 0, math.radians(-8)))
cant.location.z = -cmn.z + 2.6          # sobre les potes
for o in cpeces:
    if o.name.startswith('flama'):
        o.hide_render = True
for k, (dx, dy) in enumerate(((-5, -12), (5, -12), (-5, 12), (5, 12), (-5, 0), (5, 0))):
    p = Vector((-14 + dx, 58 + dy, 0))
    cilindre(f'pota{k}', p + Vector((0, 0, 0.3)), p + Vector((0, 0, 3.4)), 0.35, ACER, 12)
    cilindre(f'pota_peu{k}', p, p + Vector((0, 0, 0.35)), 0.9, GOMA, 16, r2=0.6)
gav, gpeces, gk, (gmn, gmx) = model_mida('gavina', 13, (GX, GY, 0), (0, 0, math.radians(200)))
gav.location.z = -gmn.z + 1.3
GAV_Z = gav.location.z
for k, (dx, dy) in enumerate(((0, 3.2), (-2.6, -2.2), (2.6, -2.2))):
    cilindre(f'cavallet{k}', (GX + dx, GY + dy, 0), (GX + dx, GY + dy, 1.4), 0.3, PERILL, 10, r2=0.18)
flames = [o for o in gpeces if o.name.startswith('flama')]
for o in flames:
    o.hide_render = True

# Coses per terra: caixes de la Vet, bidons, el carro, una escala, un banc de treball amb pantalla.
for i, (x, y, z, w_, d, h, m, r) in enumerate((
        (-11, 30, 0, 1.6, 1.2, 1.0, CAIXA_MENTA, 0.1), (-9.4, 30.4, 0, 1.4, 1.2, 0.9, CAIXA_TARONJA, -0.15),
        (-10.6, 30.2, 1.0, 1.2, 1.0, 0.8, CAIXA_MENTA, 0.25), (-12.6, 31.8, 0, 1.2, 1.0, 0.8, CAIXA_GRIS, 0.4),
        (24, 70, 0, 2.4, 2.4, 2.4, CAIXA_GRIS, 0.0), (24, 73, 0, 2.4, 2.4, 2.4, CAIXA_GRIS, 0.05), (24, 71.4, 2.4, 2.4, 2.4, 2.4, CAIXA_TARONJA, 0.1),
        (-26, 20, 0, 3, 2.4, 2.6, CAIXA_GRIS, 0.0), (-26, 23, 0, 3, 2.4, 2.6, CAIXA_MENTA, 0.0))):
    caixa(f'caixa{i}', (x, y, z + h / 2), (w_, d, h), m, 0.03, rot=(0, 0, r))
for i, (x, y) in enumerate(((19, 40), (19.8, 41), (19.2, 41.9), (20.4, 40.2))):
    cilindre(f'bido{i}', (x, y, 0), (x, y, 1.0), 0.32, BIDO, 20)
caixa('carro', (3, 37, 0.6), (1.0, 0.6, 0.9), mat('carro', '#a02a22', 0.5, 0.2), 0.02)
caixa('banc', (16, 32, 0.5), (3.2, 1.0, 1.0), BIGA, 0.02)
caixa('pantalla_banc', (16, 32.3, 1.5), (1.4, 0.06, 0.8), PANTALLA, rot=(0.3, 0, 0))
llum('pantalla_llum', (16, 31.9, 1.5), 40, '#7ef0d0', 1.0, 'AREA', mira=(16, 30, 1.2))
# L'escala de mà, contra el motor de la Gavina.
for s in (-1, 1):
    cilindre(f'escala{s}', (GX - 3.2 + s * 0.25, GY + 3.6, 0), (GX - 3.2 + s * 0.25, GY + 2.8, 3.0), 0.04, ACER, 8)
# Una llum de soldar (per a la Vet, al pla del moll).
spark = llum('espurna', (GX - 3.0, GY + 2.6, 3.1), 0, '#a8d8ff', 0.05)

# ─── Les persones ────────────────────────────────────────────────────────────
R_iri, R_vet, R_pil = materials_persones()
pi_ = iri(R_iri)
pv = vet(R_vet)
pp = pilot(R_pil, casc=False)
# La pilot porta el casc a la mà.
casc = esfera('casc_ma', (0, -0.08, -0.16), 0.15, mat('casc_m', '#ece6da', 0.25, coat=0.6), escala=(0.95, 1.05, 1.0), pare=pp.canell_e)
esfera('casc_visera', (0, -0.17, -0.17), 0.13, mat('visera_m', '#16121a', 0.05, 0.6, coat=1.0), escala=(0.85, 0.5, 0.72), pare=pp.canell_e)
esfera('pilot_cabell', (0, 0.02, 0.13), 0.104, R_pil['cabell'], escala=(1, 1.08, 0.95), pare=pp.cap)
esfera('pilot_cua', (0, 0.1, 0.06), 0.05, R_pil['cabell'], escala=(0.8, 0.8, 1.6), pare=pp.cap)

cam = camera(35)

if PLA == 'moll':
    pi_.posa((GX - 6.5, GY - 7.5, 0), math.radians(-30))
    pv.posa((GX - 3.0, GY + 2.0, 1.4), math.radians(80))
    pv.rot('espatlla_d', (1.2, 0, 0)); pv.rot('colze_d', (-0.6, 0, 0))
    pv.ombra.hide_render = True     # (és dalt de l'escala, no a terra)
    pp.arrel.location = (0, 500, 0)
    mira(cam, (-22, -18, 15), (4, 60, 3), 1)
    mira(cam, (-15, 4, 8.5), (6, 60, 4), DUR)
    cam.data.lens = 24
    # La soldadura de la Vet: espurnes de llum que van i vénen.
    for f in range(1, DUR + 1, 3):
        spark.data.energy = 0 if random.random() < 0.35 else random.uniform(40, 260)
        spark.data.keyframe_insert('energy', frame=f)
elif PLA == 'pilot':
    # De lluny, de cara a la porta: l'Iri i la Vet, petites i a contrallum, miren la pilot que entra.
    pi_.posa((-5.0, 46.0, 0), math.radians(178))
    pv.posa((-2.8, 47.0, 0), math.radians(188))
    pv.rot('espatlla_e', (0.2, 0, 0.5)); pv.rot('colze_e', (-1.5, 0, 0))
    # (entra ja dins, a contrallum, i arriba al costat de les dues cap al final del pla)
    pp.camina([(-1.2, 64.5), (-3.8, 54)], 1, velocitat=1.35)
    mira(cam, (-6.5, 14, 1.5), (-3.0, 90, 3.5), 1)
    mira(cam, (-6.0, 17, 1.45), (-3.2, 80, 3.0), DUR)
    cam.data.lens = 55
    enfoca(cam, 80, 4.0, 1)
    enfoca(cam, 38, 4.0, DUR)
    pi_.rot('cap', (0, 0, 0), 80)
    pi_.rot('cap', (0, 0, 0.3), 110)
elif PLA == 'surt':
    pi_.posa((GX - 14, GY - 6, 0), math.radians(20))
    pv.posa((GX - 12.5, GY - 7, 0), math.radians(10))
    pp.arrel.location = (0, 500, 0)
    # La Gavina: s'enlaira, gira cap a la porta i hi surt; el raig dels motors s'encén.
    for o in flames:
        o.hide_render = False
    gav.location = (GX, GY, GAV_Z)
    gav.keyframe_insert('location', frame=1)
    gav.keyframe_insert('rotation_euler', frame=1)
    # (el morro de la Gavina és a +Y: a la plataforma mira cap a dins, i s'ha de girar cap a la porta abans de sortir)
    gav.rotation_euler = (0, math.radians(-8), math.radians(285))    # gira a l'esquerra, una mica inclinada
    gav.keyframe_insert('rotation_euler', frame=28)
    gav.location = (GX, GY, GAV_Z + 6)
    gav.rotation_euler = (0, 0, math.radians(360))
    gav.keyframe_insert('location', frame=50)
    gav.keyframe_insert('rotation_euler', frame=50)
    gav.location = (2, YB + 30, 16)
    gav.rotation_euler = (math.radians(12), 0, math.radians(360))
    gav.keyframe_insert('location', frame=120)
    gav.keyframe_insert('rotation_euler', frame=120)
    gav.location = (-10, YB + 500, 160)
    gav.keyframe_insert('location', frame=DUR)
    gav.keyframe_insert('rotation_euler', frame=DUR)
    suau([gav])
    llum('motors', (GX, GY + 7, GAV_Z + 1), 0, '#ffb27a', 0.5)
    mira(cam, (GX - 16, GY - 22, 2.2), (GX, GY, GAV_Z + 2.5), 1)
    mira(cam, (GX - 14, GY - 16, 2.6), (GX - 1, GY + 8, GAV_Z + 5), 60)
    mira(cam, (GX - 10, GY - 10, 3.0), (2, YB + 40, 14), DUR)
    cam.data.lens = 28
else:  # sala, sala-llums
    pi_.posa((0.4, 33.0, 0), math.radians(-20))
    pv.posa((2.6, 34.0, 0), math.radians(25))
    pv.rot('espatlla_e', (0.2, 0, 0.5)); pv.rot('colze_e', (-1.5, 0, 0))
    pp.arrel.location = (0, 500, 0)
    mira(cam, (-2, 14, 1.7), (2.5, 70, 6.0))
    cam.data.lens = 26

suau([cam])

if PLA == 'sala':
    # El fons de la sala del joc i on és cada cosa (rectangles en píxels de la imatge).
    scene = C.scene
    bpy.context.view_layer.update()
    W, H = scene.render.resolution_x, scene.render.resolution_y

    def rect(objs, marge=4):
        pts = []
        for o in objs:
            if isinstance(o, tuple):
                pts.append(Vector(o))
                continue
            for ob in [o] + list(o.children_recursive):
                if ob.type == 'MESH' and not ob.name.endswith('_ombra'):
                    pts += [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        xs, ys = [], []
        for p in pts:
            v = world_to_camera_view(scene, cam, p)
            if v.z <= 0:
                continue
            xs.append(v.x * W)
            ys.append((1 - v.y) * H)
        return [max(0, int(min(xs)) - marge), max(0, int(min(ys)) - marge), min(W, int(max(xs)) + marge), min(H, int(max(ys)) + marge)]

    obj = bpy.data.objects
    things = {
        'gavina': rect([gav]),
        'cantimplora': rect([cant]),
        'porta': rect([(-PX, YB, 0), (PX, YB, PZ)], 0),
        'canonada': rect([(CX - 30, CY, 0), (CX + 30, CY, 0), (CX, CY, 2500)], 6),
        'anunci': rect([obj['anunci_marc']]),
        'carro': rect([obj['carro']], 8),
        'bidons': rect([obj[f'bido{i}'] for i in range(4)]),
        'caixes': rect([obj[f'caixa{i}'] for i in range(4)]),
        'iri': rect([pi_.arrel], 6),
        'vet': rect([pv.arrel], 6),
    }
    d = os.path.join(C.OUT, 'sala')
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'meta.json'), 'w') as f:
        json.dump({'w': W, 'h': H, 'things': things}, f, indent=1)
    scene.render.filepath = os.path.join(d, 'fons.png')
    if not C.PROVA:
        scene.cycles.samples = 256
    bpy.ops.render.render(write_still=True)
    print('SALA ->', scene.render.filepath, things)
elif PLA == 'sala-llums':
    # Només el tros dels llums (amb marge), amb les mateixes mostres que el fons perquè encaixi.
    scene = C.scene
    bpy.context.view_layer.update()
    W, H = scene.render.resolution_x, scene.render.resolution_y
    xs, ys = [], []
    for k in range(24):
        o = bpy.data.objects[f'llum_pad{k}']
        for c in o.bound_box:
            v = world_to_camera_view(scene, cam, o.matrix_world @ Vector(c))
            xs.append(v.x * W)
            ys.append((1 - v.y) * H)
    x0, y0, x1, y1 = max(0, int(min(xs)) - 10), max(0, int(min(ys)) - 8), min(W, int(max(xs)) + 10), min(H, int(max(ys)) + 8)
    scene.render.use_border = True
    scene.render.use_crop_to_border = True
    scene.render.border_min_x, scene.render.border_max_x = x0 / W, x1 / W
    scene.render.border_min_y, scene.render.border_max_y = 1 - y1 / H, 1 - y0 / H
    scene.render.use_motion_blur = False
    if not C.PROVA:
        scene.cycles.samples = 256
    d = os.path.join(C.OUT, PLA)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, 'meta.json'), 'w') as f:
        json.dump({'rect': [x0, y0, x1, y1], 'frames': DUR}, f)
    renderitza(PLA, 1, DUR)
else:
    renderitza(PLA, 1, DUR)
