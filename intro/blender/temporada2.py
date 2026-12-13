"""
Esborrany de la intro i del final de la temporada 2 («El peatge»): per dissenyar els plans, no per al joc. Tot és
ràpid: EEVEE, 6 fotogrames per segon i mitja mida (uns segons per pla). Els escenaris del Moll 7, d'Aqua i de la Fira
són els dels hangars (moll.py i hangars.py). Les persones són les de la intro de la temporada 1 (persones.py:
Rocketbox, amb captura de moviment), i SEMPRE DE LLUNY (una persona, com a molt, un 12 % de l'alçada del quadre): de
prop no convencen, ni els ninots de `Persona` ni aquestes.

El guió (durades, textos i ordre) és a temporada2.json; temporada2_munta.py en fa els vídeos.

    ./temporada2.sh                                          # tots els plans i els dos vídeos
    blender -b -P temporada2.py -- --pla anell [--fotograma N]
    ./temporada2_bo.sh                                       # el render bo (--bo): Cycles, 24 fps, a sortida/t2-<pla>/

Intro: draga2, sal, anell, pont, marxa. Final: encallada, apaga, comboi, mercat, veu.
"""
import json
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from intro_comu import *  # noqa: E402,F403
import intro_comu as C  # noqa: E402

PLA = sys.argv[sys.argv.index('--pla') + 1]
GUIO = json.load(open(os.path.join(C.HERE, 'temporada2.json'), encoding='utf-8'))
DUR = next(round(p['dur'] * C.FPS) for v in GUIO.values() for p in v['plans'] if p['id'] == PLA)
BO = '--bo' in sys.argv         # el render bo: Cycles, tots els fotogrames, a sortida/t2-<pla>/ (temporada2_bo.sh)
PAS = 1 if BO else 4            # (a l'esborrany, 1 fotograma de cada 4: 6 per segon)
# (EEVEE no té la llum de rebot de Cycles: cada pla, amb una exposició que deixi veure què hi passa)
EXPOSICIO_BO = {'sal': -0.7, 'anell': 0.7, 'apaga': 0.7, 'encallada': 0.3, 'comboi': 0.3, 'mercat': 0.5, 'veu': 0.6}
EXPOSICIO = {'sal': -0.2, 'pont': 0.2, 'mercat': 1.5, 'veu': 1.6, 'apaga': 1.5, 'comboi': 1.3}.get(PLA, 1.0)

# (i amb l'abast de 10.000 km de `camera`, EEVEE no fa els llums petits: als plans amb gent, més curt)
ABAST = {'pont': 5.0e3, 'mercat': 4.0e4, 'veu': 4.0e4}.get(PLA, 1.0e7)
if BO:
    ABAST = 1.0e7
    EXPOSICIO = EXPOSICIO_BO.get(PLA, 0.0)


# ─── Peces ───────────────────────────────────────────────────────────────────

def escenari(fitxer, pla):
    """Construeix l'escenari d'un hangar (moll.py o hangars.py), sense fer-ne la imatge, i en torna els noms."""
    vell, sys.argv = sys.argv, ['blender', '--', '--pla', pla, '--nomes-mira']
    ns = {'__name__': 'escenari', '__file__': os.path.join(C.HERE, fitxer)}
    try:
        exec(compile(open(ns['__file__'], encoding='utf-8').read(), ns['__file__'], 'exec'), ns)
    except SystemExit:
        pass
    finally:
        sys.argv = vell
    return ns


def estrelles(n=5200, lluny=2.0e5):
    """Les estrelles de cel_espai són més petites que un píxel a mitja mida i no es veuen: aquí, rombes de llum molt
    enfora, de tres brillantors."""
    rnd = random.Random(7)
    for k, (part, mida, f) in enumerate(((0.72, 0.0007, 0.5), (0.23, 0.0009, 1.4), (0.05, 0.0013, 4.0))):
        bm = bmesh.new()
        for _ in range(int(n * part)):
            d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
            u = d.orthogonal().normalized()
            v = d.cross(u)
            s = lluny * mida * rnd.uniform(0.7, 1.2)
            bm.faces.new([bm.verts.new(d * lluny + q * s) for q in (u, v, -u, -v)])
        me = bpy.data.meshes.new(f'estrelles{k}')
        bm.to_mesh(me)
        bm.free()
        m = llum_mat(f'estrelles{k}', ('#cfdcff', '#fff2dc', '#ffffff')[k], f)
        m.cycles.emission_sampling = 'NONE'         # (es veuen, però no fan llum: milers de llums serien molt lents)
        me.materials.append(m)
        o = C._link(bpy.data.objects.new(f'estrelles{k}', me))
        o.visible_shadow = False


def espai(nebulosa='#1c3a52'):
    """L'espai, amb Vesper (l'estrella) de costat, com als plans de la temporada 1."""
    comença(16)
    cel_espai(1.0, nebulosa, 1.0)
    estrelles()
    resplendor(1.0, 9, 0.9)
    estel = Vector((-0.75, 0.55, 0.18)).normalized()
    sol = llum('vesper', (0, 0, 0), 4.5, '#ffc890', 0.02, 'SUN')
    sol.rotation_euler = (-estel).to_track_quat('-Z', 'Y').to_euler()
    # (EEVEE no té rebots: una mica de farciment fred, de l'altra banda)
    far = llum('farcit', (0, 0, 0), 1.1, '#8ab0e0', 0.2, 'SUN')
    far.rotation_euler = Vector((-0.6, 0.7, -0.4)).to_track_quat('-Z', 'Y').to_euler()


def nau(nom, lloc=(0, 0, 0), rot=(0, 0, 0), id_=None, flames=True, pinta=None):
    """Un model del joc a mida real (el morro, cap a +Y). `pinta`: {material: color}, per repintar-lo."""
    pare, peces = model(nom, 1.0, lloc, rot, nom=id_ or nom)
    realista(peces, escala=0.1, brutor=0.45, panell=2, colors={**colors_glb(nom), **{k: col(v) for k, v in (pinta or {}).items()}})
    for k in (pinta or {}):                         # (pintura: gairebé gens de metall)
        for m in bpy.data.materials:
            if m.name.split('.')[0] == k:
                m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.1
    for o in peces:
        if o.name.startswith('flama'):
            o.hide_render = not flames
    return pare, peces


def claus(o, *ks, recte=False):
    """Claus de posició (i gir, en graus): (fotograma, (x, y, z)[, (rx, ry, rz)])."""
    for k in ks:
        o.location = k[1]
        o.keyframe_insert('location', frame=k[0])
        if len(k) > 2:
            o.rotation_euler = [math.radians(a) for a in k[2]]
            o.keyframe_insert('rotation_euler', frame=k[0])
    (lineal if recte else lambda x: suau([x]))(o)


def força(m, *ks):
    """La força d'un material de llum (llum_mat) al llarg del temps: (fotograma, força), a salts."""
    s = next(n for n in m.node_tree.nodes if n.type == 'EMISSION').inputs['Strength']
    for f, v in ks:
        s.default_value = v
        s.keyframe_insert('default_value', frame=f)
    for fc in C._fcurves(m.node_tree.animation_data.action):
        for k in fc.keyframe_points:
            k.interpolation = 'CONSTANT'


def visible(o, *ks):
    for f, v in ks:
        o.hide_render = not v
        o.keyframe_insert('hide_render', frame=f)


def cap_a(p, q):
    """L'angle perquè una persona que és a p miri cap a q."""
    return math.atan2(q[0] - p[0], -(q[1] - p[1]))


TRAMS = 24


def peatge(lloc=(0, 0, 0)):
    """Un peatge de la Kessel, com el del joc (vol/src/fira.ts): l'anell de 70 m i les dues torres, amb el corredor al
    llarg de Y. Torna els materials dels trams de llum (per encendre'ls un per un), els llums de les torres i el vel."""
    pare = C._buit('peatge', lloc)
    GRANAT = panells('granat', '#6e1f2a', '#581822', 5, '#1a080c', (0.4, 0.7), 0.5, 0.5)
    FOSC = panells('fosc', '#2a1a20', '#221418', 6, '#0c0608', (0.5, 0.8), 0.5, 0.5)
    tor('anell', (0, 0, 0), 70, 5, GRANAT, rot=(math.pi / 2, 0, 0), pare=pare)
    trams = []
    for k in range(TRAMS):
        m = llum_mat(f'tram{k}', '#ff3a30', 0.0)
        a0 = math.pi / 2 - 2 * math.pi * k / TRAMS
        for j in range(3):
            a, b = (a0 - 2 * math.pi * (j + e) / (TRAMS * 3.3) for e in (0, 1))
            cilindre(f'tram{k}_{j}', (math.cos(a) * 63, 0, math.sin(a) * 63), (math.cos(b) * 63, 0, math.sin(b) * 63), 1.4, m, 8, pare=pare)
        trams.append(m)
    caps = llum_mat('caps', '#ff3b3b', 0.0)
    for s in (-1, 1):
        caixa(f'torre{s}', (s * 86, 0, 0), (18, 18, 190), FOSC, 0.6, pare=pare)
        esfera(f'logo{s}', (s * 86, 0, 104), 11, GRANAT, segs=4, pare=pare)
        esfera(f'cap{s}', (s * 86, 0, 119), 4, caps, segs=16, pare=pare)
        for z in (-1, 1):
            cilindre(f'tirant{s}{z}', (s * 86, 0, z * 90), (s * 49, 0, z * 49), 1.4, FOSC, 8, pare=pare)
        rotul(f'kessel{s}', 'KESSEL', (s * 86, -9.3, -10), 11, mat(f'lletra{s}', '#e8d8d0', 0.6), rot=(math.pi / 2, math.pi / 2, 0)).parent = pare
    vel = caixa('vel', (0, 0, 0), (118, 0.4, 2.2), llum_mat('vel_m', '#ff4a4a', 5), pare=pare)
    return trams, caps, vel


def funcio(fitxer, nom):
    """Una funció d'un altre pla (que no es pot importar: en fer-ho, en construiria l'escena)."""
    import ast
    text = open(os.path.join(C.HERE, fitxer), encoding='utf-8').read()
    f = next(n for n in ast.parse(text).body if isinstance(n, ast.FunctionDef) and n.name == nom)
    exec(compile(ast.Module([f], []), fitxer, 'exec'), globals())
    return globals()[nom]


def amaga(cos, *ks):
    """Quan es veu una persona (Cos): (fotograma, es veu)."""
    for o in [cos.malla] + list(cos.arm.children_recursive):
        if o.type == 'MESH':
            visible(o, *ks)


def vaixell(L, lloc, gir, inclinat):
    """Un vaixell de càrrega vell, encallat: el buc (seccions de popa a proa), la coberta enfonsada, la bodega oberta, el
    castell de popa amb ponts i xemeneia, un pal trencat i la sal que li puja pels costats."""
    BUC = brut('vx_buc', '#7a4630', '#3a241c', 0.35, (0.6, 0.9), 0.3, 0.3)
    OBRA = brut('vx_obra', '#5a2a20', '#2e1a16', 0.5, (0.7, 0.95), 0.2, 0.3)
    BLANC = brut('vx_blanc', '#cfc8ba', '#8a6a52', 0.6, (0.5, 0.85), 0.1, 0.2)
    NEGRE = mat('vx_negre', '#14110f', 0.9)
    pare = C._buit('vaixell', lloc)
    pare.rotation_euler = (math.radians(-3), math.radians(inclinat), math.radians(gir))
    B, H = L * 0.075, L * 0.1                     # mitja mànega i puntal
    secs = []                                      # (y, mitja mànega a coberta, al fons, alçada de la quilla, de la coberta)
    for k in range(21):
        u = k / 20
        proa, popa = max(0, (u - 0.72) / 0.28), max(0, (0.12 - u) / 0.12)
        secs.append(((u - 0.5) * L, B * (1 - proa ** 2.2) * (1 - 0.25 * popa), B * 0.82 * (1 - proa ** 1.3) * (1 - 0.7 * popa),
                     H * 0.25 * popa + H * 0.1 * proa, H * (1 + 0.28 * proa ** 2 + 0.08 * popa)))
    bm = bmesh.new()
    files = []
    for y, b, q, z0, z1 in secs:
        pts = [(-b, z1), (-b * 0.99, z0 + (z1 - z0) * 0.5), (-(q * 0.6 + b * 0.4), z0 + (z1 - z0) * 0.18), (-q * 0.6, z0), (q * 0.6, z0), (q * 0.6 + b * 0.4, z0 + (z1 - z0) * 0.18), (b * 0.99, z0 + (z1 - z0) * 0.5), (b, z1)]
        files.append([bm.verts.new((x, y, z)) for x, z in pts])
    for a, b in zip(files, files[1:]):
        for i in range(7):
            f = bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
            f.material_index = 1 if 2 <= i <= 4 else 0
    bm.faces.new(files[0])
    # La coberta, una mica per sota de la borda.
    cob = [[bm.verts.new((s * b * 0.97, y, z1 - H * 0.12)) for s in (-1, 1)] for y, b, q, z0, z1 in secs]
    for a, b in zip(cob, cob[1:]):
        bm.faces.new((a[0], a[1], b[1], b[0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('vx_buc')
    bm.to_mesh(me)
    bm.free()
    o = C._link(bpy.data.objects.new('vx_buc', me))
    o.parent = pare
    for m in (BUC, OBRA):
        me.materials.append(m)
    z = H * 0.88
    for k in range(3):                              # les escotilles, una d'oberta
        caixa(f'vx_esc{k}', (0, L * (-0.08 + k * 0.14), z + H * 0.06), (B * 1.2, L * 0.1, H * 0.12), NEGRE if k == 1 else OBRA, 0.02, pare=pare)
    for k, (w, d, h) in enumerate(((1.7, 0.15, 0.3), (1.45, 0.12, 0.26), (1.75, 0.07, 0.22))):      # el castell de popa
        zk = z + H * (0.0 + sum((0.3, 0.26, 0.22)[:k]))
        caixa(f'vx_cast{k}', (0, -L * 0.36, zk + H * h / 2), (B * w, L * d, H * h), BLANC, 0.03, pare=pare)
        for j in range(7 - k):
            caixa(f'vx_fin{k}{j}', ((j - (6 - k) / 2) * B * 0.22, -L * (0.36 - d / 2) + 0.02, zk + H * h * 0.6), (B * 0.12, 0.06, H * 0.08), NEGRE, pare=pare)
    cilindre('vx_xem', (0, -L * 0.4, z + H * 0.75), (0, -L * 0.415, z + H * 1.35), B * 0.24, OBRA, 20, pare=pare)
    cilindre('vx_pal', (0, L * 0.06, z), (0, L * 0.062, z + H * 1.5), L * 0.006, BUC, 10, pare=pare)
    cilindre('vx_puntal', (0, L * 0.062, z + H * 0.4), (B * 0.9, L * 0.2, z + H * 1.0), L * 0.004, BUC, 8, pare=pare)
    cilindre('vx_pal2', (0, L * 0.28, z), (B * 0.3, L * 0.27, z + H * 0.9), L * 0.005, BUC, 10, pare=pare)
    for k, (y, b, q, z0, z1) in enumerate(secs[1:17]):     # la borda (candelers i passamà)
        for s in (-1, 1):
            cilindre(f'vx_cand{k}{s}', (s * b, y, z1), (s * b, y, z1 + H * 0.12), 0.05, BLANC, 6, pare=pare)
    return pare


def càmera(lens, *ks, talls=()):
    """La càmera: (fotograma, on és, on mira). Dues claus seguides fan un tall."""
    c = camera(lens)
    c.data.clip_end = ABAST
    for f, p, q in ks:
        mira(c, p, q, f)
    for fc in C._fcurves(c.animation_data.action):
        for k in fc.keyframe_points:
            k.interpolation = 'LINEAR' if len(ks) > 2 else 'BEZIER'
            if any(b == a + 1 and round(k.co.x) == a for a, b in zip([x[0] for x in ks], [x[0] for x in ks][1:])):
                k.interpolation = 'CONSTANT'        # (el tall, sense fotogrames entremig: el desenfocament no l'ha de veure)
    return c


# ─── La intro ────────────────────────────────────────────────────────────────

if PLA == 'draga2':
    # La Draga, amb pedaços, passa pel costat de la càmera cap a Aqua, amb guardes a banda i banda.
    espai()
    planeta('aqua', (2600, 15000, -2600), 4300, 'aqua', 'aqua-relleu', '#e8f0ff', 0.8, rot=(0.3, 0.2, 1.0))
    dr, _ = nau('draga')
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    tocs = []
    for i in range(24):                            # (cada pedaç, ajagut damunt del buc: on el toca un raig de fora a dins)
        random.seed(i)
        a, y = random.uniform(1.9, 4.2), random.uniform(-200, 180)
        u = Vector((math.cos(a), 0, math.sin(a)))
        toca, on, n, _, o, _ = C.scene.ray_cast(deps, u * 300 + Vector((0, y, 0)), -u)
        if toca and abs(n.dot(u)) > 0.75 and o.name.startswith(('buc', 'faixa')):
            tocs.append((i, on, n if n.dot(u) > 0 else -n))
    for i, on, n in tocs:
        random.seed(100 + i)
        c = caixa(f'pedaç{i}', (0, 0, 0), (1.6, random.uniform(14, 34), random.uniform(10, 22)), mat(f'pedaç{i}', random.choice(('#8a4a32', '#6a6e70', '#b08a2a')), 0.8, 0.3), pare=dr)
        c.location = on
        c.rotation_euler = n.to_track_quat('X', 'Z').to_euler()
    claus(dr, (1, (0, -330, 0)), (DUR, (0, 380, 0)), recte=True)
    for i, (x, y, z) in enumerate(((-175, 40, -20), (-190, -30, 15), (-165, 150, 30), (150, 260, 50))):
        g, _ = nau('guarda_martell', id_=f'g{i}')
        g.scale = (1.8,) * 3
        claus(g, (1, (x, y - 330, z)), (DUR, (x, y + 420, z)), recte=True)
    càmera(24, (1, (-330, -120, -70), (40, 260, 0)), (DUR, (-310, -60, -80), (300, 1500, -160)))

elif PLA == 'sal':
    # El port d'Aqua des del fons del mar sec: el vaixell encallat a primer terme, les grues, i una Mula que s'enlaira.
    ns = escenari('hangars.py', 'aqua')
    m = ns['model_mida']('mula', 15, (-3, 6, 0), (0, 0, math.radians(20)))
    claus(m, (1, (-3, 6, 2.6), (0, 0, 20)), (50, (-3, 6, 3.4), (0, 0, 20)), (110, (-2, 22, 24), (6, 0, 40)), (DUR, (-30, 70, 34), (10, 0, 48)))
    # El vaixell de primer terme, ben fet (els dels hangars són per veure de lluny), en lloc del primer.
    for o in list(bpy.data.objects):
        if o.name in ('buc0', 'buc_ref0', 'coberta0', 'timo0', 'pal0'):
            bpy.data.objects.remove(o, do_unlink=True)
    vaixell(62, (46, 112, -16.2), 52, 9)
    sal = bpy.data.materials['sal']
    for i in range(16):                            # la sal que s'hi ha anat acumulant
        random.seed(i)
        a = random.uniform(-30, 30)
        esfera(f'munt{i}', (46 - math.sin(math.radians(52)) * a + random.uniform(-5, 5), 112 + math.cos(math.radians(52)) * a + random.uniform(-5, 5), -14.6),
               random.uniform(3, 6), sal, escala=(1.5, 1.2, 0.32), segs=24)
    càmera(34, (1, (138, 226, 2), (30, 72, -3)), (DUR, (106, 206, -5), (18, 62, -1)))

elif PLA in ('anell', 'apaga'):
    # El mateix pla dos cops: a la intro, l'anell s'encén i una Mula s'ha de parar; al final, s'apaga i hi passen totes.
    espai('#2a1e3a')
    planeta('terra2', (2300, 6800, -900), 1900, 'terra2', 'terra2-relleu', '#9ad0ff', 1.2, rot=(0.3, 0.4, 1.4))
    trams, caps, vel = peatge()
    pl = llum('anell_llum', (0, -20, 0), 0, '#ff4a3a', 40)
    encén = PLA == 'anell'
    f0, cada = (26, 3.2) if encén else (24, 3.6)
    for k, m in enumerate(trams):
        f = round(f0 + k * cada)
        força(m, (1, 0.0 if encén else 9.0), (f, 9.0 if encén else 0.0))
    fi = round(f0 + TRAMS * cada)
    força(caps, (1, 0 if encén else 30), (fi, 30 if encén else 0))
    for f, e in ((1, 0 if encén else 3e6), (f0, 0 if encén else 3e6), (fi, 3e6 if encén else 0)):
        pl.data.energy = e
        pl.data.keyframe_insert('energy', frame=f)
    visible(vel, (1, not encén), (fi if encén else f0, encén))
    for j, f in enumerate(range(1, DUR + 24, 24)):     # l'escàner, amunt i avall
        vel.location = (0, 0, 44 if j % 2 else -44)
        vel.keyframe_insert('location', frame=f)
    for i, (p, q) in enumerate((((-34, -250, 22), (-320, 420, 160)), ((128, -150, 34), (420, 380, 190)))):
        g, _ = nau('guarda_martell', id_=f'g{i}')
        g.scale = (2.6,) * 3
        if encén:
            claus(g, (1, p, (0, 0, 25 - 60 * i)), (DUR, (p[0] + 5, p[1] + 14, p[2] - 4), (0, 0, 12 - 40 * i)))
        else:
            claus(g, (1, p, (0, 0, 12 - 40 * i)), (34 + 22 * i, p, (0, 0, 20 - 50 * i)), (DUR - 20, q, (8, 0, 35 - 80 * i)))
    if encén:
        m, _ = nau('mula')
        m.scale = (2.4,) * 3
        claus(m, (1, (70, -560, -26), (0, 0, 8)), (88, (44, -330, -24), (0, 0, 8)), (150, (12, -110, -6), (0, 0, 5)), (DUR, (11, -98, -5), (0, 0, 5)))
    else:
        for i, (nom, x, z, d) in enumerate((('mula', 12, -8, 0), ('bessona', -18, 14, 26), ('mula', 4, 18, 58))):
            m, _ = nau(nom, id_=f'passa{i}')
            m.scale = (2.4,) * 3
            claus(m, (1, (x + 60, -700, z - 20), (0, 0, 4)), (40 + d, (x + 40, -300, z - 10), (0, 0, 6)), (DUR + d, (x - 20, 420, z), (0, 0, 3)))
    càmera(28, (1, (150, -390, -46), (6, 0, 12)), (DUR, (112, -330, -34), (4, 0, 8)))

elif PLA == 'pont':
    # Moll 7, sempre de lluny: la pilot arriba caminant i l'Iri li ensenya la Cantimplora; tall, des de terra i a
    # contrallum: la pilot hi va, i l'Iri i la Vet s'ho miren.
    import persones as P
    ns = escenari('moll.py', 'hangar')
    bpy.data.objects['carro'].hide_render = True         # (tapava la gent al segon tall)
    bpy.data.objects['pols'].hide_render = True          # (la pols a EEVEE és cara i fa soroll)
    for k in ('pi_', 'pv', 'pp'):
        ns[k].arrel.location = (0, 500, 0)
    llum('farcit2', (2, 30, 14), 9000, '#ffe0c0', 14, 'AREA', mira=(-3, 46, 0))
    TALL = 157
    IRI, VET, PARA, NAU = (-3.9, 42.6), (-2.3, 42.2), (-0.4, 44.6), (-14, 56, 6)
    ci = P.Cos('iri', IRI, cap_a(IRI, PARA))
    cv = P.Cos('vet', VET, cap_a(VET, PARA))
    cp = P.Cos('pilot', PARA, cap_a(PARA, (-2.6, 43.4)))      # (ve de la dreta, de costat a la càmera: se la veu caminar)
    cp.fes(-40, [('f_walk_self-assured_xy', 1, 37, 4), ('f_walk_stop_xy', 1, 54), ('f_hold_bag_idle_01', 40, 260)], camina=True)
    cp.posa_a_terra()
    ci.fes(1, [('f_gestic_talk_neutral_02', 1, 80), ('f_gestic_listen_accept_02', 5, 50), ('f_gestic_presentation_left_01', 1, 170), ('f_gestic_listen_neutral_01', 40, 120)])
    cv.fes(1, [('f_gestic_listen_neutral_01', 300, 400), ('f_gestic_listen_accept_02', 5, 64), ('f_gestic_listen_neutral_01', 420, 600)])
    ci.posa_a_terra(1)
    cv.posa_a_terra(1)
    ci.mira([(1, cv), (46, cp), (124, NAU), (150, cp), (176, (-9, 53, 1.5))])
    cv.mira([(1, ci), (54, cp), (130, NAU), (180, (-9, 53, 1.5))])
    cp.mira([(70, ci), (128, NAU)], gira=14)
    cp2 = P.Cos('pilot', (-2.6, 46.6), cap_a((-2.6, 46.6), (-9.5, 53.5)))
    cp2.fes(TALL - 8, [('f_walk_self-assured_xy', 1, 37, 5)], camina=True)
    cp2.posa_a_terra(TALL)
    complements = funcio('moll.py', 'complements')
    complements(ci, cv, cp)
    amaga(cp, (1, True), (TALL, False))
    amaga(cp2, (1, False), (TALL, True))
    càmera(26, (1, (-9, 17, 5.6), (-2, 54, 3.4)), (TALL - 1, (-8, 20, 4.8), (-3.5, 54, 3.6)), (TALL, (13, 25, 1.5), (-9, 56, 5.2)), (DUR, (12, 26.5, 1.4), (-10, 56, 6.0)))

elif PLA == 'marxa':
    # La Cantimplora, amb la Bessona a sobre, passa per damunt de la càmera i se'n va; lluny, l'anell vermell s'encén.
    espai()
    planeta('terra2', (-6200, 6400, -3900), 5000, 'terra2', 'terra2-relleu', '#9ad0ff', 1.4, rot=(0.3, 0.4, 1.4))
    planeta('aqua', (5200, 26000, 2600), 1300, 'aqua', 'aqua-relleu', '#e8f0ff', 0.8)
    cant, _ = nau('cantimplora')
    bes, _ = nau('bessona', (0, -1, 11.6), flames=False)
    bes.parent = cant
    claus(cant, (1, (-4, -62, 21), (0, 0, 0)), (80, (-6, 45, 15), (0, -4, 0)), (DUR, (-16, 270, 22), (0, 0, 2)))
    trams, caps, vel = peatge((300, 2100, 110))
    for k, m in enumerate(trams):
        força(m, (1, 0), (84 + k, 22))
    força(caps, (1, 0), (84, 60))
    visible(vel, (1, False))
    càmera(28, (1, (13, -30, -3), (2, 60, 16)), (DUR, (12, -22, 0), (50, 600, 32)))

# ─── El final ────────────────────────────────────────────────────────────────

elif PLA == 'encallada':
    # La Draga damunt d'Aqua, lligada al capçal: estira dos cops, se li apaguen els llums i queda penjada de costat.
    espai()
    planeta('aqua', (500, 900, -6900), 5600, 'aqua', 'aqua-relleu', '#e8f0ff', 0.9, rot=(0.6, 0.2, 2.0))
    dr, peces = nau('draga')
    claus(dr, (1, (0, -30, 0), (0, 0, 0)), (26, (0, 26, 8), (3, 0, 0)), (38, (0, 6, 0), (-2, 2, 0)), (62, (0, 34, 8), (4, 0, 0)), (76, (0, 4, -4), (-5, 5, 0)), (DUR, (0, -30, -46), (-17, 15, 3)))
    for o in peces:
        if o.name.startswith('flama'):
            visible(o, (1, True), (78, False), (84, True), (90, False))
    vist = set()
    for o in peces:
        for m in (o.data.materials if o.type == 'MESH' else ()):
            if not m or m.name in vist or not m.use_nodes:
                continue
            vist.add(m.name)
            for n in m.node_tree.nodes:
                s = n.inputs.get('Emission Strength') if n.type == 'BSDF_PRINCIPLED' else n.inputs.get('Strength') if n.type == 'EMISSION' else None
                if s is None:
                    continue
                if s.is_linked:          # (la força ve d'un altre node: es posa a mà, la del seu valor més alt)
                    m.node_tree.links.remove(s.links[0])
                    s.default_value = max(s.default_value, 3.0)
                if s.default_value <= 0:
                    continue
                v = s.default_value
                for f, q in ((1, v), (77, v), (81, 0.02 * v), (88, 0.8 * v), (93, 0.01 * v)):
                    s.default_value = q
                    s.keyframe_insert('default_value', frame=f)
                base = n.inputs.get('Base Color')       # (apagats, que el sol no els faci semblar encesos)
                if base and not m.name.startswith('aire'):
                    if base.is_linked:
                        m.node_tree.links.remove(base.links[0])
                    clar = colors_glb('draga').get(m.name.split('.')[0], (0.5, 0.2, 0.15, 1))
                    for f, q in ((80, 1.0), (81, 0.04), (88, 1.0), (93, 0.04)):
                        base.default_value = (*(c * q for c in clar[:3]), 1.0)
                        base.keyframe_insert('default_value', frame=f)
    # El cable: de la panxa fins a la sal.
    CABLE = mat('cable', '#7c8288', 0.45, 0.7)
    for x in (-9, 9):
        c = cilindre(f'cable{x}', (0, 0, 0), (0, 0, -1), 1.5, CABLE, 10)
        for f in range(1, DUR + 1, PAS):
            C.scene.frame_set(f)
            a = dr.matrix_world @ Vector((x, 120, -34))
            b = Vector((x + 130, 330, -1360))
            c.location = (a + b) / 2        # (el cilindre té l'origen al mig)
            c.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler()
            c.scale = (1, 1, (b - a).length)
            for q in ('location', 'rotation_euler', 'scale'):
                c.keyframe_insert(q, frame=f)
    for i, (p, q) in enumerate((((-210, 160, 60), (-700, 900, 420)), ((190, 60, 90), (380, 1100, 520)))):
        g, _ = nau('guarda_martell', id_=f'g{i}')
        g.scale = (2,) * 3
        claus(g, (1, p, (0, 0, 0)), (96 + 10 * i, p, (0, 0, 10)), (DUR + 10, q, (10, 0, 30 - 50 * i)))
    càmera(26, (1, (-640, -330, 130), (20, 60, -60)), (DUR, (-720, -300, 210), (30, 80, -150)))

elif PLA == 'comboi':
    # El comboi per la ruta franca: la Bessona al davant, la Cantimplora, el Rorqual amb el tren, el Tresorer i la Mula;
    # al costat, el far del Cementiri encès. Darrere, Aqua.
    espai('#1c4a52')
    planeta('aqua', (-2600, -9000, -700), 2700, 'aqua', 'aqua-relleu', '#e8f0ff', 0.9, rot=(0.2, 0.1, 2.4))
    farn, _ = nau('far', (230, 120, -30), (0, 0, math.radians(200)))
    esfera('far_llum', (230, 120, 62), 7, llum_mat('far_m', '#ffe6a0', 12))
    llum('far_punt', (210, 120, 62), 4.0e6, '#ffe0a0', 10)
    V = 250
    def passa(nom, x, y, z, id_=None, v=V, pinta=None):
        n, _ = nau(nom, id_=id_, pinta=pinta)
        claus(n, (1, (x, y, z)), (DUR, (x, y + v, z)), recte=True)
        return n
    passa('bessona', -26, 175, 12, v=V + 40)
    passa('cantimplora', 12, 112, 0)
    passa('rorqual', -34, 62, 16)
    for k in range(8):
        y = 62 - 17.7 - 12 - k * 18
        passa('contenidor', -34 + 5 * math.sin(k * 0.6), y, 14 - 0.5 * k, f'cont{k}')
        cilindre(f'lligam{k}', (0, 6, 0), (0, 13, 0), 0.25, mat('lligam', '#8a8a8a', 0.4, 0.8), 6, pare=bpy.data.objects[f'cont{k}'])
    # (la Vet l'ha repintat: crema i corall, i sense el rètol de la Kessel)
    tres = passa('tresorer', 58, 0, -6, pinta={'tresorer_pell': '#d2c6ac', 'tresorer_pell_fosc': '#b8573c'})
    for o in tres.children_recursive:
        logo = [i for i, m in enumerate(o.data.materials) if m and m.name.startswith('tresorer_logo')] if o.type == 'MESH' else []
        if logo:
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in logo], context='FACES')
            bm.to_mesh(o.data)
            bm.free()
    passa('mula', 24, 40, 30)
    càmera(28, (1, (-104, 262, -14), (4, 90, 4)), (DUR, (-92, 322, -16), (8, 230, 4)))

elif PLA == 'mercat':
    # La Fira de dia, des de dalt i de lluny: la pilot travessa el mercat; la Vet tracta amb la Juana a la parada de la
    # sal, i l'Iri parla amb la Bru. Gent que passa.
    import persones as P
    ns = escenari('hangars.py', 'fira')
    estrelles(lluny=1.6e4)
    llum('farcit2', (22, -14, 12), 9000, '#ffd8b0', 12, 'AREA', mira=(25, 4, 1))
    ns['model_mida']('bessona', 12, (-3, 6, 0), (0, 0, math.radians(200)))
    for i, (x, y) in enumerate(((18.6, 2.4), (19.2, 2.5), (21.4, 2.4))):
        caixa(f'ferro{i}', (x, y, 1.16), (0.5, 0.4, 0.32), ns['ROVELL'], 0.02, rot=(0, 0, 0.2 * i))
    VET, JUANA, IRI, BRU = (20.2, 0.9), (20.4, 3.6), (26.6, -2.2), (28.2, -1.6)

    def quiet(qui, lloc, cap, anims, mirades=()):
        c = P.Cos(qui, lloc, cap_a(lloc, cap))
        c.fes(1, anims)
        c.posa_a_terra(1)
        if mirades:
            c.mira(list(mirades))
        return c

    def passeja(qui, lloc, cap, anim, cicle, voltes):
        c = P.Cos(qui, lloc, cap_a(lloc, cap))
        c.fes(1, [(anim, 1, cicle, voltes)], camina=True)
        c.posa_a_terra(1)
        return c

    cv = quiet('vet', VET, JUANA, [('f_gestic_talk_neutral_02', 1, 150), ('f_gestic_listen_accept_02', 5, 64), ('f_gestic_listen_neutral_01', 40, 200)])
    cj = quiet('juana', JUANA, VET, [('f_gestic_listen_neutral_01', 300, 400), ('f_gestic_presentation_right_01', 1, 230)])
    ci = quiet('iri', IRI, BRU, [('f_gestic_listen_neutral_02', 1, 320)])
    cb = quiet('bru', BRU, IRI, [('f_gestic_talk_neutral_01', 1, 320)])
    cp = passeja('pilot', (8.5, -4.5), (20, -3.2), 'f_walk_self-assured_xy', 37, 9)
    ci.mira([(1, cb), (100, cp), (160, cb)])
    funcio('moll.py', 'complements')(ci, cv, cp)
    passeja('fira1', (40, 1.5), (26, 6.6), 'f_walk_stroll_01_xy', 43, 8)
    passeja('fira2', (24, 7.2), (40, 6.6), 'm_walk_neutral_01_xy', 37, 9)
    passeja('fira3', (41, 14.5), (24, 15), 'm_walk_stroll_01_xy', 48, 7)
    quiet('fira4', (34.4, 5.6), (34, 9), [('m_gestic_listen_neutral_01', 1, 320)])
    quiet('pilot2', (45, -1.4), (46, 3), [('f_gestic_talk_neutral_01', 300, 620)])
    càmera(24, (1, (9, -26, 10.0), (13, 5, 1.6)), (DUR, (12, -24, 8.0), (15, 5, 2.0)))        # (a l'esquerra, la Bessona)

elif PLA == 'veu':
    # De nit, a la vora de la coberta: dues siluetes petites assegudes en caixes, la ràdio que fa pampallugues i Hèlix.
    import persones as P
    ns = escenari('hangars.py', 'fira')
    estrelles(lluny=1.6e4)
    for o in C.scene.objects:
        if o.type == 'LIGHT':
            o.data.energy *= 0.22
    for m in bpy.data.materials:
        if m.name.startswith(('g0', 'g1', 'g2', 'g3', 'g4')) and m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == 'EMISSION':
                    n.inputs['Strength'].default_value = 2.5
    HELIX = (700, 9000, 1500)
    planeta('helix', HELIX, 1650, 'helix', None, '#ffd8a0', 1.2, rot=(0.25, 0.1, 0.4))
    IRI, VET, RADIO = (-21.3, 41.6), (-18.9, 41.5), (-20.1, 41.9)
    CAIXA = ns['ROVELL']
    for k, (x, y) in enumerate((IRI, VET)):
        caixa(f'seient{k}', (x, y, 0.24), (0.8, 0.62, 0.48), CAIXA, 0.02)
    caixa('bidó', (*RADIO, 0.36), (0.7, 0.5, 0.72), CAIXA, 0.02)
    caixa('radio', (*RADIO, 0.89), (0.5, 0.22, 0.34), mat('radio_m', '#4a3a2a', 0.5), 0.02)
    cilindre('radio_antena', (RADIO[0] + 0.18, RADIO[1], 1.05), (RADIO[0] + 0.5, RADIO[1] + 0.05, 2.1), 0.014, mat('antena', '#c8c8c8', 0.3, 1.0), 6)
    lm = llum_mat('radio_llum', '#7ef0d0', 0)
    caixa('radio_dial', (RADIO[0], RADIO[1] - 0.12, 0.93), (0.4, 0.02, 0.16), lm)
    pl = llum('radio_punt', (RADIO[0], RADIO[1] - 0.6, 1.1), 0, '#7ef0d0', 0.2)
    f, on, ks = 22, True, [(1, 0.3)]
    random.seed(4)
    while f < DUR:                       # la veu, entretallada
        ks.append((f, 14 if on else 0.6))
        f += random.choice((5, 9, 14)) if on else random.choice((4, 6))
        on = not on
    força(lm, *ks)
    for f, v in ks:
        pl.data.energy = v * 4
        pl.data.keyframe_insert('energy', frame=f)
    ci = P.Cos('iri', IRI, cap_a(IRI, (-20.6, 60)))
    cv = P.Cos('vet', VET, cap_a(VET, (-20.2, 60)))
    ci.fes(1, [('f_sit_chair_idle_neutral_01', 100, 420)])
    cv.fes(1, [('f_sit_chair_idle_neutral_02', 200, 520)])
    ci.posa_a_terra(1)
    cv.posa_a_terra(1)
    radio = (*RADIO, 0.9)
    ci.mira([(1, (-30, 80, 2)), (32, radio), (112, HELIX)])
    cv.mira([(1, (-5, 80, 2)), (26, radio), (84, ci), (128, HELIX)])
    funcio('moll.py', 'complements')(ci, cv)
    llum('contra', (-14.5, 44.5, 4), 900, '#ffb27a', 3, 'AREA', mira=(-20, 41, 0.9))     # (la llum d'Hèlix)
    llum('contra2', (-26, 43.5, 4), 350, '#9ab8e8', 3, 'AREA', mira=(-20, 41, 0.9))
    llum('esquena', (-20, 30, 6), 260, '#8aa0d0', 4, 'AREA', mira=(-20, 41, 0.6))
    càmera(40, (1, (-20.6, 23.5, 2.3), (-19.6, 42, 2.5)), (DUR, (-20.8, 20.5, 2.0), (-19.2, 42, 3.4)))

else:
    raise SystemExit(f'pla desconegut: {PLA}')

# ─── El render ────────────────────────────────────────────────────────

s = C.scene
s.view_settings.exposure = EXPOSICIO
s.render.resolution_x, s.render.resolution_y = 1280, 536
s.frame_start, s.frame_end, s.frame_step = 1, DUR, PAS
if BO:
    s.render.engine = 'CYCLES'
    s.cycles.samples = 24 if C.PROVA else 128 if PLA in ('sal', 'pont', 'mercat', 'veu') else 96
    s.render.resolution_percentage = 100
    s.render.use_motion_blur = True
    s.render.motion_blur_shutter = 0.4
    s.render.motion_blur_position = 'START'         # (no barreja els dos costats d'un tall)
    s.render.use_persistent_data = True
    s.render.use_overwrite = '--continua' not in sys.argv
    d = os.path.join(C.OUT, f't2-{PLA}')
else:
    s.render.engine = 'BLENDER_EEVEE'
    s.eevee.taa_render_samples = 16
    s.render.use_motion_blur = False
    s.render.resolution_percentage = 50
    d = os.path.join(C.OUT, 'esborrany', f't2-{PLA}')
os.makedirs(d, exist_ok=True)
if C.NOMES is not None:
    s.frame_set(C.NOMES)
    s.render.filepath = os.path.join(d, f'prova_{C.NOMES:04d}.png')
    bpy.ops.render.render(write_still=True)
else:
    for f in os.listdir(d):
        if f[:4].isdigit() and s.render.use_overwrite:
            os.remove(os.path.join(d, f))
    s.render.filepath = os.path.join(d, '')
    bpy.ops.render.render(animation=True)
print('FET ->', d)
