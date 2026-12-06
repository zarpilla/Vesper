#!/usr/bin/env python3
"""
Les textures dels planetes de Vesper (equirectangulars, 1024×512), fetes amb soroll 3D sobre l'esfera (així no hi
ha costura ni pols estirats). Surten a games/vesper/models/planetes/: <nom>.jpg (el color), <nom>-relleu.jpg (l'alçada,
per al relleu de la llum) i, si en té, <nom>-llums.png (el que fa llum de nit: les mines de Ferrum).

    python3 games/vesper/models/planetes.py      (uns 20 segons)

    ferrum       el planeta de les mines: rovell, planes de ferro fosc, les cicatrius de les mines i els pobles
    lluna-tebia  la lluna de l'aire que se'n va: lila i gris, cràters, i els camps blanquinosos de gel d'aire
    helix        el gegant de gas de la Kessel: bandes que es retorcen, i la tempesta (l'ull) vermella
    lluna-gris   una lluna petita i vella, plena de cràters
    terra2       Terra-2, lluny: pols ocre i els tres punts blancs de les Canonades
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


def desa(nom, color, relleu=None, llums=None):
    OUT.mkdir(exist_ok=True)
    Image.fromarray(np.clip(color, 0, 255).astype(np.uint8)).save(OUT / f'{nom}.jpg', quality=86, optimize=True)
    if relleu is not None:
        r = (relleu - relleu.min()) / (np.ptp(relleu) or 1)
        Image.fromarray((r * 255).astype(np.uint8)).resize((W // 2, H // 2), Image.LANCZOS).save(OUT / f'{nom}-relleu.jpg', quality=84)
    if llums is not None:
        Image.fromarray(np.clip(llums, 0, 255).astype(np.uint8)).save(OUT / f'{nom}-llums.png', optimize=True)
    print('fet:', nom)


def ferrum():
    P, lat = esfera()
    s, s2 = Soroll(11), Soroll(12)
    warp = np.stack([s.fbm(P + 3.1, 3), s.fbm(P + 7.7, 3), s.fbm(P + 1.3, 3)], -1)
    h = s.fbm(P * 1.2 + warp * 1.5, 7)
    ferro = s2.fbm(P * 3.0, 5)
    col = rampa(h, [(0.0, '#3a1c18'), (0.35, '#5c2a22'), (0.48, '#8a4430'), (0.58, '#b0623e'), (0.7, '#c98a58'), (1, '#e8c090')])
    # Les planes de ferro: fosques i blavoses.
    pla = np.clip((ferro - 0.55) * 5, 0, 1)[..., None]
    col = col * (1 - pla * 0.6) + np.array([52, 50, 62]) * pla * 0.6
    # Les mines: clapes clares i excavades, en grups.
    mines = Soroll(13).fbm(P * 2.0, 3)
    forats = np.clip((Soroll(15).fbm(P * 9.0, 3) - 0.6) * 6, 0, 1) * (mines > 0.6)
    col = col * (1 - forats[..., None] * 0.55) + np.array([214, 170, 122]) * forats[..., None] * 0.55
    # Els casquets: pols gris.
    pol = np.clip((np.abs(lat) - 1.22) * 4, 0, 1)[..., None]
    col = col * (1 - pol) + np.array([170, 150, 140]) * pol
    # Les llums de les mines i dels pobles (de nit es veuen): punts en grups, sobre les mines.
    rng = np.random.default_rng(14)
    llums = np.zeros((H, W, 4))
    grup = (mines > 0.6) & (rng.random((H, W)) < 0.006)
    llums[grup] = [255, 196, 120, 255]
    gran = (mines > 0.68) & (rng.random((H, W)) < 0.02)
    llums[gran] = [255, 220, 160, 255]
    desa('ferrum', col, h + pla[..., 0] * -0.1, llums)


def lluna_tebia():
    P, lat = esfera()
    s = Soroll(21)
    h = s.fbm(P * 1.5, 6) * 0.6 + crateres(P, 70, 0.03, 0.28, 22) * 0.4
    col = rampa(s.fbm(P * 2.5 + 4, 5), [(0, '#3e3864'), (0.45, '#5b5288'), (0.6, '#8a82b4'), (1, '#b8b0d8')])
    sombra = np.clip((h - h.mean()) * 1.6, -0.35, 0.35)[..., None]
    col = col * (1 + sombra)
    # Els camps de gel d'aire (l'aire que encara hi queda, glaçat a les zones fredes): blanquinosos.
    gel = np.clip((Soroll(23).fbm(P * 2.2, 5) - 0.56) * 6, 0, 1) * np.clip(np.abs(lat) * 1.2, 0.2, 1)
    col = col * (1 - gel[..., None] * 0.7) + np.array([226, 236, 250]) * gel[..., None] * 0.7
    desa('lluna-tebia', col, h)


def helix():
    P, lat = esfera()
    s = Soroll(31)
    warp = s.fbm(P * np.array([3, 1, 3]) + 2, 5) - 0.5
    t = lat / np.pi + 0.5 + warp * 0.08
    bandes = 0.5 + 0.5 * np.sin(t * 46 + s.fbm(P * 4, 4) * 3)
    fina = 0.5 + 0.5 * np.sin(t * 140 + warp * 30)
    v = bandes * 0.75 + fina * 0.25
    col = rampa(v, [(0, '#6e2233'), (0.25, '#9c2f3a'), (0.45, '#c4564a'), (0.62, '#d9705a'), (0.8, '#e88a6a'), (1, '#f2b48a')])
    # L'ull: una tempesta ovalada, vermella, que gira.
    c = np.array([0.55, -0.32, 0.77])
    c /= np.linalg.norm(c)
    d = np.arccos(np.clip(P @ c, -1, 1))
    rel = P - c
    ang = np.arctan2(rel[..., 1], rel[..., 0] + rel[..., 2])
    ull = np.clip(1 - d / 0.24, 0, 1)
    espiral = 0.5 + 0.5 * np.sin(ang * 3 + d * 60)
    col = col * (1 - ull[..., None] * 0.85) + rampa(espiral * 0.7 + ull * 0.3, [(0, '#5a1420'), (0.5, '#c03a2e'), (1, '#ff9a6a')]) * ull[..., None] * 0.85
    desa('helix', col)


def lluna_gris():
    P, _ = esfera(512, 256)
    s = Soroll(41)
    h = s.fbm(P * 2, 5) * 0.4 + crateres(P, 120, 0.02, 0.3, 42) * 0.6
    col = rampa(s.fbm(P * 3, 4), [(0, '#4a4850'), (0.5, '#7a7680'), (1, '#a8a4ac')])
    col = col * (1 + np.clip((h - h.mean()) * 2, -0.4, 0.4))[..., None]
    global W, H
    w0, h0 = W, H
    W, H = 512, 256
    desa('lluna-gris', col, h)
    W, H = w0, h0


def terra2():
    P, lat = esfera(512, 256)
    s = Soroll(51)
    h = s.fbm(P * 1.6, 6)
    col = rampa(h, [(0, '#8a5a32'), (0.4, '#b5854e'), (0.6, '#d2a466'), (1, '#f0d49a')])
    # Els tres punts blancs de les Canonades, a l'equador.
    for lon in (0.4, 2.5, 4.4):
        c = np.array([-np.cos(lon), 0.05, np.sin(lon)])
        col[np.arccos(np.clip(P @ c, -1, 1)) < 0.03] = [250, 248, 240]
    global W, H
    w0, h0 = W, H
    W, H = 512, 256
    desa('terra2', col, h)
    W, H = w0, h0


if __name__ == '__main__':
    ferrum()
    lluna_tebia()
    helix()
    lluna_gris()
    terra2()
