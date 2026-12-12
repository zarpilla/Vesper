"""
Els fons dels hangars del joc (game/hangars/<estació>.jpg): una imatge quieta de cada estació per dins, 1920×1080,
amb la plataforma buida a l'esquerra (el joc hi posa la nau en 3D) i la dreta més tranquil·la (hi va el panell). El
del Moll 7 és el pla `hangar` de moll.py; aquí, els altres dos (vegeu intro_comu.py):

  rovell — l'Estació Rovell, a l'òrbita de Ferrum: un moll de càrrega rovellat, amb la boca oberta a l'espai i Ferrum
           a fora. A la plataforma del fons, una Mula aparcada; la Juana espera al costat de la plataforma buida.
  far    — el far de Ferrum: una sala rodona i petita sota la llanterna, amb una sola plataforma, finestrals amb el
           cinturó a fora i el raig del far que hi passa. Plantes, cafè i la Mar, la farera.
  aqua   — el port d'Aqua (temporada 2): el moll de pedra damunt del fons de sal del mar sec, amb grues, magatzems,
           la Canonada i vaixells encallats fins a l'horitzó, sota un cel blanc i baix.
  ferrum — les mines de Ferrum (temporada 2): a l'aire lliure, castellets, la nau de les màquines i escòria.
  terra2 — les granges de Terra-2 (temporada 2): la plana seca amb camps rodons regats, sitges i el graner.
  fira   — la Fira (temporada 2): una coberta de planxes damunt de bucs vells lligats, amb les parades del mercat, garlandes
           de llums, el costat d'un buc enorme al fons i l'espai a fora, amb Terra-2.
  vila   — Alena, a la superfície de la Lluna Tèbia (a l'aire lliure): la plataforma del port, les cúpules de
           la vila amb finestres càlides, una Mula de la vila aparcada, la serralada al fons i la Berta, la cap del
           port. Amb núvols (cel lila i blanc, terra moll); `vila-seca`, la mateixa sense núvols (cel fosc amb
           estrelles, pols i la llum vermella de la torre de la Kessel a la serralada).

    blender -b -P hangars.py -- --pla rovell [--prova] [--nomes-mira] [--cam x,y,z,tx,ty,tz]

Després, `python3 hangars_jpg.py` en fa els jpg del joc.
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from intro_comu import *  # noqa: E402,F403
import intro_comu as C  # noqa: E402
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402

PLA = sys.argv[sys.argv.index('--pla') + 1] if '--pla' in sys.argv else 'rovell'
comença(40)
random.seed(23)
C.scene.render.resolution_x, C.scene.render.resolution_y = 1920, 1080
C.scene.render.use_motion_blur = False


def roba(nom, pell, cabell, tronc, cames, botes, coll=None):
    """Els materials d'una persona de fons (com materials_persones, però per a qualsevol)."""
    R = dict(
        pell=mat(f'pell_{nom}', pell, 0.5, sss=0.2),
        ulls=mat(f'ulls_{nom}', '#1a120c', 0.15),
        cabell=brut(f'cabell_{nom}', cabell, cabell, 30, (0.4, 0.6), bump=0.4),
        tronc=brut(f'tronc_{nom}', tronc, tronc, 5, (0.5, 0.8), bump=0.25),
        cames=brut(f'cames_{nom}', cames, cames, 8, (0.55, 0.85), bump=0.3),
        botes=brut(f'botes_{nom}', botes, botes, 8, (0.3, 0.55), bump=0.1),
        ulls_blanc=mat(f'ulls_blanc_{nom}', '#e8e2da', 0.25),
        boca=mat(f'boca_{nom}', '#8a3a36', 0.5),
    )
    R['braços'] = R['avantbraços'] = R['tronc']
    R['mans'] = R['pell']
    if coll:
        R['coll_roba'] = mat(f'coll_{nom}', coll, 0.7)
    return R


def persona(nom, R, alçada, monyo=False):
    p = Persona(nom, R, alçada)
    esfera(f'{nom}_cabell', (0, 0.02, 0.13), 0.11, R['cabell'], escala=(1.0, 1.05, 1.0), pare=p.cap)
    if monyo:
        esfera(f'{nom}_monyo', (0, 0.09, 0.2), 0.05, R['cabell'], pare=p.cap)
    return p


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
    pare.location.z = -mn.z * k + 1.2
    bpy.context.view_layer.update()
    realista(peces, escala=0.3, brutor=0.45, panell=1.2, colors=colors_glb(nom))
    for o in peces:
        if o.name.startswith('flama'):
            o.hide_render = True
    return pare


def plataforma(nom, x, y, r, m_vora, m_dins, llum_m):
    cilindre(f'{nom}', (x, y, 0), (x, y, 0.06), r, m_vora, 64)
    cilindre(f'{nom}_dins', (x, y, 0), (x, y, 0.08), r - 0.5, m_dins, 64)
    for k in range(24):
        a = 2 * math.pi * k / 24
        caixa(f'{nom}_llum{k}', (x + math.cos(a) * (r - 0.25), y + math.sin(a) * (r - 0.25), 0.09), (0.3, 0.3, 0.04), llum_m)


cam = camera(24)
PUNTS = {}

# ═════════════════════════════════════════════════════════════════════════════
if PLA == 'rovell':
    TERRA = panells('terra', '#3a3836', '#2e2c2a', 2.0, '#121110', (0.5, 0.85), 0.5, 0.75)
    PARET = panells('paret', '#6a3e26', '#58321e', 1.6, '#1a100a', (0.45, 0.8), 0.55, 0.8)
    PARET_F = panells('paret_f', '#3a2a22', '#2e221c', 1.2, '#100a08', (0.45, 0.75), 0.5, 0.6)
    BIGA = brut('biga', '#2c2622', '#1e1a18', 0.5, (0.4, 0.75), 0.7, 0.12)
    ACER = brut('acer', '#7a7672', '#5a5652', 1.0, (0.25, 0.5), 0.9, 0.05)
    PERILL = ratlles('perill', '#d08a20', '#16161a', 0.6)
    GROC = brut('groc', '#b88a1c', '#7a5a14', 0.8, (0.5, 0.8), 0.0, 0.1)
    CONT_T = brut('cont_t', '#a04a22', '#7a3618', 1.5, (0.5, 0.8), 0.3, 0.2)
    CONT_B = brut('cont_b', '#2e4a6a', '#223850', 1.5, (0.5, 0.8), 0.3, 0.2)
    CONT_G = brut('cont_g', '#6a6a62', '#4a4a44', 1.5, (0.5, 0.8), 0.3, 0.2)
    TIRA = llum_mat('tira', '#cfe4ff', 7)
    SODI = llum_mat('sodi', '#ffb060', 14)
    MENTA = llum_mat('menta', '#7ef0d0', 6)
    VERMELL = llum_mat('vermell', '#ff3a2a', 18)
    STENCIL = mat('stencil', '#d8d0c0', 0.8)
    CAMP = mat('camp', '#4ab8ff', 0.1, 0, '#4ab8ff', 0.35)
    CAMP.blend_method = 'BLEND' if hasattr(CAMP, 'blend_method') else None

    X0, X1, Y0, YB, HZ = -34, 34, -20, 96, 26
    BX, BZ = 26, 17        # la boca: mig ample i alçada
    caixa('terra', (0, (Y0 + YB) / 2, -0.25), (X1 - X0, YB - Y0, 0.5), TERRA)
    caixa('sostre', (0, (Y0 + YB) / 2, HZ + 0.5), (X1 - X0 + 2, YB - Y0 + 2, 1), PARET_F)
    caixa('paret_fons', (0, Y0 - 0.5, HZ / 2), (X1 - X0, 1, HZ), PARET)
    for s, x in ((-1, X0), (1, X1)):
        caixa(f'paret{s}', (x + s * 0.5, (Y0 + YB) / 2, HZ / 2), (1, YB - Y0, HZ), PARET)
    caixa('boca_e', ((X0 - BX) / 2, YB + 0.5, HZ / 2), (-X0 - BX, 1.4, HZ), PARET)
    caixa('boca_d', ((X1 + BX) / 2, YB + 0.5, HZ / 2), (X1 - BX, 1.4, HZ), PARET)
    caixa('boca_dalt', (0, YB + 0.5, (HZ + BZ) / 2), (2 * BX, 1.4, HZ - BZ), PARET)
    for s in (-1, 1):
        caixa(f'boca_marc{s}', (s * (BX + 0.5), YB - 0.3, BZ / 2), (1.0, 1.6, BZ), PERILL, 0.04)
    caixa('boca_marc_dalt', (0, YB - 0.3, BZ + 0.5), (2 * BX + 2, 1.6, 1.0), PERILL, 0.04)
    # El camp que aguanta l'aire, a la boca: un vel blau, molt fi.
    caixa('camp', (0, YB + 0.2, BZ / 2), (2 * BX, 0.05, BZ), boira('camp_vol', 0.02, '#8ad0ff', 0.0))
    for k in range(9):
        caixa(f'camp_llum{k}', (-BX + 0.3, YB - 0.2, 1 + k * 2), (0.2, 0.2, 0.6), llum_mat(f'cl{k}', '#6ac8ff', 10))
        caixa(f'camp_llum_d{k}', (BX - 0.3, YB - 0.2, 1 + k * 2), (0.2, 0.2, 0.6), llum_mat(f'cld{k}', '#6ac8ff', 10))
    # Les costelles de l'estació (cada 9 m), amb llums freds a sota i grues.
    for y in range(int(Y0) + 4, int(YB), 9):
        for s, x in ((-1, X0), (1, X1)):
            caixa(f'costella{y}{s}', (x - s * 0.9, y, HZ / 2), (1.8, 1.4, HZ), BIGA, 0.05)
            caixa(f'costella_alt{y}{s}', (x - s * 3.0, y, HZ - 2.0), (4.6, 1.4, 1.2), BIGA, 0.05, rot=(0, s * 0.5, 0))
        caixa(f'travesser{y}', (0, y, HZ - 1.0), (X1 - X0, 1.0, 1.6), BIGA, 0.03)
        caixa(f'tira{y}', (0, y, HZ - 1.85), (X1 - X0 - 10, 0.22, 0.06), TIRA)
    for s in (-1, 1):
        caixa(f'carril{s}', (s * 22, (Y0 + YB) / 2, HZ - 4), (0.8, YB - Y0, 0.8), BIGA)
    caixa('grua', (0, 58, HZ - 4.6), (46, 1.8, 1.6), GROC, 0.05)
    caixa('grua_carro', (10, 58, HZ - 5.8), (3, 2.6, 1.4), BIGA, 0.05)
    cilindre('grua_cable', (10, 58, HZ - 6.4), (10, 58, 7), 0.05, mat('negre', '#121214', 0.6), 6)
    caixa('grua_contenidor', (10, 58, 5.6), (2.6, 6, 2.6), CONT_B, 0.03)
    # Passarel·les i finestres d'oficina amb llum càlida, a l'esquerra (la dreta queda fosca: hi va el panell).
    caixa('passarella', (X0 + 2.4, (Y0 + YB) / 2, 8.5), (4.8, YB - Y0, 0.25), ACER)
    caixa('barana', (X0 + 4.7, (Y0 + YB) / 2, 9.6), (0.08, YB - Y0, 0.08), ACER)
    for y in range(int(Y0) + 6, int(YB) - 6, 12):
        caixa(f'oficina{y}', (X0 + 0.05, y, 15.5), (0.1, 7, 2.4), llum_mat(f'of{y}', '#ffd0a0', 2.2 if random.random() < 0.7 else 0.2))
    for s, x in ((-1, X0), (1, X1)):
        for k, z in enumerate((3.8, 4.5, 12.5)):
            cilindre(f'tub{s}{k}', (x - s * (1.0 + 0.3 * k), Y0, z), (x - s * (1.0 + 0.3 * k), YB, z), 0.25 - 0.03 * k, ACER if k % 2 else BIGA, 12)
    rotul('rotul', 'ROVELL', (0, Y0 + 0.1, 17), 5.0, STENCIL, rot=(math.pi / 2, 0, math.pi), extrude=0.02)
    rotul('rotul2', 'ESTACIÓ DE LA CONFRARIA · ÒRBITA DE FERRUM', (0, Y0 + 0.1, 13.4), 1.1, STENCIL, rot=(math.pi / 2, 0, math.pi), extrude=0.01)
    # Les llums de sodi penjades, i les balises vermelles de la boca.
    for x, y in ((-14, 14), (12, 22), (-10, 48), (14, 66), (-4, 80)):
        cilindre(f'cable{x}{y}', (x, y, HZ - 1), (x, y, 12), 0.03, BIGA, 6)
        cilindre(f'pantalla{x}{y}', (x, y, 12.2), (x, y, 11.6), 0.25, BIGA, 20, r2=1.0)
        esfera(f'bombeta{x}{y}', (x, y, 11.65), 0.2, SODI)
        llum(f'llum{x}{y}', (x, y, 11.3), 7000, '#ffb870', 0.6, 'SPOT', mira=(x, y, 0), spot=80)
    for s in (-1, 1):
        esfera(f'balisa{s}', (s * (BX + 0.5), YB - 1.2, BZ + 1.4), 0.3, VERMELL)
    # Les plataformes: la 2 (buida, la del joc) a primer terme, la 1 amb una Mula, la 3 amb contenidors.
    TERRA_P = panells('terra_p', '#45423e', '#3a3734', 1.0, '#141312', (0.45, 0.8), 0.5, 0.6)
    PX, PY = 6, 38
    plataforma('pad2', PX, PY, 9.0, GROC, TERRA_P, MENTA)
    plataforma('pad1', -16, 62, 9.0, GROC, TERRA_P, MENTA)
    plataforma('pad3', 15, 74, 9.0, GROC, TERRA_P, MENTA)
    model_mida('mula', 15, (-16, 62, 0), (0, 0, math.radians(150)))
    for i, (x, y, z, m, r) in enumerate(((13, 72, 0, CONT_T, 0.05), (13, 72, 2.6, CONT_G, -0.08), (17.5, 75, 0, CONT_B, 0.1), (17.5, 76.5, 2.6, CONT_T, 0.0))):
        caixa(f'cont{i}', (x, y, z + 1.3), (2.6, 6.0, 2.6), m, 0.04, rot=(0, 0, r))
    for i, (x, y, z, m, r) in enumerate(((-26, 18, 0, CONT_G, 0.0), (-26, 24.4, 0, CONT_T, 0.0), (-26, 21.2, 2.6, CONT_B, 0.05), (24, 14, 0, CONT_T, 0.1))):
        caixa(f'pila{i}', (x, y, z + 1.3), (2.6, 6.0, 2.6), m, 0.04, rot=(0, 0, r))
    for i, (x, y) in enumerate(((PX + 11, PY - 4), (PX + 11.8, PY - 3.2), (PX + 11.2, PY - 2.3))):
        cilindre(f'bombona{i}', (x, y, 0), (x, y, 1.5), 0.3, mat(f'bombona_m{i}', '#d8d0c0', 0.4, 0.3), 16)
    caixa('carretó', (PX - 10, PY + 8, 0.5), (2.4, 1.4, 1.0), GROC, 0.03)
    # Fora: Ferrum, gran i rovellat, i el sol de costat.
    cel_espai(1.0, '#2a1a30', 1.0)
    planeta('ferrum', (900, 6200, -1800), 3400, 'ferrum', 'ferrum-relleu', '#ffb07a', 2.0, rot=(0.3, 0.2, 1.2))
    sol = llum('sol', (0, 0, 0), 5.0, '#ffd8b0', 0.01, 'SUN')
    sol.rotation_euler = Vector((-0.5, -0.8, -0.35)).normalized().to_track_quat('-Z', 'Y').to_euler()
    llum('farciment', (0, 30, HZ - 4), 30000, '#8aa8d0', 50, 'AREA', mira=(0, 30, 0))
    llum('boca_llum', (0, YB - 4, 8), 30000, '#ffb880', 30, 'AREA', mira=(0, 40, 0))
    caixa('pols', (0, (Y0 + YB) / 2, HZ / 2 - 0.5), (X1 - X0 - 1, YB - Y0 - 1, HZ - 1.2), boira('pols', 0.0015, '#d8c0a8', 0.5))
    # La Juana (taronja de càrrega) i un miner, al costat de la plataforma.
    juana = persona('juana', roba('juana', '#8a5a3a', '#1a1410', '#c86a2a', '#3a3a3a', '#2a1a10', '#e0d0b0'), 1.7, monyo=True)
    juana.posa((PX + 8.0, PY - 6.0, 0), math.radians(120))
    juana.rot('espatlla_e', (0.3, 0, 0.4)); juana.rot('colze_e', (-1.4, 0, 0))
    caixa('tauleta', (0, -0.12, -0.1), (0.22, 0.02, 0.16), llum_mat('tauleta_m', '#7ef0d0', 1.5), pare=juana.canell_e)
    miner = persona('miner', roba('miner', '#c89070', '#3a2a1a', '#4a5a4a', '#3a3a32', '#1a1a1a'), 1.78)
    miner.posa((PX + 10.0, PY - 3.6, 0), math.radians(200))
    PUNTS.update(plataforma=(PX, PY, 0), juana=juana.arrel.location, boca=(0, YB, BZ / 2))
    CAM = (20, 14, 6.5, 13, 58, -5)

# ═════════════════════════════════════════════════════════════════════════════
elif PLA == 'far':
    TERRA = panells('terra', '#4a4440', '#3e3834', 1.2, '#161412', (0.45, 0.8), 0.3, 0.6)
    PARET = panells('paret', '#6a625a', '#5a524a', 1.0, '#2a2620', (0.5, 0.8), 0.2, 0.6)
    BIGA = brut('biga', '#3a3a40', '#2a2a30', 0.5, (0.4, 0.7), 0.7, 0.1)
    ACER = brut('acer', '#8a8a8e', '#6a6a6e', 1.0, (0.25, 0.5), 0.9, 0.05)
    VIDRE = mat('vidre', '#a8c8d8', 0.05, 0.0)
    try:
        VIDRE.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value = 1.0
    except KeyError:
        pass
    GROC = brut('groc', '#b88a1c', '#7a5a14', 0.8, (0.5, 0.8), 0.0, 0.1)
    MENTA = llum_mat('menta', '#7ef0d0', 6)
    CALIDA = llum_mat('calida', '#ffd8a0', 10)
    TERRACOTA = brut('terracota', '#a8583a', '#8a462e', 4, (0.6, 0.9), 0, 0.2)
    FULLA = brut('fulla', '#3a6a3a', '#2a5a2e', 12, (0.5, 0.8), 0, 0.3)
    FUSTA = brut('fusta', '#6a4a30', '#4a3220', 3, (0.5, 0.8), 0, 0.2)
    ROCA = brut('roca', '#4a4058', '#7a6e8e', 0.05, (0.7, 0.95), 0.0, 0.4)
    STENCIL = mat('stencil', '#3a3630', 0.8)

    # Una sala rodona (radi 15) sota la llanterna: la paret de darrere, de vidre (finestrals amb muntants).
    R, HZ = 15, 8.5
    cilindre('terra', (0, 0, -0.5), (0, 0, 0), R + 1, TERRA, 96)
    cilindre('sostre', (0, 0, HZ), (0, 0, HZ + 0.6), R + 1, PARET, 96)
    for k in range(40):
        a = 2 * math.pi * k / 40
        x, y = math.cos(a) * R, math.sin(a) * R
        vidre = y > 2          # (el darrere: finestrals; davant, paret)
        if vidre:
            caixa(f'muntant{k}', (x, y, HZ / 2), (0.35, 0.5, HZ), BIGA, rot=(0, 0, a))
        else:
            caixa(f'paret{k}', (x, y, HZ / 2), (0.6, 3.6, HZ), PARET, rot=(0, 0, a))
    # (els finestrals: oberts a l'espai, sense vidre al render; només els muntants i un sòcol baix)
    for k in range(40):
        a = 2 * math.pi * k / 40
        if math.sin(a) * R > 2:
            caixa(f'socol{k}', (math.cos(a) * R, math.sin(a) * R, 0.4), (0.5, 2.5, 0.8), BIGA, rot=(0, 0, a))
    # La llanterna, a sobre: un forat al sostre amb la lent del far (vidre i llum) que es veu pujar.
    cilindre('forat', (0, 4, HZ - 0.1), (0, 6, HZ + 0.8), 3.0, llum_mat('lent_llum', '#fff4d0', 3), 48)
    cilindre('lent', (0, 4, HZ - 1.6), (0, 4, HZ - 0.2), 2.6, mat('lent_m', '#ffe8b0', 0.05, 0, '#ffe0a0', 6), 48)
    for k in range(8):
        a = 2 * math.pi * k / 8
        cilindre(f'tirant{k}', (math.cos(a) * 3.2, 4 + math.sin(a) * 3.2, HZ), (math.cos(a) * 0.8, 4 + math.sin(a) * 0.8, HZ - 2.6), 0.12, ACER, 8)
    # L'escala de cargol cap a la llanterna (a la dreta), i la plataforma (una sola, a l'esquerra).
    for k in range(22):
        a = k * 0.42
        caixa(f'graó{k}', (9 + math.cos(a) * 1.4, 7 + math.sin(a) * 1.4, 0.4 + k * 0.38), (2.0, 0.8, 0.1), ACER, rot=(0, 0, a))
    cilindre('pal_escala', (9, 7, 0), (9, 7, HZ), 0.22, BIGA, 12)
    PX, PY = -3, 0
    plataforma('pad', PX, PY, 6.5, GROC, panells('terra_p', '#3a3634', '#322e2c', 0.8, '#121110', (0.45, 0.8), 0.4, 0.5), MENTA)
    # El racó de la Mar: una taula amb tasses, una cafetera, plantes en testos i una làmpada.
    caixa('taula', (8.5, -3.5, 0.9), (3.0, 1.4, 0.1), FUSTA, 0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cilindre(f'pota{sx}{sy}', (8.5 + sx * 1.3, -3.5 + sy * 0.55, 0), (8.5 + sx * 1.3, -3.5 + sy * 0.55, 0.85), 0.05, BIGA, 8)
    for i, (x, y) in enumerate(((7.7, -3.7), (8.5, -3.3))):
        cilindre(f'tassa{i}', (x, y, 0.95), (x, y, 1.07), 0.05, mat(f'tassa_m{i}', '#e8e0d0', 0.3), 16)
    caixa('cafetera', (9.6, -3.6, 1.15), (0.35, 0.3, 0.45), mat('cafetera_m', '#2a2a2c', 0.3, 0.8), 0.03)
    for i, (x, y, r) in enumerate(((11.5, 1, 0.6), (12.5, -1.5, 0.45), (-11, 6, 0.7), (-9, 9, 0.5), (4, 12, 0.5))):
        cilindre(f'test{i}', (x, y, 0), (x, y, r * 1.2), r, TERRACOTA, 20, r2=r * 0.8)
        for j in range(7):
            esfera(f'fulla{i}_{j}', (x + random.uniform(-r, r) * 0.7, y + random.uniform(-r, r) * 0.7, r * 1.2 + random.uniform(0.2, r * 1.6)), random.uniform(0.25, 0.5) * r * 1.4, FULLA, segs=10)
    cilindre('lampada_peu', (10.5, -4.5, 0), (10.5, -4.5, 1.9), 0.04, BIGA, 8)
    esfera('lampada', (10.5, -4.5, 2.0), 0.22, CALIDA)
    llum('lampada_llum', (10.5, -4.5, 1.8), 200, '#ffc890', 0.3)
    rotul('rotul', 'FAR DE FERRUM', (-9, -R + 2.2, 5.5), 0.9, STENCIL, rot=(math.pi / 2, 0, 0.6), extrude=0.01)
    # Fora: el cinturó (roques), Ferrum al fons i el raig del far que hi passa.
    cel_espai(1.0, '#1a2a4a', 1.0)
    planeta('ferrum', (-2600, 9000, 600), 2600, 'ferrum', 'ferrum-relleu', '#ffb07a', 1.6, rot=(0.2, 0.4, 2.0))
    for i in range(90):
        a = random.uniform(math.radians(15), math.radians(165))
        d = random.uniform(60, 700)
        p = (math.cos(a) * d, math.sin(a) * d, random.uniform(-80, 60))
        r = random.uniform(1.5, 14) * (d / 300) ** 0.4
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=p)
        o = bpy.context.object
        o.name = f'roca{i}'
        o.scale = (1.0, random.uniform(0.6, 1.0), random.uniform(0.6, 0.9))
        o.rotation_euler = (random.uniform(0, 6), random.uniform(0, 6), random.uniform(0, 6))
        o.data.materials.append(ROCA)
    # El raig: un con de llum (volum que fa llum) que surt de la llanterna cap al cinturó.
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=0.5, radius2=30, depth=900, location=(0, 0, 0))
    raig = bpy.context.object
    raig.name = 'raig'
    rm = bpy.data.materials.new('raig_m')
    rm.use_nodes = True
    N, L = rm.node_tree.nodes, rm.node_tree.links
    N.remove(N['Principled BSDF'])
    ve = N.new('ShaderNodeVolumePrincipled')
    ve.inputs['Density'].default_value = 0.0
    ve.inputs['Emission Strength'].default_value = 0.0012
    ve.inputs['Emission Color'].default_value = col('#fff0c8')
    L.new(ve.outputs['Volume'], N['Material Output'].inputs['Volume'])
    raig.data.materials.append(rm)
    d = Vector((-0.6, 1.0, 0.05)).normalized()
    raig.rotation_euler = (-d).to_track_quat('Z', 'Y').to_euler()
    raig.location = Vector((0, 4, HZ + 4)) + d * 480
    sol = llum('sol', (0, 0, 0), 2.0, '#ffe8c8', 0.01, 'SUN')
    sol.rotation_euler = Vector((0.6, -0.7, -0.4)).normalized().to_track_quat('-Z', 'Y').to_euler()
    llum('sostre_llum', (0, -4, HZ - 0.5), 2500, '#ffe0b8', 10, 'AREA', mira=(0, -4, 0))
    llum('lent_llum_p', (0, 4, HZ - 1.8), 1500, '#ffe8b0', 1.5)
    # La Mar, la farera: jersei verd i cabells blancs, amb una tassa.
    mar = persona('mar', roba('mar', '#c89878', '#e8e2d8', '#3a6a5a', '#4a4038', '#2a1e14', '#e8dcc0'), 1.64, monyo=True)
    mar.posa((PX + 6.0, PY + 6.5, 0), math.radians(200))
    mar.rot('espatlla_d', (0.4, 0, -0.3)); mar.rot('colze_d', (-1.6, 0, 0))
    cilindre('tassa_mar', (0, -0.1, -0.12), (0, -0.1, 0.0), 0.05, mat('tassa_mar_m', '#e06a4a', 0.4), 16, pare=mar.canell_d)
    PUNTS.update(plataforma=(PX, PY, 0), mar=mar.arrel.location, lent=(0, 4, HZ))
    CAM = (6, -11, 4.5, 0.5, 13, -1.5)

elif PLA in ('vila', 'vila-seca'):
    SECA = PLA == 'vila-seca'
    POLS = brut('pols', '#8a84a6' if not SECA else '#a8949c', '#6a6488' if not SECA else '#8a7a80', 0.4, (0.35, 0.7) if not SECA else (0.7, 0.95), 0, 0.5)
    ROCA = brut('roca_s', '#5a5068', '#3a3346', 0.02, (0.6, 0.9), 0, 0.6)
    CUPULA = brut('cupula', '#d8d0e0', '#b8b0c8', 2.0, (0.45, 0.7), 0, 0.2)
    METALL = brut('metall', '#6a6478', '#4a4458', 1.0, (0.3, 0.55), 0.7, 0.1)
    GROC = brut('groc', '#b88a1c', '#7a5a14', 0.8, (0.5, 0.8), 0.0, 0.1)
    MENTA = llum_mat('menta', '#7ef0d0', 6)
    CALIDA = llum_mat('calida', '#ffcf8a', 6)
    VERMELL = llum_mat('vermell', '#ff3a2a', 30)
    TERRA_P = panells('terra_p', '#4a4652', '#3e3a46', 1.0, '#141218', (0.45, 0.8) if SECA else (0.2, 0.5), 0.5, 0.6)
    # El terra: una plana gran amb una mica de relleu, i la serralada al fons (un pla desplaçat amb soroll).
    bpy.ops.mesh.primitive_plane_add(size=4000, location=(0, 0, 0))
    terra = bpy.context.object
    terra.name = 'terra'
    terra.data.materials.append(POLS)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=260, y_subdivisions=90, size=1, location=(0, 900, -20))
    serra = bpy.context.object
    serra.name = 'serralada'
    serra.scale = (3200, 900, 1)
    tx = bpy.data.textures.new('serra_tx', 'CLOUDS')
    tx.noise_scale = 0.18
    tx.noise_depth = 6
    dm = serra.modifiers.new('relleu', 'DISPLACE')
    dm.texture = tx
    dm.strength = 380
    dm.texture_coords = 'LOCAL'
    serra.data.materials.append(ROCA)
    bpy.ops.object.shade_smooth()
    # La plataforma del port (buida, la del joc) a primer terme, a l'esquerra.
    PX, PY = -3, 18
    cilindre('pad_base', (PX, PY, 0), (PX, PY, 1.2), 10.5, METALL, 64)
    plataforma('pad', PX, PY + 0.0, 9.0, GROC, TERRA_P, MENTA)
    for o in ('pad', 'pad_dins'):
        bpy.data.objects[o].location.z += 1.2
    for k in range(24):
        bpy.data.objects[f'pad_llum{k}'].location.z += 1.2
    # La vila: cúpules de diferents mides, amb portes i finestres de llum càlida, i passadissos coberts.
    random.seed(7)
    CUP = [(22, 46, 9), (36, 70, 12), (6, 74, 7), (-18, 62, 8), (-34, 88, 10), (52, 96, 8), (18, 104, 14), (-6, 120, 9)]
    for i, (x, y, r) in enumerate(CUP):
        esfera(f'cup{i}', (x, y, 0), r, CUPULA, escala=(1, 1, 0.8), segs=48)
        cilindre(f'cup_anell{i}', (x, y, 0), (x, y, 0.8), r + 0.4, METALL, 48)
        for k in range(3):
            a = random.uniform(0, 2 * math.pi)
            caixa(f'fin{i}_{k}', (x + math.cos(a) * r * 0.86, y + math.sin(a) * r * 0.86, r * 0.32), (1.4, 0.3, 0.9), CALIDA, rot=(0, 0, a + math.pi / 2))
        caixa(f'porta{i}', (x, y - r * 0.98, 1.3), (2.0, 0.6, 2.6), CALIDA)
    for i, ((x0, y0, _), (x1, y1, _)) in enumerate(zip(CUP, CUP[1:4])):
        cilindre(f'passadis{i}', (x0, y0, 1.2), (x1, y1, 1.2), 1.3, METALL, 16)
    # Les antenes i els dipòsits d'aigua de la vila (els de la Mula).
    for i, (x, y, h) in enumerate(((30, 58, 26), (-26, 76, 20))):
        cilindre(f'antena{i}', (x, y, 0), (x, y, h), 0.25, METALL, 8)
        esfera(f'antena_llum{i}', (x, y, h + 0.4), 0.4, VERMELL if i else MENTA)
    for i, (x, y) in enumerate(((10, 36), (14, 38), (12, 41.5))):
        cilindre(f'diposit{i}', (x, y, 0), (x, y, 4.5), 1.6, brut(f'dip{i}', '#5a7a8a', '#3a5a6a', 2, (0.4, 0.7), 0.4, 0.1), 32)
    # Una Mula de la vila, aparcada a la segona plataforma.
    plataforma('pad2', -30, 54, 9.0, GROC, TERRA_P, MENTA)
    model_mida('mula', 15, (-30, 54, 0), (0, 0, math.radians(-120)))
    # Roques escampades per la plana (perquè s'hi vegi la mida).
    for i in range(70):
        x, y = random.uniform(-160, 160), random.uniform(-10, 300)
        if math.hypot(x - PX, y - PY) < 16 or any(math.hypot(x - cx, y - cy) < cr + 4 for cx, cy, cr in CUP) or math.hypot(x + 30, y - 54) < 14:
            continue
        r = random.uniform(0.4, 2.6) * (1 + y / 200)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(x, y, r * 0.2))
        o = bpy.context.object
        o.name = f'roca{i}'
        o.scale = (1.0, random.uniform(0.6, 1.0), random.uniform(0.4, 0.7))
        o.rotation_euler = (random.uniform(0, 6), random.uniform(0, 6), random.uniform(0, 6))
        o.data.materials.append(ROCA)
    # El cel: amb núvols, un cel lila clar i boira; seca, fosc, amb estrelles i pols, i la torre a la serralada.
    if SECA:
        cel_espai(1.0, '#1a1226', 0.6)
        caixa('pols_aire', (0, 300, 30), (3000, 700, 80), boira('pols_v', 0.00025, '#b39a9c', 0.4))
        # (la torre de la Kessel, lluny, a la serralada: el llum vermell i el raig que puja)
        cilindre('torre', (-150, 600, 30), (-150, 600, 120), 1.6, METALL, 8)
        esfera('torre_llum', (-150, 600, 122), 3.5, VERMELL)
        sol = llum('sol', (0, 0, 0), 2.6, '#ffd8c0', 0.01, 'SUN')
    else:
        cel_color('#c8c0dc', 0.9)
        caixa('boira', (0, 400, 100), (3000, 1000, 300), boira('boira_v', 0.0025, '#d8d0e8', 0.2))
        sol = llum('sol', (0, 0, 0), 1.6, '#e8e0ff', 0.05, 'SUN')
    sol.rotation_euler = Vector((0.62, -0.72, -0.3)).normalized().to_track_quat('-Z', 'Y').to_euler()
    llum('pad_farcit', (PX + 4, PY - 6, 8), 6000, '#ffe8d0', 6, 'AREA', mira=(PX, PY, 0))
    # La Berta, la cap del port: armilla groga de feina, amb una tauleta.
    berta = persona('berta', roba('berta', '#a8704a', '#3a2418', '#c8a01c', '#3a3846', '#2a1e18', '#e8dcc8'), 1.68, monyo=True)
    berta.posa((PX + 11.5, PY - 4.0, 0), math.radians(140))
    berta.rot('espatlla_e', (0.3, 0, 0.4)); berta.rot('colze_e', (-1.4, 0, 0))
    caixa('tauleta', (0, -0.12, -0.1), (0.22, 0.02, 0.16), llum_mat('tauleta_m', '#7ef0d0', 1.5), pare=berta.canell_e)
    PUNTS.update(plataforma=(PX, PY, 1.2), pad_e=(PX - 9, PY, 1.2), pad_d=(PX + 9, PY, 1.2), berta=berta.arrel.location)
    CAM = (16, -14, 6.5, 6, 60, -2)

elif PLA == 'aqua':
    # El port d'Aqua (temporada 2): el moll de pedra on arribava el mar; a sota, el fons de sal blanca fins a
    # l'horitzó, amb vaixells encallats; grues rovellades, magatzems, la Canonada i un cel blanc i baix.
    SAL = brut('sal', '#e6e1d6', '#aca292', 0.03, (0.6, 0.9), 0, 0.8)
    PEDRA = brut('pedra', '#a8a090', '#8a8272', 1.5, (0.6, 0.9), 0, 0.5)
    TERRA_M = brut('terra_m', '#b0a690', '#8c8270', 0.8, (0.6, 0.9), 0, 0.4)
    METALL = brut('metall', '#6a6478', '#4a4458', 1.0, (0.3, 0.55), 0.7, 0.1)
    ROVELL = brut('rovell', '#8a4a32', '#5a2e1e', 1.2, (0.5, 0.85), 0.5, 0.2)
    BUC = brut('buc', '#6a4a3a', '#3e2a20', 0.6, (0.5, 0.85), 0.3, 0.3)
    BUC_B = brut('buc_b', '#c8c0b4', '#9a9286', 1.0, (0.5, 0.85), 0.1, 0.2)
    MAG = panells('mag', '#9c968a', '#86807a', 2.0, '#3a3632', (0.5, 0.8), 0.3, 0.6)
    GROC = brut('groc', '#b88a1c', '#7a5a14', 0.8, (0.5, 0.8), 0.0, 0.1)
    MENTA = llum_mat('menta', '#7ef0d0', 6)
    CALIDA = llum_mat('calida', '#ffcf8a', 5)
    TERRA_P = panells('terra_p', '#4a4652', '#3e3a46', 1.0, '#141218', (0.45, 0.8), 0.5, 0.6)
    H = 14  # l'altura del moll sobre la sal
    # La sal (el fons del mar), a sota, fins a l'horitzó, amb crostes (un pla gran desplaçat una mica).
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=200, y_subdivisions=200, size=1, location=(0, 1500, -H))
    sal = bpy.context.object
    sal.name = 'sal'
    sal.scale = (6000, 3000, 1)
    # (la mida, aplicada: així la textura de la sal va en metres i es veuen les crostes)
    bpy.ops.object.transform_apply(scale=True)
    tx = bpy.data.textures.new('sal_tx', 'CLOUDS')
    tx.noise_scale = 60
    dm = sal.modifiers.new('relleu', 'DISPLACE')
    dm.texture = tx
    dm.strength = 1.2
    dm.texture_coords = 'LOCAL'
    sal.data.materials.append(SAL)
    # El moll: una llosa de pedra (on hi ha la plataforma) amb la paret que baixa a la sal, i terra ferma al darrere.
    caixa('moll', (0, -20, -H / 2), (260, 80, H), PEDRA)
    caixa('terra_ferma', (0, -400, -H / 2 + 2), (3000, 700, H + 4), TERRA_M)
    for i in range(14):
        caixa(f'bita{i}', (-110 + i * 17, 19.2, 0.5), (0.9, 0.9, 1.0), ROVELL)
    # La plataforma (buida, la del joc), a primer terme a l'esquerra.
    PX, PY = -3, 6
    cilindre('pad_base', (PX, PY, 0), (PX, PY, 1.2), 10.5, METALL, 64)
    plataforma('pad', PX, PY, 9.0, GROC, TERRA_P, MENTA)
    for o in ('pad', 'pad_dins'):
        bpy.data.objects[o].location.z += 1.2
    for k in range(24):
        bpy.data.objects[f'pad_llum{k}'].location.z += 1.2
    # Les grues, a la vora del moll: torre, braç cap a la sal, i el cable penjant.
    for i, x in enumerate((46, 84, -52)):
        cilindre(f'grua{i}', (x, 16, 0), (x, 16, 26), 0.7, ROVELL, 12)
        caixa(f'grua_cab{i}', (x, 15.4, 24), (3, 3.4, 2.6), ROVELL)
        cilindre(f'grua_bras{i}', (x, 15, 26), (x + 4, 44, 30), 0.45, ROVELL, 10)
        cilindre(f'grua_cable{i}', (x + 4, 44, 30), (x + 4, 44, 6 - H), 0.05, METALL, 6)
    # Els magatzems i les cases baixes del port, a la dreta, amb finestres càlides.
    random.seed(5)
    for i, (x, y, w, d, h) in enumerate(((58, -8, 18, 12, 7), (80, -2, 14, 10, 5), (104, -10, 22, 14, 9), (68, -30, 16, 12, 6), (126, -20, 18, 12, 6), (-40, -30, 20, 14, 8))):
        caixa(f'mag{i}', (x, y, h / 2), (w, d, h), MAG)
        caixa(f'mag_porta{i}', (x, y + d / 2 + 0.05, 1.6), (3.2, 0.2, 3.2), METALL)
        for k in range(2):
            caixa(f'mag_fin{i}_{k}', (x - w / 4 + k * w / 2, y + d / 2 + 0.05, h * 0.65), (1.6, 0.15, 0.9), CALIDA)
    # Munts de sal en sacs i caixes, a punt de carregar.
    for i in range(10):
        x, y = random.uniform(10, 90), random.uniform(2, 14)
        caixa(f'caixa{i}', (x, y, 0.6), (random.uniform(1.4, 2.4), random.uniform(1.2, 2), 1.2), GROC if i % 3 == 0 else MAG, rot=(0, 0, random.uniform(0, 1)))
    # La Canonada: el tub que surt del port terra endins (a l'esquerra, cap al fons).
    cilindre('canonada', (-130, 12, 2.4), (-30, -60, 2.4), 1.2, METALL, 20)
    cilindre('canonada2', (-30, -60, 2.4), (20, -300, 2.4), 1.2, METALL, 20)
    # Vaixells encallats a la sal: bucs ajaguts, amb la timoneria blanca.
    for i, (x, y, l, a, inc) in enumerate(((50, 110, 40, 20, 0.25), (-70, 190, 56, -35, -0.3), (160, 300, 70, 70, 0.2), (-230, 470, 80, 10, 0.35), (30, 620, 100, -60, -0.25), (380, 820, 100, 30, 0.3))):
        rot = (0, inc, math.radians(a))
        g = esfera(f'buc{i}', (x, y, -H + l * 0.04), 1, BUC, escala=(l * 0.13, l / 2, l * 0.11), segs=32)
        g.rotation_euler = rot
        # (la coberta, la timoneria i el pal, inclinats amb el buc)
        m = g.matrix_world.copy()
        bpy.context.view_layer.update()
        ref = bpy.data.objects.new(f'buc_ref{i}', None)
        C.scene.collection.objects.link(ref)
        ref.location = (x, y, -H + l * 0.04)
        ref.rotation_euler = rot
        caixa(f'coberta{i}', (0, 0, l * 0.1), (l * 0.2, l * 0.8, l * 0.02), BUC, pare=ref)
        caixa(f'timo{i}', (0, -l * 0.15, l * 0.16), (l * 0.12, l * 0.16, l * 0.1), BUC_B, pare=ref)
        cilindre(f'pal{i}', (0, l * 0.12, l * 0.1), (0, l * 0.12, l * 0.55), l * 0.008, BUC, 8, pare=ref)
    # Les costes velles, al fons: terrasses de terra ocre on el mar es va anar quedant (un pla desplaçat, esglaonat).
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=300, y_subdivisions=60, size=1, location=(0, 2600, -H))
    costa = bpy.context.object
    costa.name = 'costa'
    costa.scale = (7000, 900, 1)
    tx2 = bpy.data.textures.new('costa_tx', 'CLOUDS')
    tx2.noise_scale = 0.25
    tx2.noise_depth = 4
    dm2 = costa.modifiers.new('relleu', 'DISPLACE')
    dm2.texture = tx2
    dm2.strength = 160
    dm2.texture_coords = 'LOCAL'
    costa.data.materials.append(TERRA_M)
    bpy.ops.object.shade_smooth()
    # El cel: blanc i baix, amb calitja sobre la sal.
    cel_color('#dfe6ee', 1.1)
    caixa('calitja', (0, 1400, 40), (6000, 2200, 140), boira('calitja_v', 0.00045, '#ece6da', 0.2))
    sol = llum('sol', (0, 0, 0), 3.2, '#fff6ea', 0.02, 'SUN')
    sol.rotation_euler = Vector((0.5, -0.8, -0.45)).normalized().to_track_quat('-Z', 'Y').to_euler()
    llum('pad_farcit', (PX + 4, PY - 6, 8), 4000, '#ffe8d0', 6, 'AREA', mira=(PX, PY, 0))
    PUNTS.update(plataforma=(PX, PY, 1.2), pad_e=(PX - 9, PY, 1.2), pad_d=(PX + 9, PY, 1.2))
    CAM = (12, -22, 13, 0, 80, -10)

elif PLA == 'fira':
    # La Fira (temporada 2): el port franc fet amb bucs vells lligats. Una coberta de planxes que no lliguen, amb la
    # plataforma a l'esquerra; a la dreta, les parades del mercat (tendals de colors i caixes de materials); al fons, el
    # costat d'un buc enorme amb finestres càlides, i a fora, l'espai amb altres bucs penjats de cables i Terra-2.
    PLANXA = panells('planxa', '#4e4856', '#433d4a', 1.6, '#141218', (0.45, 0.8), 0.5, 0.6)
    PLANXA_R = brut('planxa_r', '#7a4a34', '#4a2a1e', 1.1, (0.5, 0.85), 0.5, 0.25)
    PLANXA_V = panells('planxa_v', '#3e5a52', '#344a44', 1.2, '#101614', (0.45, 0.8), 0.5, 0.6)
    BUC = panells('buc', '#5a4e4a', '#4a3e3a', 3.0, '#1a1412', (0.5, 0.85), 0.5, 0.7)
    METALL = brut('metall', '#6a6478', '#4a4458', 1.0, (0.3, 0.55), 0.7, 0.1)
    ROVELL = brut('rovell', '#8a4a32', '#5a2e1e', 1.2, (0.5, 0.85), 0.5, 0.2)
    GROC = brut('groc', '#b88a1c', '#7a5a14', 0.8, (0.5, 0.8), 0.0, 0.1)
    MENTA = llum_mat('menta', '#7ef0d0', 6)
    CALIDA = llum_mat('calida', '#ffcf8a', 6)
    TERRA_P = panells('terra_p', '#3a3642', '#322e3a', 1.0, '#121016', (0.45, 0.8), 0.5, 0.6)
    TELES = [brut(f'tela{i}', c, c2, 2.0, (0.7, 0.9), 0, 0.1) for i, (c, c2) in enumerate((('#c0503a', '#8a3426'), ('#d8a030', '#a07418'), ('#3a8a7a', '#286458'), ('#8a5ac0', '#5e3c88'), ('#d8d0c0', '#a8a090')))]
    MATS = {'sal': mat('sal_m', '#ece8e0', 0.8), 'vidre': mat('vidre_m', '#7fd8e8', 0.1, 0, '#4ab8d0', 0.6), 'gra': brut('gra_m', '#d8b048', '#a88428', 3, (0.7, 0.9), 0, 0.2), 'ferro': ROVELL, 'teixit': TELES[3]}
    # La coberta: planxes de mides i colors diferents, una mica a diferents altures (es veu feta de trossos).
    random.seed(11)
    caixa('coberta', (20, 10, -0.6), (140, 70, 1.2), PLANXA)
    for i in range(26):
        x, y = random.uniform(-40, 80), random.uniform(-20, 40)
        w, d = random.uniform(6, 16), random.uniform(5, 12)
        caixa(f'pedaç{i}', (x, y, 0.02 + random.uniform(0, 0.05)), (w, d, 0.1), random.choice((PLANXA_R, PLANXA_V, PLANXA)), rot=(0, 0, random.uniform(-0.15, 0.15)))
    # La plataforma (buida, la del joc), a primer terme a l'esquerra.
    PX, PY = -3, 6
    cilindre('pad_base', (PX, PY, 0), (PX, PY, 0.6), 9.8, METALL, 64)
    plataforma('pad', PX, PY, 8.5, GROC, TERRA_P, MENTA)
    for o in ('pad', 'pad_dins'):
        bpy.data.objects[o].location.z += 0.6
    for k in range(24):
        bpy.data.objects[f'pad_llum{k}'].location.z += 0.6
    # Les parades, a la dreta: un tendal de color damunt de quatre pals, un taulell, i caixes i sacs al voltant.
    for i, (x, y, tela, gènere) in enumerate(((20, 4, 0, 'sal'), (33, 10, 1, 'gra'), (46, 3, 2, 'vidre'), (28, 24, 3, 'teixit'), (44, 20, 4, 'ferro'))):
        for sx in (-1, 1):
            for sy in (-1, 1):
                cilindre(f'pal{i}{sx}{sy}', (x + sx * 3.4, y + sy * 2.4, 0), (x + sx * 3.4, y + sy * 2.4, 3.2 + (0.5 if sy > 0 else 0)), 0.07, METALL, 8)
        caixa(f'tendal{i}', (x, y, 3.45), (7.4, 5.4, 0.08), TELES[tela], rot=(math.radians(-5), 0, 0))
        caixa(f'taulell{i}', (x, y - 1.6, 0.5), (5.6, 1.1, 1.0), PLANXA_R)
        for k in range(7):
            cx, cy = x + random.uniform(-3.5, 3.5), y + random.uniform(-0.5, 3.0)
            m = MATS[gènere]
            if gènere in ('sal', 'gra'):
                esfera(f'sac{i}_{k}', (cx, cy, 0.4), 0.45, m, escala=(1, 0.8, 0.9), segs=16)
            else:
                caixa(f'caixa{i}_{k}', (cx, cy, 0.45), (0.9, 0.9, 0.9), m if k % 2 else ROVELL)
        esfera(f'bombeta{i}', (x, y - 2, 3.1), 0.14, CALIDA, segs=10)
        llum(f'parada_llum{i}', (x, y - 1, 2.8), 120, '#ffc890', 0.3)
    # Les garlandes: de pal a pal, per sobre de tot, penjant una mica.
    colors_g = [llum_mat(f'g{i}', c, 9) for i, c in enumerate(('#ffd166', '#ff8a4a', '#7ef0d0', '#f4a6ff', '#ffffff'))]
    pals = [(-30, 34, 9), (10, 38, 10), (56, 36, 9), (72, 14, 8), (62, -8, 8)]
    for i, (x, y, h) in enumerate(pals):
        cilindre(f'pal_g{i}', (x, y, 0), (x, y, h), 0.12, METALL, 8)
    for i in range(len(pals)):
        a, b = Vector(pals[i]), Vector(pals[(i + 1) % len(pals)])
        n = int((a - b).length / 1.6)
        for k in range(1, n):
            t = k / n
            p = a.lerp(b, t)
            p.z -= math.sin(t * math.pi) * 2.2
            esfera(f'g{i}_{k}', tuple(p), 0.12, colors_g[k % len(colors_g)], segs=8)
    # El buc del fons, a la dreta: el costat d'una nau vella, ajaguda, amb ulls de bou càlids i una porta oberta.
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=22, depth=150, location=(110, 120, 2), rotation=(0, math.radians(90), math.radians(-12)))
    buc = bpy.context.object
    buc.name = 'buc_gran'
    buc.data.materials.append(BUC)
    ULL = llum_mat('ull', '#ffc070', 2.5)
    for k in range(16):
        x = 45 + k * 8.5
        y = 120 - 22.4 + (x - 110) * math.tan(math.radians(12)) * -1
        for fila, z in enumerate((-2, 8)):
            if random.random() < 0.7:
                esfera(f'ull{k}_{fila}', (x, y, z), 0.6, ULL, escala=(1, 0.3, 1), segs=12)
    caixa('porta', (84, 103, 1), (6, 1, 5), llum_mat('porta_m', '#ffb070', 1.5))
    # Cables que pugen de la coberta cap a fora (els lligams de la Fira).
    for i, (a, b) in enumerate((((-30, 30, 0), (-120, 220, 80)), ((70, 30, 0), (180, 200, 60)), ((-10, -15, 0), (-160, -40, 90)))):
        cilindre(f'lligam{i}', a, b, 0.25, METALL, 8)
    # Fora: l'espai, Terra-2 i altres bucs de la Fira penjats, petits i foscos, amb llumetes.
    cel_espai(1.0, '#2a1e3a', 1.0)
    planeta('terra2', (-5200, 9000, 2600), 1700, 'terra2', 'terra2-relleu', '#9ad0ff', 1.4, rot=(0.3, 0.4, 1.4))
    for i, (nom, lloc, ll, rot) in enumerate((('tortuga', (-140, 260, 60), 90, (0.3, 0.2, 1.2)), ('mula', (190, 240, 40), 60, (-0.4, 0.1, -0.8)), ('cantimplora', (-60, 420, 150), 140, (0.2, -0.3, 0.5)))):
        model_mida(nom, ll, lloc, rot)
        bpy.data.objects[nom].location = lloc
    sol = llum('sol', (0, 0, 0), 2.4, '#ffe8c8', 0.01, 'SUN')
    sol.rotation_euler = Vector((0.45, 0.7, -0.45)).normalized().to_track_quat('-Z', 'Y').to_euler()
    llum('pad_farcit', (PX + 4, PY - 8, 10), 3500, '#ffe2c0', 6, 'AREA', mira=(PX, PY, 0))
    llum('mercat_farcit', (34, -6, 14), 4000, '#ffd0a0', 10, 'AREA', mira=(34, 14, 0))
    PUNTS.update(plataforma=(PX, PY, 0.6), pad_e=(PX - 8.5, PY, 0.6), pad_d=(PX + 8.5, PY, 0.6))
    CAM = (12, -22, 11, 2, 60, -4)

elif PLA == 'ferrum':
    # Les mines de Ferrum (temporada 2): a l'aire lliure, sobre la pedra rovellada. La plataforma a l'esquerra; a la
    # dreta, dos castellets (les torres dels pous, amb la roda), la nau de les màquines amb finestres càlides i la cinta
    # que puja a la tremuja; al fons, munts d'escòria i la serralada, sota un cel de pols color préssec amb Hèlix.
    TERRA = brut('terra', '#8a4e34', '#5e3222', 0.6, (0.6, 0.9), 0, 0.6)
    ROCA = brut('roca', '#7a4430', '#4a2a1e', 0.9, (0.6, 0.9), 0, 0.5)
    ESCORIA = brut('escoria', '#2e2624', '#1a1614', 2.0, (0.7, 0.95), 0, 0.4)
    MINERAL = brut('mineral', '#9a4a2e', '#6a2e1c', 1.5, (0.7, 0.95), 0, 0.4)
    METALL = brut('metall', '#6a6478', '#4a4458', 1.0, (0.3, 0.55), 0.7, 0.1)
    ROVELL = brut('rovell', '#7a3a26', '#4e2216', 1.2, (0.5, 0.85), 0.5, 0.2)
    NAU = panells('nau', '#6a5048', '#58423c', 2.0, '#241814', (0.5, 0.8), 0.4, 0.7)
    GROC = brut('groc', '#b88a1c', '#7a5a14', 0.8, (0.5, 0.8), 0.0, 0.1)
    MENTA = llum_mat('menta', '#7ef0d0', 6)
    CALIDA = llum_mat('calida', '#ffcf8a', 5)
    TERRA_P = panells('terra_p', '#4a4652', '#3e3a46', 1.0, '#141218', (0.45, 0.8), 0.5, 0.6)
    random.seed(7)
    # El terra: pla a prop i, més enllà, turons que pugen fins a la serralada (un pla gran desplaçat).
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=260, y_subdivisions=260, size=1, location=(0, 1200, 0))
    t = bpy.context.object
    t.name = 'terra'
    t.scale = (5000, 2600, 1)
    bpy.ops.object.transform_apply(scale=True)
    tx = bpy.data.textures.new('terra_tx', 'CLOUDS')
    tx.noise_scale = 420  # (en metres: la mida ja és aplicada)
    tx.noise_depth = 3
    vg = t.vertex_groups.new(name='lluny')
    for v in t.data.vertices:
        vg.add([v.index], min(1.0, max(0.0, (v.co.y - 160) / 900)) ** 1.6, 'REPLACE')
    dm = t.modifiers.new('relleu', 'DISPLACE')
    dm.texture = tx
    dm.strength = 320
    dm.mid_level = 0.35
    dm.texture_coords = 'LOCAL'
    dm.vertex_group = 'lluny'
    t.data.materials.append(TERRA)
    bpy.ops.object.shade_smooth()
    caixa('esplanada', (30, 20, -0.25), (240, 120, 0.5), TERRA)
    # La plataforma (buida, la del joc), a primer terme a l'esquerra.
    PX, PY = -3, 6
    cilindre('pad_base', (PX, PY, 0), (PX, PY, 1.2), 10.5, METALL, 64)
    plataforma('pad', PX, PY, 9.0, GROC, TERRA_P, MENTA)
    for o in ('pad', 'pad_dins'):
        bpy.data.objects[o].location.z += 1.2
    for k in range(24):
        bpy.data.objects[f'pad_llum{k}'].location.z += 1.2
    # Els castellets: quatre potes de biga que es tanquen cap amunt, travessers, la roda i la caseta del peu.
    for i, (x, y, h) in enumerate(((44, 62, 34), (86, 96, 40))):
        for sx in (-1, 1):
            for sy in (-1, 1):
                cilindre(f'cast{i}{sx}{sy}', (x + sx * 5, y + sy * 5, 0), (x + sx * 2, y + sy * 2, h), 0.45, ROVELL, 8, llis=False)
        for k in range(1, 5):
            z = h * k / 5
            w = 5 - 3 * k / 5
            caixa(f'cast_trav{i}_{k}', (x, y - w, z), (2 * w, 0.4, 0.4), ROVELL)
            caixa(f'cast_trav{i}_{k}b', (x, y + w, z), (2 * w, 0.4, 0.4), ROVELL)
        bpy.ops.mesh.primitive_torus_add(major_radius=3.2, minor_radius=0.3, location=(x, y, h + 2.4), rotation=(0, math.radians(90), 0))
        r = bpy.context.object
        r.name = f'roda{i}'
        r.data.materials.append(METALL)
        cilindre(f'cable{i}', (x, y, h + 2.4), (x - 14, y - 10, 6), 0.08, METALL, 6)
        caixa(f'peu{i}', (x - 16, y - 12, 4), (14, 10, 8), NAU)
    # La nau de les màquines, a la dreta, amb finestres càlides; i la cinta que puja a la tremuja.
    caixa('nau_maq', (40, 18, 5), (30, 14, 10), NAU)
    caixa('nau_maq_t', (40, 18, 10.4), (31, 15, 0.8), ROVELL)
    for k in range(6):
        caixa(f'nau_fin{k}', (28 + k * 4.6, 10.95, 6.4), (1.8, 0.15, 1.1), CALIDA)
    caixa('nau_porta', (46, 10.95, 2.2), (4, 0.2, 4.4), CALIDA)
    caixa('tremuja', (68, 30, 9), (8, 8, 6), ROVELL)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cilindre(f'tremuja_pota{sx}{sy}', (68 + sx * 3.5, 30 + sy * 3.5, 0), (68 + sx * 3.5, 30 + sy * 3.5, 6), 0.25, METALL, 8)
    cilindre('cinta', (100, 70, 2), (70, 32, 12), 0.9, METALL, 12)
    esfera('munt_cinta', (102, 72, 0), 9, MINERAL, escala=(1, 1, 0.55), segs=24)
    # Vagonetes de mineral, a la via, davant de la nau.
    for k in range(4):
        x = 22 + k * 6
        caixa(f'vagoneta{k}', (x, 4, 1.1), (4.4, 2.6, 1.8), ROVELL)
        esfera(f'vagoneta_min{k}', (x, 4, 2.0), 1.4, MINERAL, escala=(1.4, 0.8, 0.5), segs=12)
    for sy in (-1, 1):
        caixa(f'via{sy}', (46, 4 + sy * 0.9, 0.08), (56, 0.16, 0.16), METALL)
    # Munts d'escòria i de mineral, al fons, i cases baixes.
    for i in range(9):
        x, y = random.uniform(-160, 40), random.uniform(120, 260)
        r = random.uniform(10, 26)
        cilindre(f'escoria{i}', (x, y, -1), (x, y, r * 0.7), r, ESCORIA if i % 3 else MINERAL, 24, r2=r * 0.12)
    for i, (x, y, w, d, h) in enumerate(((-40, 60, 14, 10, 5), (-62, 74, 12, 9, 4), (-30, 90, 16, 10, 6), (120, 40, 18, 12, 7), (140, 70, 14, 10, 5))):
        caixa(f'casa{i}', (x, y, h / 2), (w, d, h), NAU)
        caixa(f'casa_fin{i}', (x, y - d / 2 - 0.05, h * 0.6), (1.6, 0.15, 1.0), CALIDA)
    # Roques escampades a prop.
    for i in range(18):
        x, y = random.uniform(-60, 140), random.uniform(-10, 110)
        if math.hypot(x - PX, y - PY) < 16 or (20 < x < 80 and -2 < y < 40):
            continue
        esfera(f'roca{i}', (x, y, 0), random.uniform(0.6, 2.2), ROCA, escala=(1, random.uniform(0.7, 1.3), random.uniform(0.5, 0.8)), segs=10)
    # El cel: pols color préssec, calitja, i Hèlix.
    cel_color('#e8b48e', 1.0)
    caixa('calitja', (0, 1200, 60), (6000, 2200, 200), boira('calitja_v', 0.0007, '#e8b08a', 0.2))
    planeta('helix', (-2600, 9000, 3600), 1500, 'helix', rot=(0.2, 0.3, 0.25))
    sol = llum('sol', (0, 0, 0), 3.0, '#ffe2c4', 0.02, 'SUN')
    sol.rotation_euler = Vector((0.5, -0.7, -0.5)).normalized().to_track_quat('-Z', 'Y').to_euler()
    llum('pad_farcit', (PX + 4, PY - 6, 8), 4000, '#ffe0c8', 6, 'AREA', mira=(PX, PY, 0))
    PUNTS.update(plataforma=(PX, PY, 1.2), pad_e=(PX - 9, PY, 1.2), pad_d=(PX + 9, PY, 1.2))
    CAM = (12, -22, 11, 2, 60, -2)

elif PLA == 'terra2':
    # Les granges de Terra-2 (temporada 2): la plana ocre, seca, i els camps rodons regats (verds i daurats, amb el
    # braç de reg). La plataforma a l'esquerra; a la dreta, tres sitges, el graner vermell, el dipòsit d'aigua i les
    # cases; la canonada que porta l'aigua de la Bassa. Cel blau pàl·lid amb Aqua.
    TERRA = brut('terra', '#c8a470', '#a08050', 0.5, (0.7, 0.95), 0, 0.5)
    VERD = brut('verd', '#5c7c36', '#46602a', 0.3, (0.7, 0.95), 0, 0.6)
    DAURAT = brut('daurat', '#d0a84c', '#a88430', 0.3, (0.7, 0.95), 0, 0.6)
    METALL = brut('metall', '#6a6478', '#4a4458', 1.0, (0.3, 0.55), 0.7, 0.1)
    SITJA = brut('sitja', '#c4c2bc', '#9a9892', 1.0, (0.25, 0.5), 0.7, 0.05)
    GRANER = brut('graner', '#8a3e2e', '#6a2c20', 1.5, (0.6, 0.85), 0, 0.2)
    TEULAT = brut('teulat', '#5a5450', '#3e3a38', 1.0, (0.4, 0.7), 0.4, 0.1)
    PARET = brut('paret', '#d6c8a8', '#b0a284', 1.5, (0.7, 0.9), 0, 0.2)
    GROC = brut('groc', '#b88a1c', '#7a5a14', 0.8, (0.5, 0.8), 0.0, 0.1)
    MENTA = llum_mat('menta', '#7ef0d0', 6)
    CALIDA = llum_mat('calida', '#ffcf8a', 5)
    TERRA_P = panells('terra_p', '#4a4652', '#3e3a46', 1.0, '#141218', (0.45, 0.8), 0.5, 0.6)
    random.seed(9)
    # La plana, amb ondulacions suaus i turons baixos lluny.
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=240, y_subdivisions=240, size=1, location=(0, 1500, 0))
    t = bpy.context.object
    t.name = 'terra'
    t.scale = (7000, 3200, 1)
    bpy.ops.object.transform_apply(scale=True)
    tx = bpy.data.textures.new('terra_tx', 'CLOUDS')
    tx.noise_scale = 700  # (en metres)
    vg = t.vertex_groups.new(name='lluny')
    for v in t.data.vertices:
        vg.add([v.index], min(1.0, max(0.0, (v.co.y + 100) / 1600)) ** 2, 'REPLACE')
    dm = t.modifiers.new('relleu', 'DISPLACE')
    dm.texture = tx
    dm.strength = 160
    dm.mid_level = 0.4
    dm.texture_coords = 'LOCAL'
    dm.vertex_group = 'lluny'
    t.data.materials.append(TERRA)
    bpy.ops.object.shade_smooth()
    # Els camps: discos plans (una mica per sobre del terra), amb el braç de reg sobre torres.
    for i, (x, y, r, madur) in enumerate(((-75, 85, 45, False), (30, 125, 50, True), (150, 115, 60, False), (-200, 200, 90, True), (90, 260, 100, False), (330, 260, 110, True), (-80, 420, 130, False), (300, 520, 140, True), (-400, 560, 150, False), (650, 480, 160, False))):
        cilindre(f'camp{i}', (x, y, 0.0), (x, y, 1.1), r, DAURAT if madur else VERD, 64, llis=False)
        a = random.uniform(0, 2 * math.pi)
        n = max(3, int(r / 14))
        cilindre(f'pivot{i}', (x, y, 0), (x, y, 5.5), 0.7, METALL, 10)
        for k in range(1, n + 1):
            px, py = x + math.cos(a) * r * 0.96 * k / n, y + math.sin(a) * r * 0.96 * k / n
            cilindre(f'torre{i}_{k}', (px, py, 0), (px, py, 4.2), 0.18, METALL, 6)
        cilindre(f'braç{i}', (x, y, 4.6), (x + math.cos(a) * r * 0.96, y + math.sin(a) * r * 0.96, 4.2), 0.16, METALL, 6)
    # La plataforma (buida, la del joc), a primer terme a l'esquerra.
    PX, PY = -3, 6
    cilindre('pad_base', (PX, PY, 0), (PX, PY, 0.8), 10.5, METALL, 64)
    plataforma('pad', PX, PY, 9.0, GROC, TERRA_P, MENTA)
    for o in ('pad', 'pad_dins'):
        bpy.data.objects[o].location.z += 0.8
    for k in range(24):
        bpy.data.objects[f'pad_llum{k}'].location.z += 0.8
    # Tres sitges amb la cúpula, i la cinta que hi puja.
    for i in range(3):
        x, y = 36 + i * 9.5, 44
        cilindre(f'sitja{i}', (x, y, 0), (x, y, 18), 4.2, SITJA, 32)
        esfera(f'sitja_cup{i}', (x, y, 18), 4.2, TEULAT, escala=(1, 1, 0.45), segs=24)
    cilindre('cinta', (30, 30, 0.5), (36, 44, 19), 0.5, METALL, 8)
    # El graner: parets vermelles i el teulat a dues aigües (dues planxes inclinades).
    GX, GY = 74, 34
    caixa('graner', (GX, GY, 4), (12, 20, 8), GRANER)
    for s in (-1, 1):
        caixa(f'graner_teulat{s}', (GX + s * 3.1, GY, 9.6), (7.2, 21, 0.3), TEULAT, rot=(0, math.radians(-s * 32), 0))
    caixa('graner_porta', (GX - 6.05, GY, 2.8), (0.2, 5, 5.6), PARET)
    # El dipòsit d'aigua, alt, damunt de quatre potes.
    TX, TY = 18, 70
    for sx in (-1, 1):
        for sy in (-1, 1):
            cilindre(f'dip_pota{sx}{sy}', (TX + sx * 2.4, TY + sy * 2.4, 0), (TX + sx * 1.6, TY + sy * 1.6, 12), 0.18, METALL, 8)
    cilindre('diposit', (TX, TY, 12), (TX, TY, 17), 3.4, PARET, 24)
    esfera('diposit_cup', (TX, TY, 17), 3.4, TEULAT, escala=(1, 1, 0.35), segs=20)
    # Les cases, amb finestres càlides.
    for i, (x, y, w, d, h) in enumerate(((24, 14, 10, 8, 4.5), (52, 12, 12, 8, 5), (96, 18, 10, 8, 4), (110, 46, 12, 9, 5), (-34, 52, 10, 8, 4))):
        caixa(f'casa{i}', (x, y, h / 2), (w, d, h), PARET)
        caixa(f'casa_t{i}', (x, y, h + 0.2), (w + 0.6, d + 0.6, 0.4), TEULAT)
        for k in range(2):
            caixa(f'casa_fin{i}_{k}', (x - w / 4 + k * w / 2, y - d / 2 - 0.05, h * 0.6), (1.4, 0.15, 0.9), CALIDA)
    # La canonada de la Bassa, que arriba del fons fins al dipòsit.
    cilindre('canonada', (TX + 2, TY + 2, 1.2), (180, 600, 1.2), 0.8, METALL, 16)
    # Sacs i caixes de gra, a punt de carregar.
    for i in range(10):
        x, y = random.uniform(18, 60), random.uniform(18, 30)
        esfera(f'sac{i}', (x, y, 0.4), 0.5, DAURAT, escala=(1.2, 0.8, 0.8), segs=12)
    # El cel: blau pàl·lid, calitja daurada a l'horitzó, i Aqua.
    cel_color('#cfdcec', 1.15)
    caixa('calitja', (0, 1500, 50), (8000, 2600, 160), boira('calitja_v', 0.00045, '#f0dcb4', 0.2))
    planeta('aqua', (1500, 9000, 2200), 700, 'aqua', 'aqua-relleu', rot=(0.2, 1.1, 0.1))
    sol = llum('sol', (0, 0, 0), 3.4, '#fff2dc', 0.02, 'SUN')
    sol.rotation_euler = Vector((0.45, -0.75, -0.5)).normalized().to_track_quat('-Z', 'Y').to_euler()
    llum('pad_farcit', (PX + 4, PY - 6, 8), 3500, '#ffeedd', 6, 'AREA', mira=(PX, PY, 0))
    PUNTS.update(plataforma=(PX, PY, 0.8), pad_e=(PX - 9, PY, 0.8), pad_d=(PX + 9, PY, 0.8))
    CAM = (12, -22, 10, 2, 60, -3)

else:
    raise SystemExit(f'pla desconegut: {PLA}')

if '--cam' in sys.argv:
    CAM = tuple(float(x) for x in sys.argv[sys.argv.index('--cam') + 1].split(','))
mira(cam, CAM[:3], CAM[3:6])
scene = C.scene
bpy.context.view_layer.update()
for nom, p in PUNTS.items():
    v = world_to_camera_view(scene, cam, Vector(p))
    print(f'PANTALLA {nom}: x {v.x:.2f} y {1 - v.y:.2f} z {v.z:.1f}')
if '--nomes-mira' in sys.argv:
    raise SystemExit
d = os.path.join(C.OUT, 'hangar')
os.makedirs(d, exist_ok=True)
scene.render.filepath = os.path.join(d, f'prova_{PLA}.png' if C.PROVA else f'{PLA}.png')
if not C.PROVA:
    scene.cycles.samples = 160 if PLA.startswith('vila') or PLA in ('aqua', 'fira', 'ferrum', 'terra2') else 256
bpy.ops.render.render(write_still=True)
print('HANGAR ->', scene.render.filepath)
