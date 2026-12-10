"""
Persones de debò per a la intro (en lloc dels ninots de `Persona`, a intro_comu.py): models de Microsoft Rocketbox
(MIT; vegeu persones/LLICENCIA.md) amb esquelet, pell que es deforma i animacions de captura de moviment. Els fitxers
són a persones/cache/, que fa `python3 intro/blender/persones/prepara.py` (els descarrega i repinta la roba).

Una `Cos` és una persona que fa una seqüència de trossos d'animació, cosits fotograma a fotograma (`fes`): cada tros
comença on i cap on mirava el cos en acabar l'anterior (un caminar avança passa a passa), amb una fosa curta entre
un i l'altre. A sobre, pot girar el cap, el coll i una mica el tronc cap a un punt o cap a una altra persona (`mira`).

Com es passa una animació al model: cada fitxer d'animació té l'esquelet en repòs d'una manera (i el moviment de
l'arrel a l'objecte), i el model, d'una altra. Per això no es copien les corbes: de cada fitxer es calcula, os per
os, cap on apunta al món (recorrent la cadena d'ossos amb el seu propi repòs), i al model es posa cada os perquè hi
apunti igual (recorrent-la amb el repòs del model). La pelvis, a més, on és.

    c = Cos('vet', (x, y), yaw)              # yaw: 0 = mira cap a -Y, com els ninots
    c.fes(1, [('f_gestic_listen_accept_02', 5, 64), ('f_idle_dust_01', 5, 140)])
    c.posa_a_terra(1)
    c.mira([(1, altra), (100, (x, y, z))])
"""
import math
import os

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

import intro_comu as C

CACHE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'persones', 'cache')
VEL = 30 / C.FPS          # les animacions són a 30 fps; la intro, a 24: cada fotograma de la intro n'avança 1,25
_ACCIONS = {}
TRONC = {'Bip01 Spine1': 0.1, 'Bip01 Spine2': 0.12, 'Bip01 Neck': 0.3, 'Bip01 Head': 0.48}   # com es reparteix un gir del cap


def _importa(path):
    fps = C.scene.render.fps, C.scene.render.fps_base
    abans = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    C.scene.render.fps, C.scene.render.fps_base = fps
    return set(bpy.data.objects) - abans


def _ossos(arm):
    """Els ossos de l'esquelet, cada pare abans que els fills: [(nom, pare, repòs a l'espai de l'esquelet)]."""
    out, fets = [], set()
    pendents = list(arm.data.bones)
    while pendents:
        for b in list(pendents):
            if b.parent is None or b.parent.name in fets:
                out.append((b.name, b.parent.name if b.parent else None, b.matrix_local.copy()))
                fets.add(b.name)
                pendents.remove(b)
    return out


def _rot(M):
    return M.to_3x3().normalized().to_quaternion()


def _val(fcs, t, defecte):
    return [fcs[i].evaluate(t) if (fcs and i < len(fcs) and fcs[i] is not None) else defecte[i] for i in range(len(defecte))]


def _accio(nom):
    """Una animació (de persones/cache/anim/<nom>.fbx): les corbes de cada os i de l'objecte, i l'esquelet en repòs."""
    if nom in _ACCIONS:
        return _ACCIONS[nom]
    fitxer = os.path.join(CACHE, 'anim', nom + ('' if nom.endswith(('_xy', '_static')) else '_static') + '.fbx')
    nous = _importa(fitxer)
    arm = next(o for o in nous if o.type == 'ARMATURE')
    a = arm.animation_data.action
    corbes, obj = {}, {}
    for fc in C._fcurves(a):
        if fc.data_path.startswith('pose.bones["'):
            os_ = fc.data_path.split('"')[1]
            prop = fc.data_path.rsplit('.', 1)[1]
            corbes.setdefault((os_, prop), {})[fc.array_index] = fc
        else:
            obj.setdefault(fc.data_path, {})[fc.array_index] = fc
    d = {k: [v.get(i) for i in range(max(v) + 1)] for k, v in corbes.items()}
    d['_rang'] = tuple(a.frame_range)
    d['_obj'] = {k: [v.get(i) for i in range(max(v) + 1)] for k, v in obj.items()}
    d['_obj_def'] = (arm.location.copy(), arm.rotation_euler.copy(), arm.scale.copy(), arm.rotation_mode)
    d['_ossos'] = _ossos(arm)
    d['_rest_inv'] = {n: r.inverted() for n, p, r in d['_ossos']}
    a.use_fake_user = True                      # (les corbes en depenen)
    for o in nous:
        bpy.data.objects.remove(o, do_unlink=True)
    # Cap on és «endavant» per a la pelvis: el perpendicular a la línia dels malucs (al primer fotograma).
    W = _mon(d, d['_rang'][0])
    dreta = W['Bip01 R Thigh'].translation - W['Bip01 L Thigh'].translation
    dreta.z = 0
    endavant = Vector((0, 0, 1)).cross(dreta).normalized()
    d['_endavant'] = (W['Bip01 Pelvis'].to_3x3().inverted() @ endavant).normalized()
    _ACCIONS[nom] = d
    return d


def _mon(acc, t):
    """{os: matriu al món del fitxer} de l'animació `acc` al seu fotograma t (cinemàtica directa amb el seu repòs)."""
    t = min(max(t, acc['_rang'][0]), acc['_rang'][1])
    loc0, rot0, esc0, mode = acc['_obj_def']
    o = acc['_obj']
    loc = Vector(_val(o.get('location'), t, loc0))
    if 'rotation_quaternion' in o:
        rot = Quaternion(_val(o['rotation_quaternion'], t, (1, 0, 0, 0)))
    else:
        rot = Euler(_val(o.get('rotation_euler'), t, rot0), 'XYZ' if mode in ('QUATERNION', 'AXIS_ANGLE') else mode)
    Mo = Matrix.LocRotScale(loc, rot, Vector(_val(o.get('scale'), t, esc0)))
    E, W = {}, {}
    for nom, pare, rest in acc['_ossos']:
        pl = acc.get((nom, 'location'))
        pq = acc.get((nom, 'rotation_quaternion'))
        basis = Matrix.LocRotScale(Vector(_val(pl, t, (0, 0, 0))), Quaternion(_val(pq, t, (1, 0, 0, 0))), Vector((1, 1, 1)))
        E[nom] = (rest if pare is None else E[pare] @ acc['_rest_inv'][pare] @ rest) @ basis
        W[nom] = Mo @ E[nom]
    return W


def _rumb(acc, Wpel):
    """Cap on mira (radians; 0 = cap a -Y) la pelvis `Wpel` (al món) d'aquesta animació."""
    v = Wpel.to_3x3() @ acc['_endavant']
    return math.atan2(v.x, -v.y)


def _mat(nom, color=None, normal=None, rough=0.7, sss=0.0, alfa=False, hexc=None):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N.get('Principled BSDF')
    b.inputs['Roughness'].default_value = rough
    if hexc:
        b.inputs['Base Color'].default_value = C.col(hexc)
    if color:
        t = N.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(color, check_existing=True)
        L.new(t.outputs['Color'], b.inputs['Base Color'])
        if alfa:
            L.new(t.outputs['Alpha'], b.inputs['Alpha'])
    if normal:
        t = N.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(normal, check_existing=True)
        t.image.colorspace_settings.name = 'Non-Color'
        nm = N.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 0.7
        L.new(t.outputs['Color'], nm.inputs['Color'])
        L.new(nm.outputs['Normal'], b.inputs['Normal'])
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.2)
        b.inputs['Subsurface Scale'].default_value = 0.01
    return m


class Cos:
    """Una persona de debò. `qui` és la carpeta de persones/cache/ (iri, vet, pilot); `lloc` (x, y), on queda la
    pelvis; `yaw`, cap on mira (0 = cap a -Y)."""

    def __init__(self, qui, lloc, yaw):
        self.qui, self.yaw = qui, yaw
        self.lloc = Vector((lloc[0], lloc[1], 0))
        d = os.path.join(CACHE, qui)
        nous = _importa(os.path.join(d, 'model.fbx'))
        A = self.arm = next(o for o in nous if o.type == 'ARMATURE')
        A.name = f'cos_{qui}'
        if A.animation_data:
            A.animation_data_clear()
        self.malla = next(o for o in nous if o.type == 'MESH')
        for o in nous:
            if o.type == 'EMPTY':
                o.hide_render = o.hide_viewport = True
        # Els materials, de nou: les textures repintades de la cache.
        for o in nous:
            if o.type != 'MESH':
                continue
            for i, m in enumerate(o.data.materials):
                n = m.name.lower()
                if 'helmet' in n or 'hat' in n or 'tools' in n:    # el casc d'obra, la gorra i les eines, fora
                    o.data.materials[i] = _mat(f'{qui}_buit', rough=1.0, alfa=True, hexc='#000000')
                    o.data.materials[i].node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = 0.0
                elif 'opacity' in n:
                    o.data.materials[i] = _mat(f'{qui}_cabell', os.path.join(d, 'opacity_color.png'), rough=0.55, alfa=True)
                elif 'head' in n:
                    o.data.materials[i] = _mat(f'{qui}_cap', os.path.join(d, 'head_color.jpg'), os.path.join(d, 'head_normal.jpg'), 0.5, sss=0.25)
                else:
                    o.data.materials[i] = _mat(f'{qui}_cos', os.path.join(d, 'body_color.jpg'), os.path.join(d, 'body_normal.jpg'), 0.78)
        for pb in A.pose.bones:
            pb.rotation_mode = 'QUATERNION'
        self.ossos = _ossos(A)
        self.rest_rot = {n: _rot(r) for n, p, r in self.ossos}
        self.pare = {n: p for n, p, r in self.ossos}
        self.Ai = A.matrix_world.inverted()           # l'esquelet no es mou: la persona es posa al lloc amb `lloc_mat`
        self.Ar = _rot(A.matrix_world)
        self.lloc_mat = Matrix.Identity(4)
        self.girs = {}

    # ─── Les animacions ──────────────────────────────────────────────────────

    def fes(self, f0, trossos, fosa=8, camina=False):
        """Fa els `trossos` un darrere l'altre a partir del fotograma f0 de la intro: cada tros és (animació, des de,
        fins a), en fotogrames de l'animació (a 30 fps), o (animació, des de, fins a, vegades) per repetir-lo (un
        caminar). Cada tros comença on i cap on mirava el cos en acabar l'anterior; entre un i l'altre hi ha una fosa
        de `fosa` fotogrames. Al començament la persona mira cap a `yaw` o, si `camina`, avança cap a `yaw`. Torna
        el fotograma de la intro on acaba."""
        segs, f = [], f0
        for t in trossos:
            nom, a, b = t[:3]
            for _ in range(t[3] if len(t) > 3 else 1):
                segs.append({'acc': _accio(nom), 'a': a, 'b': b, 'f': f, 'fi': None})
                f += (b - a) / VEL
        # Cada tros, girat i desplaçat (per terra) perquè comenci on acaba l'anterior.
        for i, s_ in enumerate(segs):
            if i == 0:
                s_['T'] = Matrix.Identity(4)
                continue
            p = segs[i - 1]
            fi = p['T'] @ _mon(p['acc'], p['b'])['Bip01 Pelvis']
            ini = _mon(s_['acc'], s_['a'])['Bip01 Pelvis']
            R = Matrix.Rotation(_rumb(p['acc'], fi) - _rumb(s_['acc'], ini), 4, 'Z')
            d = fi.translation - R @ ini.translation
            s_['T'] = Matrix.Translation((d.x, d.y, 0)) @ R

        def postura(s_, t):            # {os: rotació al món}, i on és la pelvis
            W = _mon(s_['acc'], t)
            Rt = _rot(s_['T'])
            return {k: Rt @ _rot(M) for k, M in W.items()}, s_['T'] @ W['Bip01 Pelvis'].translation

        self.f0, self.f1 = f0, int(math.ceil(f))
        self._claus = {}
        for fr in range(f0, self.f1 + 1):
            i = max(k for k in range(len(segs)) if segs[k]['f'] <= fr + 1e-6)
            s_ = segs[i]
            rots, pel = postura(s_, s_['a'] + (fr - s_['f']) * VEL)
            w = (fr - s_['f']) / fosa
            if i and w < 1 and segs[i - 1]['acc'] is not s_['acc']:     # la fosa amb el tros d'abans (quiet al final)
                p = segs[i - 1]
                if p['fi'] is None:
                    p['fi'] = postura(p, p['b'])
                ra, pa = p['fi']
                w = w * w * (3 - 2 * w)
                rots = {k: ra[k].slerp(q, w) if k in ra else q for k, q in rots.items()}
                pel = pa.lerp(pel, w)
            self._claus[fr] = (rots, pel)
        # Cap on mira (o cap on camina) al començament.
        p0, p1 = self._claus[f0][1], self._claus[self.f1][1]
        if camina:
            rumb = math.atan2((p1 - p0).x, -(p1 - p0).y)
        else:
            rumb = _rumb(segs[0]['acc'], _mon(segs[0]['acc'], segs[0]['a'])['Bip01 Pelvis'])
        self.lloc_mat = Matrix.Rotation(self.yaw - rumb, 4, 'Z')
        self._escriu()
        return self.f1

    def _escriu(self):
        """Posa les claus a l'esquelet del model: cada os, perquè apunti al món com a l'animació (més els girs de
        `mira`), a partir del repòs del model."""
        A = self.arm
        A.animation_data_clear()
        Rl = _rot(self.lloc_mat)
        Ari = self.Ar.inverted()
        acum = {}
        for nom, pare, rest in self.ossos:                 # quina part del gir de `mira` li toca a cada os
            acum[nom] = TRONC.get(nom, 0.0) + (acum[pare] if pare else 0.0)
        for fr, (rots, pel) in self._claus.items():
            gir = self.girs.get(fr, 0.0)
            R = {}                                         # la rotació de cada os a l'espai de l'esquelet
            for nom, pare, rest in self.ossos:
                if nom not in rots:
                    R[nom] = R[pare] @ self.rest_rot[pare].inverted() @ self.rest_rot[nom] if pare else self.rest_rot[nom]
                    continue
                q = Rl @ rots[nom]
                if gir and acum[nom]:
                    q = Quaternion((0, 0, 1), gir * acum[nom]) @ q
                R[nom] = Ari @ q
                pb = A.pose.bones[nom]
                if pare is None:
                    D = Matrix.LocRotScale(self.Ai @ (self.lloc_mat @ pel), R[nom], Vector((1, 1, 1)))
                    loc, qb, _ = (rest.inverted() @ D).decompose()
                    pb.location = loc
                    pb.keyframe_insert('location', frame=fr)
                else:
                    qb = (self.rest_rot[pare].inverted() @ self.rest_rot[nom]).inverted() @ R[pare].inverted() @ R[nom]
                pb.rotation_quaternion = qb
                pb.keyframe_insert('rotation_quaternion', frame=fr)

    def posa_a_terra(self, ref=None):
        """Mou la persona perquè la pelvis quedi sobre `lloc` (al fotograma `ref`, el final si no es diu) i la sola
        de sota, a terra (la mediana de cada fotograma: sempre hi ha algun peu a terra)."""
        A = self.arm
        ref = self.f1 if ref is None else ref
        zs = []
        for fr in range(self.f0, self.f1 + 1, 2):
            C.scene.frame_set(fr)
            me = self.malla.evaluated_get(bpy.context.evaluated_depsgraph_get())
            zs.append(min((me.matrix_world @ v.co).z for v in me.data.vertices))
        zmin = sorted(zs)[len(zs) // 2]
        C.scene.frame_set(ref)
        pel = A.matrix_world @ A.pose.bones['Bip01 Pelvis'].head
        self.lloc_mat = Matrix.Translation((self.lloc.x - pel.x, self.lloc.y - pel.y, -zmin)) @ self.lloc_mat
        self._escriu()

    def cap(self, fr=None):
        """On és el cap (al món), al fotograma `fr`."""
        if fr is not None:
            C.scene.frame_set(fr)
        A = self.arm
        return A.matrix_world @ A.pose.bones['Bip01 Head'].head + Vector((0, 0, 0.08))

    def _rumb_ara(self):
        """Cap on mira el cos ara (per la línia dels malucs)."""
        A = self.arm
        dreta = (A.matrix_world @ A.pose.bones['Bip01 R Thigh'].head) - (A.matrix_world @ A.pose.bones['Bip01 L Thigh'].head)
        return math.atan2(-dreta.y, -dreta.x)

    def mira(self, claus, gira=10, max_graus=70):
        """Gira el cap (i el coll, i una mica el tronc) cap a uns punts: `claus` = [(fotograma, punt, Cos o None)];
        a partir de cada fotograma s'hi gira en `gira` fotogrames (None: torna a mirar on li toca l'animació). Si és
        una altra persona, la segueix (el seu cap)."""
        self.girs = {}
        self._escriu()
        claus = sorted(claus, key=lambda x: x[0])
        objectiu = {}
        for fr in range(self.f0, self.f1 + 1):
            act = [c for c in claus if c[0] <= fr]
            if not act or act[-1][1] is None:
                objectiu[fr] = 0.0
                continue
            obj = act[-1][1]
            p = obj.cap(fr) if isinstance(obj, Cos) else Vector(obj)
            C.scene.frame_set(fr)
            d = p - self.cap()
            a = math.atan2(d.x, -d.y) - self._rumb_ara()
            a = (a + math.pi) % (2 * math.pi) - math.pi
            objectiu[fr] = max(-math.radians(max_graus), min(math.radians(max_graus), a))
        # Cap a l'objectiu, suau: quan canvia de punt, s'hi gira en `gira` fotogrames; si el punt es mou, el segueix.
        cur, prev, f_c = 0.0, 0.0, None
        for fr in range(self.f0, self.f1 + 1):
            act = [c[0] for c in claus if c[0] <= fr]
            if act and act[-1] != f_c:
                f_c, prev = act[-1], cur
            if f_c is not None:
                u = min(1.0, (fr - f_c) / gira)
                u = u * u * (3 - 2 * u)
                cur = prev + (objectiu[fr] - prev) * u
            self.girs[fr] = cur
        self._escriu()

    # ─── Complements ─────────────────────────────────────────────────────────

    def penja(self, o, os_, fr):
        """Lliga l'objecte `o` (ja posat al món tal com ha d'anar al fotograma `fr`) a l'os `os_` del model."""
        C.scene.frame_set(fr)
        mw = o.matrix_world.copy()
        o.parent = self.arm
        o.parent_type = 'BONE'
        o.parent_bone = os_
        bpy.context.view_layer.update()
        o.matrix_world = mw
        return o

    def eixos_cap(self, fr):
        """(el mig dels ulls, endavant, a la dreta, amunt) al món, al fotograma `fr` (amunt és la vertical)."""
        C.scene.frame_set(fr)
        A = self.arm
        P = lambda b: A.matrix_world @ A.pose.bones[b].head
        ulls = (P('Bip01 LEye') + P('Bip01 REye')) / 2
        amunt = Vector((0, 0, 1))
        dreta = P('Bip01 REye') - P('Bip01 LEye')
        dreta.z = 0
        dreta.normalize()
        endavant = amunt.cross(dreta).normalized()
        if endavant.dot(P('Bip01 MNose') - P('Bip01 Head')) < 0:
            endavant, dreta = -endavant, -dreta
        return ulls, endavant, dreta, amunt
