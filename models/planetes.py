#!/usr/bin/env python3
"""
Les textures dels planetes de Vesper (equirectangulars, 2048×1024), fetes amb soroll 3D sobre l'esfera (així no hi
ha costura ni pols estirats). Surten a models/planetes/: <nom>.jpg (el color), <nom>-relleu.jpg (l'alçada, per al
relleu de la llum) i, si en té, <nom>-llums.png (el que fa llum de nit: les mines de Ferrum, les Canonades de Terra-2).

    python3 models/planetes.py      (uns 3 minuts; o només uns quants, pel nom)

    ferrum       el planeta de les mines (2048×1024): terres altes rovellades, planes de ferro fosc, serres, canyons,
                 cràters vells, gebre als pols, i els districtes miners (forats, runams, camins, pobles i les llums)
    lluna-tebia  la lluna de l'aire que se'n va (2048×1024): lila i gris, cràters, i els camps blanquinosos de gel d'aire
    helix        el gegant de gas de la Kessel (2048×1024): bandes amb remolins, òvals blancs, l'ull vermell i els pols
                 (només uns quants: `python3 models/planetes.py helix lluna-gris`)
    lluna-gris   una lluna petita i vella (2048×1024), plena de cràters, amb dues mars fosques
    terra2       Terra-2 (2048×1024), lluny: desert ocre amb altiplans, dunes, rius secs i salars, i les tres Canonades
                 unides per canonades (i les seves llums)
    aqua         Aqua (2048×1024), el mar que es va assecar: el fons de sal blanca, les costes velles en terrasses, les
                 terres altes grises i el port, amb la Canonada (temporada 2)
"""
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent / 'planetes'
W, H = 1024, 512


def esfera(w=W, h=H):
    """Els punts de l'esfera unitat per a cada píxel de la textura (la de Three.js: u = longitud, v = latitud)."""
    u = (np.arange(w) + 0.5) / w
    v = (np.arange(h) + 0.5) / h
    lon = u[None, :] * 2 * np.pi
    lat = (0.5 - v[:, None]) * np.pi
    x = -np.cos(lon) * np.cos(lat)
    y = np.sin(lat) * np.ones_like(lon)
    z = np.sin(lon) * np.cos(lat)
    return np.stack([x, y, z], -1), lat * np.ones_like(lon)


class Soroll:
    """Soroll de valors 3D (una graella amb valors a l'atzar, interpolada suau), i la suma de diverses escales."""

    def __init__(self, llavor, n=256):
        r = np.random.default_rng(llavor)
        self.perm = r.permutation(n)
        self.vals = r.random(n)
        self.n = n

    def _h(self, i, j, k):
        p = self.perm
        return self.vals[p[(p[(p[i % self.n] + j) % self.n] + k) % self.n]]

    def __call__(self, P):
        i0 = np.floor(P).astype(np.int64)
        f = P - i0
        f = f * f * (3 - 2 * f)
        x, y, z = (i0[..., k] for k in range(3))
        fx, fy, fz = (f[..., k] for k in range(3))
        h = self._h
        c00 = h(x, y, z) * (1 - fx) + h(x + 1, y, z) * fx
        c10 = h(x, y + 1, z) * (1 - fx) + h(x + 1, y + 1, z) * fx
        c01 = h(x, y, z + 1) * (1 - fx) + h(x + 1, y, z + 1) * fx
        c11 = h(x, y + 1, z + 1) * (1 - fx) + h(x + 1, y + 1, z + 1) * fx
        return (c00 * (1 - fy) + c10 * fy) * (1 - fz) + (c01 * (1 - fy) + c11 * fy) * fz

    def fbm(self, P, octaves=6, freq=2.0, gain=0.5):
        tot, amp, norm = 0.0, 1.0, 0.0
        for o in range(octaves):
            tot = tot + amp * self(P * freq * (2 ** o) + o * 17.3)
            norm += amp
            amp *= gain
        return tot / norm


def rampa(t, parades):
    """Un degradat de colors: parades [(posició, '#rrggbb'), ...]."""
    t = np.clip(t, 0, 1)
    pos = np.array([p for p, _ in parades])
    cols = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for _, c in parades], float)
    out = np.empty(t.shape + (3,))
    for k in range(3):
        out[..., k] = np.interp(t, pos, cols[:, k])
    return out


def crateres(P, n, rmin, rmax, llavor, fons=0.5):
    """L'alçada que deixen `n` cràters a l'atzar: un clot amb una vora alçada."""
    r = np.random.default_rng(llavor)
    h = np.zeros(P.shape[:-1])
    for _ in range(n):
        c = r.normal(size=3)
        c /= np.linalg.norm(c)
        rad = rmin + (rmax - rmin) * r.random() ** 2.5
        d = np.arccos(np.clip(P @ c, -1, 1)) / rad
        clot = np.where(d < 1, -(1 - d ** 2) * fons, 0)
        vora = np.exp(-((d - 1) / 0.18) ** 2) * 0.35
        h += (clot + vora) * rad * 6
    return h


def lon_lat(w, h):
    u = (np.arange(w) + 0.5) / w
    v = (np.arange(h) + 0.5) / h
    return u * 2 * np.pi, (0.5 - v) * np.pi


def crateres_reals(w, h, n, rmin, rmax, llavor, joves=0.08, alfa=2.2):
    """
    Cràters com els de debò, sobre una textura w×h: mides amb llei de potència (molts de petits, pocs de grans); els
    petits són bols, els grans tenen el fons pla, el pic central i la vora en terrasses; al voltant, el material
    expulsat (un relleu que s'esvaeix). Els joves (`joves`, la fracció) són clars i tenen raigs. Es calcula només a la
    finestra de cada cràter (si no, amb milers de cràters a 2048×1024 no s'acabaria mai).
    Torna (alçada, claror): la claror és un +/- per sumar al color.
    """
    r = np.random.default_rng(llavor)
    lon, lat = lon_lat(w, h)
    alt = np.zeros((h, w))
    clar = np.zeros((h, w))
    for _ in range(n):
        # Llei de potència entre rmin i rmax.
        x = r.random()
        rad = (rmin ** (1 - alfa) + x * (rmax ** (1 - alfa) - rmin ** (1 - alfa))) ** (1 / (1 - alfa))
        c = r.normal(size=3)
        c /= np.linalg.norm(c)
        latc = np.arcsin(c[1])
        lonc = np.arctan2(c[2], -c[0]) % (2 * np.pi)
        ext = rad * (4.0 if rad < rmax * 0.5 else 3.0)
        rows = np.nonzero(np.abs(lat - latc) < ext)[0]
        if not len(rows):
            continue
        coslat = max(np.cos(min(np.abs(latc) + ext, np.pi / 2 - 1e-3)), 1e-3)
        dlon = ext / coslat
        if dlon >= np.pi:
            cols = np.arange(w)
        else:
            dd = (lon - lonc + np.pi) % (2 * np.pi) - np.pi
            cols = np.nonzero(np.abs(dd) < dlon)[0]
        la, lo = lat[rows][:, None], lon[cols][None, :]
        P = np.stack([-np.cos(lo) * np.cos(la), np.sin(la) * np.ones_like(lo), np.sin(lo) * np.cos(la)], -1)
        d = np.arccos(np.clip(P @ c, -1, 1)) / rad
        gran = rad > rmax * 0.25
        prof = rad ** 0.7 * 0.25  # els petits, proporcionalment més fondos (si no, no es veuen)
        if gran:
            fons = np.where(d < 0.55, -0.75, -(0.75 - 0.75 * ((d - 0.55) / 0.45) ** 2))
            fons = np.where(d < 1, fons, 0)
            fons += np.where(d < 0.18, 0.35 * (1 - d / 0.18), 0)  # el pic central
            fons += np.where((d > 0.6) & (d < 1), 0.06 * np.sin((d - 0.6) * 40), 0)  # terrasses
        else:
            fons = np.where(d < 1, -(1 - d ** 2), 0)
        vora = 0.32 * np.exp(-((d - 1) / 0.14) ** 2)
        lim = ext / rad
        eject = np.where(d > 1, 0.12 * np.clip(d, 1, None) ** -3, 0) * np.clip(1 - d / lim, 0, 1) ** 2
        alt[np.ix_(rows, cols)] += (fons + vora + eject) * prof
        if r.random() < joves:
            ang = np.arctan2(P @ np.cross(c, [0, 1, 0]), P[..., 1] - c[1] * (P @ c))
            raigs = np.zeros_like(d)
            for _k in range(r.integers(5, 10)):
                a0 = r.random() * 2 * np.pi
                da = (ang - a0 + np.pi) % (2 * np.pi) - np.pi
                larg = r.uniform(1.5, 4.5)
                raigs += np.exp(-(da / r.uniform(0.04, 0.12)) ** 2) * np.clip(1 - (d - 1) / larg, 0, 1)
            raigs *= np.clip(1 - d / lim, 0, 1)
            b = np.where(d < 1.1, 0.35, 0) + np.where(d < 1.6, 0.25 * np.clip(1.6 - d, 0, 0.6), 0) + np.clip(raigs, 0, 1) * (d > 1) * 0.3
            clar[np.ix_(rows, cols)] += b
        else:
            clar[np.ix_(rows, cols)] += np.where(d < 0.95, -0.03, 0)
    # Un cràter nou esborra en part els vells (no s'hi suma sense fi): es comprimeix la fondària.
    return np.tanh(alt * 2.5) / 2.5, clar


def desa_alta(nom, color, relleu, llums=None):
    """Com `desa`, però el relleu a la mateixa resolució que el color (i les llums, si n'hi ha, en RGB)."""
    OUT.mkdir(exist_ok=True)
    Image.fromarray(np.clip(color, 0, 255).astype(np.uint8)).save(OUT / f'{nom}.jpg', quality=88, optimize=True)
    r = (relleu - relleu.min()) / (np.ptp(relleu) or 1)
    Image.fromarray((r * 255).astype(np.uint8)).save(OUT / f'{nom}-relleu.jpg', quality=88)
    if llums is not None:
        Image.fromarray(llums.astype(np.uint8)).save(OUT / f'{nom}-llums.png', optimize=True)
    print('fet:', nom, color.shape[1], 'x', color.shape[0])


def desa(nom, color, relleu=None, llums=None):
    OUT.mkdir(exist_ok=True)
    Image.fromarray(np.clip(color, 0, 255).astype(np.uint8)).save(OUT / f'{nom}.jpg', quality=86, optimize=True)
    if relleu is not None:
        r = (relleu - relleu.min()) / (np.ptp(relleu) or 1)
        Image.fromarray((r * 255).astype(np.uint8)).resize((W // 2, H // 2), Image.LANCZOS).save(OUT / f'{nom}-relleu.jpg', quality=84)
    if llums is not None:
        Image.fromarray(np.clip(llums, 0, 255).astype(np.uint8)).save(OUT / f'{nom}-llums.png', optimize=True)
    print('fet:', nom)


def cresta(s, P, octaves=5, freq=2.0):
    """Soroll de crestes (1 - |2n - 1|, al quadrat, a diverses escales): serralades, o, al revés, valls i canals."""
    tot, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        n = 1 - np.abs(2 * s(P * freq * 2 ** o + o * 9.1) - 1)
        tot = tot + amp * n ** 2
        norm += amp
        amp *= 0.5
    return tot / norm


def punt(lon, lat):
    """El punt de l'esfera a una longitud i latitud (en radians, com `esfera`)."""
    return np.array([-np.cos(lon) * np.cos(lat), np.sin(lat), np.sin(lon) * np.cos(lat)])


def arc(P, a, b, ample):
    """Una línia d'a a b (un arc de cercle màxim): 1 a sobre i s'esvaeix a `ample` radians."""
    n = np.cross(a, b)
    n /= np.linalg.norm(n)
    d = np.arcsin(np.clip(P @ n, -1, 1))
    dins = (P @ np.cross(n, a) >= 0) & (P @ np.cross(b, n) >= 0)
    return np.exp(-(d / ample) ** 2) * dins


def desvia(P, llavor, freq=1.5):
    """Un camp per torçar les coordenades (warp), centrat a zero."""
    return np.stack([Soroll(llavor + k).fbm(P * freq + 3.1 * k, 4) for k in range(3)], -1) - 0.5


def difumina(a, r):
    """Un desenfocament (tres passades de mitjana de radi `r` píxels; en horitzontal, la textura dona la volta)."""
    for _ in range(3):
        for eix in (1, 0):
            pad = np.concatenate([a.take(range(-r - 1, 0), axis=eix), a, a.take(range(0, r), axis=eix)], eix) if eix == 1 else np.pad(a, ((r + 1, r), (0, 0)), mode='edge')
            c = np.cumsum(pad, axis=eix)
            a = (c.take(range(2 * r + 1, c.shape[eix]), axis=eix) - c.take(range(0, c.shape[eix] - 2 * r - 1), axis=eix)) / (2 * r + 1)
    return a


def finestra(c, ext, w, h):
    """Les files i columnes de la textura w×h a menys de `ext` radians del punt c (per calcular-hi només allà)."""
    lon, lat = lon_lat(w, h)
    latc = np.arcsin(c[1])
    lonc = np.arctan2(c[2], -c[0]) % (2 * np.pi)
    rows = np.nonzero(np.abs(lat - latc) < ext)[0]
    dlon = ext / max(np.cos(min(np.abs(latc) + ext, np.pi / 2 - 1e-3)), 1e-3)
    if dlon >= np.pi:
        return rows, np.arange(w)
    return rows, np.nonzero(np.abs((lon - lonc + np.pi) % (2 * np.pi) - np.pi) < dlon)[0]


def cavitat(relleu, r=6):
    """El relleu menys el relleu desenfocat: negatiu a les valls i als clots, positiu a les crestes (sense direcció de llum)."""
    c = relleu - difumina(relleu, r)
    return c / (np.abs(c).std() * 3 + 1e-9)


def ombra(alt, k=5):
    """L'ombra i la llum del relleu, cuites una mica al color (els clots més foscos)."""
    return (1 + np.clip((alt - alt.mean()) * k, -0.3, 0.15))[..., None]


def ferrum(w=2048, h=1024):
    """
    El planeta de les mines (2048×1024), com un Mart de ferro: terres altes rovellades i plenes de cràters vells,
    planes baixes de ferro fosc, serralades, un sistema de canyons, casquets de gebre als pols; i, a sobre, els
    districtes miners: forats a cel obert en terrasses, terres remogudes, runams grisos, camins i pobles. Les llums
    (`-llums.png`) són els pobles, els camins i els forats que treballen de nit.
    """
    P, lat = esfera(w, h)
    rng = np.random.default_rng(14)
    wp = desvia(P, 16)
    cont = Soroll(11).fbm(P * 1.1 + wp * 0.35, 7) + (Soroll(29).fbm(P * 9, 4) - 0.5) * 0.08
    altes = np.clip((cont - 0.43) * 14, 0, 1)  # 0 a les planes, 1 a les terres altes (la vora, retallada)
    serra = cresta(Soroll(12), P * 1.4 + wp * 0.5, 6) ** 2.5 * np.clip((cont - 0.42) * 5, 0, 1)
    can = cresta(Soroll(19), P * 0.8 + wp * 0.9, 5)
    canons = np.clip((can - 0.78) * 7, 0, 1) * np.clip((cont - 0.4) * 5, 0, 1)
    alt_cr, clar = crateres_reals(w, h, 1800, 0.005, 0.17, 20, joves=0.012, alfa=2.2)
    alt_cr *= 0.35 + 0.65 * altes  # a les planes, la lava en va tapar molts
    gra = Soroll(25).fbm(P * 40, 4) - 0.5
    detall = Soroll(26).fbm(P * 12 + wp, 5)

    # El color: les planes de ferro fosc, les terres altes rovellades, la pols clara a sobre, les serres més fosques.
    t = Soroll(13).fbm(P * 2.5 + wp * 0.5, 6) * 0.75 + detall * 0.25
    roig = rampa(t, [(0, '#5a2a1e'), (0.4, '#7e3a26'), (0.55, '#9c4c2e'), (0.68, '#b8683e'), (1, '#d69a66')])
    ferro = rampa(Soroll(14).fbm(P * 4, 5) * 0.7 + detall * 0.3, [(0, '#2c2220'), (0.5, '#43302a'), (1, '#614234')])
    col = ferro * (1 - altes[..., None]) + roig * altes[..., None]
    col *= (1 - serra[..., None] * 0.35)
    col += serra[..., None] ** 2 * np.array([40, 26, 18])
    # Els canyons: el fons fosc i les parets en capes.
    capes = 0.5 + 0.5 * np.sin(can * 90)
    col = col * (1 - canons[..., None] * 0.55) + (np.array([70, 34, 24]) + capes[..., None] * 30) * canons[..., None] * 0.55
    col *= (1 + clar * 0.35)[..., None]

    # Els districtes miners: forats en terrasses, terra remoguda, runams, camins i pobles. Cada un es calcula només a la
    # seva finestra (si no, no s'acabaria mai).
    llums = np.zeros((h, w, 3))
    mines = np.zeros((h, w))
    taca = Soroll(27).fbm(P * 30, 3)
    districtes = []
    while len(districtes) < 24:
        c = punt(rng.random() * 2 * np.pi, np.arcsin(rng.uniform(-0.85, 0.85)))
        if all(np.arccos(np.clip(c @ d, -1, 1)) > 0.32 for d, _ in districtes):
            districtes.append((c, rng.uniform(0.04, 0.09)))
    def a_prop(c, rd):
        """Un punt a l'atzar a menys de rd radians de c."""
        t = np.cross(c, rng.normal(size=3))
        t /= np.linalg.norm(t)
        q = c * np.cos(rd) + t * np.sin(rd)
        return q / np.linalg.norm(q)
    calent = np.array([255, 190, 118])
    for c, rd in districtes:
        rows, cols = finestra(c, rd * 1.6, w, h)
        ix = np.ix_(rows, cols)
        Pf, cf, lf, mf, tf = P[ix], col[ix], llums[ix], mines[ix], taca[ix]
        sh = Pf.shape[:-1]
        d = np.arccos(np.clip(Pf @ c, -1, 1)) / rd
        remogut = np.clip(1.2 - d, 0, 1) * np.clip((tf - 0.35) * 3, 0, 1)
        cf = cf * (1 - remogut[..., None] * 0.35) + np.array([138, 104, 82]) * remogut[..., None] * 0.35
        llocs = []
        for _ in range(rng.integers(4, 9)):
            q = a_prop(c, rd * rng.random() ** 0.7)
            rp = rng.uniform(0.006, 0.016)
            dq = np.arccos(np.clip(Pf @ q, -1, 1)) / rp
            dins = dq < 1
            # El forat: un con en terrasses (més clar a les parets, fosc al fons) i el runam gris al costat.
            terr = 0.5 + 0.5 * np.cos(dq * 7 * np.pi)
            paret = cf * (0.85 + 0.25 * terr[..., None]) * np.array([1.0, 0.95, 0.9])
            fons = np.clip(1 - dq / 0.3, 0, 1)[..., None]
            forat = paret * (1 - fons) + cf * 0.45 * fons
            cf = np.where(dins[..., None], cf * 0.4 + forat * 0.6, cf)
            mf += np.where(dins, -(1 - dq) * 0.6, 0) * rp * 10
            r2 = a_prop(q, rp * 1.6)
            runam = np.clip(1 - np.arccos(np.clip(Pf @ r2, -1, 1)) / (rp * 0.9), 0, 1) ** 0.5
            cf = cf * (1 - runam[..., None] * 0.5) + np.array([96, 90, 88]) * runam[..., None] * 0.5
            mf += runam * rp * 3
            llum = (dq < 1.3) & (dq > 0.6) & (rng.random(sh) < 0.35)
            lf[llum] += calent * 0.6
            llocs.append(q)
        # Els pobles: una taca grisa de cases i molta llum, a prop del centre.
        for _ in range(rng.integers(1, 4)):
            q = a_prop(c, rd * rng.random() * 0.5)
            rp = rng.uniform(0.006, 0.012)
            dq = np.arccos(np.clip(Pf @ q, -1, 1)) / rp
            g = np.exp(-dq ** 2 * 0.6)
            cf = cf * (1 - g[..., None] * 0.5) + np.array([128, 120, 116]) * g[..., None] * 0.5
            cases = (rng.random(sh) < 0.8 * g) * np.clip(g * 1.6, 0, 1)
            lf += cases[..., None] * calent * 1.3 + (g ** 2)[..., None] * calent * 0.25
            llocs.append(q)
        # Els camins: del poble als forats, en cadena.
        for i in range(1, len(llocs)):
            cam = arc(Pf, llocs[i - 1], llocs[i], 0.0022)
            cf = cf * (1 - cam[..., None] * 0.15) + np.array([180, 140, 104]) * cam[..., None] * 0.15
            lf += ((rng.random(sh) < 0.3) * cam)[..., None] * calent * 0.7
        col[ix], llums[ix], mines[ix] = cf, lf, mf
    # Les mines soltes, a les zones mineres de les terres altes: llumetes escampades (de nit, el planeta treballa).
    zona = np.clip((Soroll(31).fbm(P * 2.2, 4) - 0.52) * 6, 0, 1) * altes
    soltes = difumina((rng.random((h, w)) < 0.004 * zona).astype(float), 1) * 6
    llums += np.clip(soltes, 0, 1)[..., None] * calent * 0.8
    # Les carreteres grans: cada districte amb el més proper.
    for i, (c, _) in enumerate(districtes):
        dist = [np.arccos(np.clip(c @ d, -1, 1)) if j != i else 9 for j, (d, _) in enumerate(districtes)]
        j = int(np.argmin(dist))
        if j < i and dist[j] < 1.2:
            continue
        cam = arc(P, c, districtes[j][0], 0.0025)
        col = col * (1 - cam[..., None] * 0.15) + np.array([180, 140, 104]) * cam[..., None] * 0.15
        llums += ((rng.random((h, w)) < 0.2) * cam)[..., None] * calent * 0.7

    # Els casquets de gebre, amb la vora estripada.
    terreny = (cont - 0.5) * 0.6 + serra * 0.5 - canons * 0.3
    relleu = terreny + alt_cr * 6 + mines + gra * 0.02
    # El relleu, cuit una mica al color: les valls més fosques i les crestes més clares; els cràters, com a les llunes.
    col *= (1 + np.clip(cavitat(terreny, 4) * 0.12 + cavitat(terreny, 16) * 0.12, -0.3, 0.2))[..., None]
    col *= ombra(alt_cr, 6)
    vora = 1.3 + (Soroll(28).fbm(P * 6, 5) - 0.5) * 0.3
    gebre = np.clip((np.abs(lat) - vora) * 12, 0, 1)[..., None] * (0.7 + 0.3 * detall[..., None])
    col = col * (1 - gebre * 0.85) + np.array([224, 214, 206]) * gebre * 0.85
    col *= (1 + gra * 0.22)[..., None]
    desa_alta('ferrum', col, relleu, np.clip(llums, 0, 255))


def lluna_tebia(w=2048, h=1024):
    """
    La lluna de l'aire que se'n va (2048×1024): terra lila i gris, molts cràters (alguns de joves, clars i amb raigs),
    gra fi, i els camps blanquinosos de gel d'aire a les zones fredes, més tous als cràters (on el gel s'hi acumula).
    """
    P, lat = esfera(w, h)
    s = Soroll(21)
    base = s.fbm(P * 1.5, 7)
    alt, clar = crateres_reals(w, h, 2400, 0.006, 0.22, 22, joves=0.03)
    gra = Soroll(24).fbm(P * 40, 4) - 0.5
    relleu = base * 0.12 + alt * 8 + gra * 0.02
    col = rampa(s.fbm(P * 2.5 + 4, 6), [(0, '#3a345e'), (0.42, '#544b80'), (0.58, '#8079ab'), (0.8, '#a39cc8'), (1, '#c2bce0')])
    # Ombres i llums del relleu cuites una mica (els clots més foscos), la claror dels cràters joves, el gra.
    col *= (1 + np.clip((alt - alt.mean()) * 5, -0.3, 0.15))[..., None]
    col *= (1 + clar * 0.45)[..., None]
    col *= (1 + gra * 0.25)[..., None]
    # Els camps de gel d'aire: blanquinosos, a les zones fredes, i amb preferència dins dels clots.
    gel = Soroll(23).fbm(P * 2.2, 6) + np.clip(-alt * 1.5, 0, 0.06)
    gel = np.clip((gel - 0.56) * 6, 0, 1) * np.clip(np.abs(lat) * 1.2, 0.2, 1)
    col = col * (1 - gel[..., None] * 0.7) + np.array([226, 236, 250]) * gel[..., None] * 0.7
    desa_alta('lluna-tebia', col, relleu)


def gira(P, c, rad, angle):
    """Un remolí: gira els punts de l'esfera al voltant de `c`, més com més a prop del centre (radi angular `rad`)."""
    d = np.arccos(np.clip(P @ c, -1, 1))
    a = angle * np.clip(1 - d / rad, 0, 1) ** 2
    cos, sin = np.cos(a)[..., None], np.sin(a)[..., None]
    k = np.broadcast_to(c, P.shape)
    return P * cos + np.cross(k, P) * sin + k * (P @ c)[..., None] * (1 - cos)


def helix(w=2048, h=1024):
    """
    El gegant de gas: bandes de latitud d'amplada irregular (els corrents), turbulentes a les vores (on dos corrents
    es freguen), remolins de totes les mides que les arrosseguen, òvals blancs, l'ull (una tempesta vermella amb
    espiral) i els pols, més foscos i grisos. El soroll es mostreja en punts de l'esfera que els remolins han fet
    girar: així les bandes s'enrotllen de debò.
    """
    P, lat = esfera(w, h)
    rng = np.random.default_rng(31)
    s, s2, s3 = Soroll(31), Soroll(32), Soroll(33)
    Q = P.copy()
    # Remolins: molts de petits a les vores de les bandes, uns quants de mitjans, i l'ull.
    ull_c = np.array([0.55, -0.32, 0.77])
    ull_c /= np.linalg.norm(ull_c)
    for n, (r0, r1), (a0, a1) in ((70, (0.03, 0.08), (2, 5)), (14, (0.08, 0.16), (1.5, 3))):
        for _ in range(n):
            c = rng.normal(size=3)
            c[1] *= 0.8
            c /= np.linalg.norm(c)
            Q = gira(Q, c, r0 + rng.random() * (r1 - r0), (a0 + rng.random() * (a1 - a0)) * rng.choice([-1, 1]))
    Q = gira(Q, ull_c, 0.3, 7.0)
    # Turbulència allargada (els corrents van d'est a oest: el soroll s'estira en longitud).
    E = Q * np.array([1.0, 3.5, 1.0])
    warp = s.fbm(E * 1.5, 5) - 0.5
    z = np.arcsin(np.clip(Q[..., 1], -1, 1)) / (np.pi / 2)  # latitud (-1..1) dels punts girats
    t = z + warp * 0.09
    # Les bandes: amplades irregulars (dues freqüències) i una tercera de fina.
    b = np.sin(t * np.pi * 6.5 + 0.9 * np.sin(t * np.pi * 2.3 + 1.0))
    vora = np.exp(-(b / 0.35) ** 2)  # on el valor creua zero: la vora entre dues bandes
    turb = s2.fbm(E * 6 + warp[..., None] * 4, 5) - 0.5
    b = b + turb * (0.6 + 1.6 * vora)
    fina = np.sin(t * np.pi * 38 + turb * 6) * 0.18
    v = np.clip(0.5 + 0.38 * b + fina, 0, 1)
    col = rampa(v, [(0, '#5a1a28'), (0.2, '#86283a'), (0.38, '#b2463f'), (0.55, '#cf6a52'), (0.7, '#e2906c'),
                    (0.85, '#efb48c'), (1, '#f6d6b4')])
    # Gra fi i taques de to (de prop no és llis).
    gra = s3.fbm(E * 24, 4) - 0.5
    col *= (1 + gra * 0.22)[..., None]
    to = s3.fbm(Q * 2.2 + 5, 3) - 0.5
    col[..., 2] *= 1 + to * 0.5
    col[..., 1] *= 1 + to * 0.2
    # Òvals blancs.
    for _ in range(9):
        c = rng.normal(size=3)
        c[1] = rng.uniform(-0.6, 0.6)
        c /= np.linalg.norm(c)
        d = np.arccos(np.clip(P @ c, -1, 1)) / (0.025 + rng.random() * 0.03)
        k = np.clip(1 - d, 0, 1) ** 0.7 * (0.75 + 0.25 * gra * 4)
        col = col * (1 - k[..., None] * 0.8) + np.array([250, 236, 222]) * k[..., None] * 0.8
    # L'ull: espiral vermella, el centre més fosc, la vora clara.
    d = np.arccos(np.clip(P @ ull_c, -1, 1))
    ull = np.clip(1 - d / 0.2, 0, 1)
    esp = 0.5 + 0.5 * np.sin(s.fbm(Q * 30, 3) * 10)
    tint = rampa(esp * 0.6 + ull * 0.4, [(0, '#6a1820'), (0.5, '#b8382c'), (0.85, '#e46a44'), (1, '#ffb080')])
    vora_ull = np.exp(-((d - 0.2) / 0.02) ** 2)
    col = col * (1 - ull[..., None] ** 0.6 * 0.9) + tint * ull[..., None] ** 0.6 * 0.9
    col += np.array([60, 40, 30]) * vora_ull[..., None]
    # Els pols: més foscos, grisos-lilosos, de soroll més petit.
    pol = np.clip((np.abs(lat) - 1.05) * 2.2, 0, 1)[..., None]
    polc = rampa(s2.fbm(E * 10, 4), [(0, '#3a2a36'), (0.5, '#5e4652'), (1, '#86707a')])
    col = col * (1 - pol * 0.85) + polc * pol * 0.85
    OUT.mkdir(exist_ok=True)
    Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)).save(OUT / 'helix.jpg', quality=88, optimize=True)
    print('fet: helix', w, 'x', h)


def lluna_gris(w=2048, h=1024):
    """
    Una lluna petita i vella (2048×1024): grisa, saturada de cràters de totes les mides (els vells, gastats i del color
    del terra; uns quants de joves, clars i amb raigs), dues mars fosques i llises (basalt), i gra fi.
    """
    P, _ = esfera(w, h)
    s = Soroll(41)
    base = s.fbm(P * 2, 6)
    alt, clar = crateres_reals(w, h, 3500, 0.005, 0.3, 42, joves=0.025, alfa=2.1)
    gra = Soroll(43).fbm(P * 45, 4) - 0.5
    # Les mars: dues taques grans, fosques i llises (la lava va tapar els cràters vells).
    mar = np.clip((Soroll(44).fbm(P * 1.1, 4) - 0.56) * 5, 0, 1)
    relleu = base * 0.1 + alt * 8 * (1 - mar * 0.6) + gra * 0.02
    col = rampa(s.fbm(P * 3, 5), [(0, '#4e4c54'), (0.5, '#7c7882'), (1, '#a9a5ad')])
    col = col * (1 - mar[..., None] * 0.45) + np.array([58, 56, 64]) * mar[..., None] * 0.45
    col *= (1 + np.clip((alt - alt.mean()) * 5, -0.3, 0.15))[..., None]
    col *= (1 + clar * 0.5)[..., None]
    col *= (1 + gra * 0.25)[..., None]
    desa_alta('lluna-gris', col, relleu)


def terra2(w=2048, h=1024):
    """
    Terra-2 (2048×1024), lluny: un desert de pols ocre. Altiplans de roca bruna, mars de dunes clares (les dunes, ratlles
    fines de nord a sud), llits de rius secs, salars blancs als fons, cràters gastats i uns casquets petits de gebre
    polsós. A l'equador, les tres Canonades: tres taques clares de dipòsits i cases, unides per canonades; les seves
    són les llums de nit (`-llums.png`).
    """
    P, lat = esfera(w, h)
    lon, _ = lon_lat(w, h)
    lon = lon[None, :] * np.ones_like(lat)
    rng = np.random.default_rng(52)
    wp = desvia(P, 53)
    cont = Soroll(51).fbm(P * 1.3 + wp * 0.35, 7)
    altiplà = np.clip((cont - 0.53) * 7, 0, 1)
    erg = np.clip((0.5 - cont) * 6, 0, 1) * np.clip(Soroll(55).fbm(P * 2 + 5, 4) * 2.5 - 0.9, 0, 1)
    salar = np.clip((0.36 - cont) * 14, 0, 1)
    rius = cresta(Soroll(56), P * 1.6 + wp * 0.8, 5)
    rius = np.clip((rius - 0.8) * 8, 0, 1) * (1 - salar)
    alt_cr, clar = crateres_reals(w, h, 220, 0.005, 0.08, 57, joves=0.0, alfa=2.4)
    alt_cr *= 0.5  # gastats pel vent i colgats de pols
    gra = Soroll(58).fbm(P * 40, 4) - 0.5
    # Les dunes: crestes de nord a sud (el vent bufa d'est a oest), torçades.
    tors = Soroll(59).fbm(P * 5, 4)
    dunes = (0.5 + 0.5 * np.sin(lon * 260 + tors * 30 + lat * 20)) ** 4 * erg * (1 - salar) * np.clip(np.cos(lat) * 2 - 0.6, 0, 1)

    col = rampa(Soroll(54).fbm(P * 2.5 + wp * 0.4, 6), [(0, '#7a5030'), (0.4, '#a87444'), (0.55, '#c08c54'), (0.7, '#d4a468'), (1, '#e8c48a')])
    roca = rampa(Soroll(60).fbm(P * 4, 5), [(0, '#4e3626'), (0.5, '#6a4a32'), (1, '#8a6442')])
    col = col * (1 - altiplà[..., None] * 0.7) + roca * altiplà[..., None] * 0.7
    col = col * (1 - erg[..., None] * 0.4) + np.array([232, 196, 138]) * erg[..., None] * 0.4
    col *= (1 + (dunes - 0.12 * erg) * 0.35)[..., None]
    col = col * (1 - rius[..., None] * 0.35) + np.array([96, 66, 42]) * rius[..., None] * 0.35
    sal = salar[..., None] * (0.6 + 0.4 * Soroll(61).fbm(P * 12, 3)[..., None])
    col = col * (1 - sal * 0.8) + np.array([236, 226, 208]) * sal * 0.8
    col *= (1 + gra * 0.2)[..., None]

    # Les tres Canonades i les canonades que les uneixen (i que van a buscar l'aigua als salars).
    llums = np.zeros((h, w, 3))
    calent = np.array([255, 206, 140])
    pobles = [punt(l, 0.05) for l in (0.4, 2.5, 4.4)]
    obres = np.zeros((h, w))
    for q in pobles:
        dq = np.arccos(np.clip(P @ q, -1, 1))
        nucli = np.exp(-(dq / 0.018) ** 2)
        voltant = np.clip(1 - dq / 0.05, 0, 1) * np.clip((Soroll(62).fbm(P * 40, 3) - 0.4) * 3, 0, 1)
        col = col * (1 - voltant[..., None] * 0.35) + np.array([196, 170, 140]) * voltant[..., None] * 0.35
        dipòsits = (rng.random((h, w)) < 0.5) * nucli
        col = col * (1 - nucli[..., None] * 0.6) + np.array([238, 236, 230]) * nucli[..., None] * 0.6
        col *= (1 + dipòsits * 0.15)[..., None]
        llums += ((rng.random((h, w)) < 0.8 * nucli) * np.clip(nucli * 1.5, 0, 1))[..., None] * calent + (np.exp(-(dq / 0.03) ** 2) * 0.2)[..., None] * calent
        obres += nucli * 0.5
    for i in range(3):
        cam = arc(P, pobles[i], pobles[(i + 1) % 3], 0.002)
        col = col * (1 - cam[..., None] * 0.5) + np.array([226, 222, 212]) * cam[..., None] * 0.5
        llums += ((rng.random((h, w)) < 0.05) * cam)[..., None] * calent * 0.7
    # Les preses d'aigua: de cada Canonada al salar més proper.
    ys, xs = np.nonzero(salar > 0.8)
    for q in pobles:
        if not len(ys):
            break
        S = P[ys, xs]
        k = int(np.argmax(S @ q))
        cam = arc(P, q, S[k], 0.0018)
        col = col * (1 - cam[..., None] * 0.4) + np.array([220, 214, 202]) * cam[..., None] * 0.4
        llums += ((rng.random((h, w)) < 0.04) * cam)[..., None] * calent * 0.6
    gebre = np.clip((np.abs(lat) - 1.35 - (Soroll(63).fbm(P * 6, 4) - 0.5) * 0.25) * 8, 0, 1)[..., None]
    col = col * (1 - gebre * 0.6) + np.array([226, 212, 190]) * gebre * 0.6
    terreny = (cont - 0.5) * 0.5 + altiplà * 0.12 - rius * 0.06 - salar * 0.05
    relleu = terreny + dunes * 0.03 + alt_cr * 5 + obres * 0.02 + gra * 0.02
    col *= (1 + np.clip(cavitat(terreny, 4) * 0.12 + cavitat(terreny, 16) * 0.1, -0.3, 0.2))[..., None]
    col *= ombra(alt_cr, 5)
    desa_alta('terra2', col, relleu, np.clip(llums, 0, 255))


def aqua(w=2048, h=1024):
    """
    Aqua (2048×1024): el planeta del mar que es va assecar (el d'Aigua Verne). On hi havia el mar, un fons de sal blanca
    amb crostes i polígons; al voltant, les costes velles en terrasses (on baixava el mar, cada cop més avall); les
    terres altes, de roca grisa i ocre pàl·lid. Al marge del mar gran, el port, amb la Canonada que va terra endins; les
    seves són les llums de nit.
    """
    P, lat = esfera(w, h)
    rng = np.random.default_rng(71)
    wp = desvia(P, 72)
    cont = Soroll(73).fbm(P * 1.1 + wp * 0.3, 7)
    # El mar vell: el que és per sota de 0,5. Les terrasses de la costa: ratlles de nivell entre 0,5 i 0,58.
    mar = np.clip((0.5 - cont) * 18, 0, 1)
    nivell = (cont - 0.44) / 0.14
    terrasses = (0.5 + 0.5 * np.cos(nivell * np.pi * 7)) ** 6 * np.clip(nivell, 0, 1) * np.clip(1 - nivell, 0, 1) * 4
    altes = np.clip((cont - 0.58) * 6, 0, 1)
    gra = Soroll(74).fbm(P * 40, 4) - 0.5
    # La sal fa polígons (esquerdes) i crostes més fosques on encara hi ha humitat a sota.
    esquerdes = np.clip((cresta(Soroll(75), P * 22, 3) - 0.82) * 6, 0, 1)
    humit = np.clip((Soroll(76).fbm(P * 3 + 9, 5) - 0.55) * 4, 0, 1) * mar
    alt_cr, clar = crateres_reals(w, h, 120, 0.005, 0.06, 77, joves=0.0, alfa=2.5)
    alt_cr *= 0.4

    terra = rampa(Soroll(78).fbm(P * 2.5 + wp * 0.4, 6), [(0, '#6c665c'), (0.45, '#8c8474'), (0.7, '#a89c84'), (1, '#c4b89c')])
    roca = rampa(Soroll(79).fbm(P * 4, 5), [(0, '#4c4a48'), (0.5, '#66625c'), (1, '#847e74')])
    col = terra * (1 - altes[..., None] * 0.7) + roca * altes[..., None] * 0.7
    sal = rampa(Soroll(80).fbm(P * 6, 4), [(0, '#d8d4cc'), (0.5, '#ebe8e2'), (1, '#f7f5f0')])
    col = col * (1 - mar[..., None]) + sal * mar[..., None]
    col *= (1 - esquerdes * mar * 0.12)[..., None]
    col = col * (1 - humit[..., None] * 0.35) + np.array([150, 160, 168]) * humit[..., None] * 0.35
    col = col * (1 - terrasses[..., None] * 0.18) + np.array([214, 206, 188]) * terrasses[..., None] * 0.18
    col *= (1 + gra * 0.15)[..., None]

    # El port i la Canonada: a la vora del mar més gran, cap a terra endins.
    llums = np.zeros((h, w, 3))
    calent = np.array([255, 206, 140])
    ys, xs = np.nonzero((np.abs(cont - 0.505) < 0.004) & (np.abs(lat) < 0.5))
    if len(ys):
        port = P[ys[len(ys) // 2], xs[len(xs) // 2]]
        dq = np.arccos(np.clip(P @ port, -1, 1))
        nucli = np.exp(-(dq / 0.016) ** 2)
        col = col * (1 - nucli[..., None] * 0.5) + np.array([120, 112, 104]) * nucli[..., None] * 0.5
        llums += ((rng.random((h, w)) < 0.8 * nucli) * np.clip(nucli * 1.5, 0, 1))[..., None] * calent
        dins = P[np.unravel_index(np.argmax(cont + (P @ port) * 0.4), cont.shape)]
        cam = arc(P, port, dins, 0.0018)
        col = col * (1 - cam[..., None] * 0.5) + np.array([70, 66, 62]) * cam[..., None] * 0.5
        llums += ((rng.random((h, w)) < 0.05) * cam)[..., None] * calent * 0.6
    gebre = np.clip((np.abs(lat) - 1.38) * 8, 0, 1)[..., None]
    col = col * (1 - gebre * 0.5) + np.array([236, 236, 240]) * gebre * 0.5
    terreny = (cont - 0.5) * 0.6 + altes * 0.1 - mar * 0.04
    relleu = terreny + terrasses * 0.01 + alt_cr * 5 + gra * 0.01
    col *= (1 + np.clip(cavitat(terreny, 4) * 0.12 + cavitat(terreny, 16) * 0.1, -0.3, 0.2))[..., None]
    col *= ombra(alt_cr, 5)
    desa_alta('aqua', col, relleu, np.clip(llums, 0, 255))


if __name__ == '__main__':
    import sys
    noms = {'ferrum': ferrum, 'helix': helix, 'lluna-tebia': lluna_tebia, 'lluna-gris': lluna_gris, 'terra2': terra2, 'aqua': aqua}
    if sys.argv[1:]:
        for n in sys.argv[1:]:
            noms[n]()
        sys.exit()
    ferrum()
    lluna_tebia()
    helix()
    lluna_gris()
    terra2()
    aqua()
