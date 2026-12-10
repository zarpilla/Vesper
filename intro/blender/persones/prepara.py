#!/usr/bin/env python3
"""
Les persones de la intro: models i animacions de Microsoft Rocketbox (llicència MIT, vegeu LLICENCIA.md), d'una
versió fixa del repositori. Aquest script els descarrega a persones/cache/ (fora de git) i hi prepara les textures:
les repinta perquè la roba sigui la dels nostres personatges (l'Iri i la Vet, com a Aigua Verne; la pilot, amb la
granota crema i el corall de la Bessona) i les redueix a 1024 px en JPG.

    python3 intro/blender/persones/prepara.py

(Es pot tornar a fer: el que ja hi és no es torna a descarregar. Les textures es tornen a fer sempre.)
"""
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

AQUI = Path(__file__).resolve().parent
CACHE = AQUI / 'cache'
VERSIO = '0943055db6ec570bcef9f2c8b41c9e5467c808f9'      # Microsoft-Rocketbox, el commit que es fa servir
RAW = f'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/{VERSIO}/Assets'
MIDA = 1024

# Els models: (carpeta de Rocketbox, prefix de les textures, peces de textura)
MODELS = {
    'iri': ('Adults/Female_Adult_07', 'f007', ('body', 'head', 'opacity')),
    'vet': ('Professions/Construction_Female_01', 'f101', ('body', 'head')),
    'pilot': ('Professions/Pilot_Female_02', 'f169', ('body', 'head')),
    # La gent del Moll 7 (el final de temporada): la roba de Rocketbox, tal com és.
    'obrer1': ('Professions/Construction_Male_01', 'm111', ('body', 'head', 'opacity')),
    'obrer2': ('Professions/Construction_Male_04', 'm103', ('body', 'head')),
    'home': ('Adults/Male_Adult_03', 'm004', ('body', 'head', 'opacity')),
    'dona': ('Adults/Female_Adult_02', 'f002', ('body', 'head', 'opacity')),
    'dona2': ('Adults/Female_Adult_05', 'f005', ('body', 'head', 'opacity')),
    'pilot2': ('Professions/Pilot_Male_01', 'm150', ('body', 'head')),
}
# Les animacions (sense desplaçament: «static»; amb el desplaçament del cos per terra: «xy»)
ANIMS = {
    'static': ['f_gestic_talk_self-assured_01', 'f_gestic_presentation_right_01', 'f_gestic_listen_accept_02',
               'f_gestic_listen_neutral_01', 'f_idle_dust_01', 'f_idle_neutral_01', 'f_idle_look_around_02',
               'f_hold_bag_idle_01', 'f_gestic_talk_relaxed_01', 'f_wave_01', 'f_wave_02', 'f_idle_breathe_01',
               'f_gestic_listen_relaxed_01', 'f_hold_bag_listen', 'f_gestic_talk_neutral_02',
               'f_idle_neutral_02', 'f_idle_neutral_04',
               # (el final de temporada: la gent que celebra)
               'f_cheer_01', 'f_cheer_02', 'f_cheer_03', 'f_cheer_04', 'f_cheer_05', 'f_claphands_01', 'f_claphands_02',
               'm_cheer_01', 'm_cheer_03', 'm_cheer_04', 'm_cheer_05', 'm_claphands_01', 'm_claphands_02', 'm_wave_01',
               'm_wave_02', 'm_idle_neutral_01', 'm_idle_neutral_02'],
    'xy': ['f_walk_self-assured', 'f_walk_stop'],
}


def baixa(url, desti):
    if desti.exists() and desti.stat().st_size > 0:
        return
    desti.parent.mkdir(parents=True, exist_ok=True)
    print('baixo', url)
    tmp = desti.with_suffix(desti.suffix + '.part')
    with urllib.request.urlopen(url.replace(' ', '%20')) as r, open(tmp, 'wb') as f:
        f.write(r.read())
    tmp.rename(desti)


# ─── Repintar ────────────────────────────────────────────────────────────────

def hexrgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def lum(a):
    return a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114


def to_sat(a):
    """El to (graus) i la saturació de cada píxel."""
    mx, mn = a.max(2), a.min(2)
    d = np.maximum(mx - mn, 1e-6)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, (mx - mn) / np.maximum(mx, 1e-6)


def regio(a, x0, y0, x1, y1):
    """Una màscara amb un rectangle de la textura (en fraccions, des de dalt a l'esquerra)."""
    h, w = a.shape[:2]
    m = np.zeros((h, w), bool)
    m[int(y0 * h):int(y1 * h), int(x0 * w):int(x1 * w)] = True
    return m


def suavitza(m, r=2):
    """La màscara, amb la vora una mica esvaïda (perquè el canvi de color no faci serra)."""
    f = m.astype(np.float32)
    for _ in range(r):
        f = (f + np.roll(f, 1, 0) + np.roll(f, -1, 0) + np.roll(f, 1, 1) + np.roll(f, -1, 1)) / 5
    return np.maximum(f, m.astype(np.float32) * 0.999)


def retenyeix(a, m, color, contrast=1.0, llum=1.0):
    """Pinta la zona `m` del color `color`, conservant-hi el detall (les arrugues, les costures, l'ombra): cada píxel
    pren el color multiplicat per la seva lluminositat relativa a la mitjana de la zona."""
    if not m.any():
        return a
    L = lum(a)
    mitja = max(1.0, float(L[m].mean()))
    rel = (L / mitja) ** contrast
    nou = np.clip(hexrgb(color)[None, None, :] * rel[..., None] * llum, 0, 255)
    f = suavitza(m)[..., None]
    return a * (1 - f) + nou * f


def densa(m, r=14, llindar=0.6):
    """Treu les taques soltes d'una màscara: un píxel hi és si al seu voltant (un quadrat de 2r+1) n'hi ha prou."""
    f = np.pad(m.astype(np.float64), r + 1, mode='edge').cumsum(0).cumsum(1)
    k = 2 * r + 1
    s = f[k:, k:] - f[:-k, k:] - f[k:, :-k] + f[:-k, :-k]
    return (s[:m.shape[0], :m.shape[1]] / (k * k)) > llindar


def to_pell(a, m, factor):
    """Enfosqueix la pell (la zona `m`) multiplicant cada canal."""
    f = suavitza(m)[..., None]
    return a * (1 - f) + np.clip(a * np.array(factor, np.float32), 0, 255) * f


def repinta(qui, peca, a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    L = lum(a)
    if qui == 'iri' and peca == 'body':
        a = retenyeix(a, (b > r + 3) & (L > 12), '#4a5232', 1.1, 0.75)                    # els texans: verd oliva
        a = retenyeix(a, (r > 1.6 * g) & (r > 90) & regio(a, 0.35, 0.4, 0.65, 0.75), '#d8c8a8')   # el mocador: crema
    elif qui == 'vet' and peca == 'body':
        groc = (r > 120) & (g > 100) & (b < 0.6 * g)
        blau = (b > r + 25) & (b > g)
        granota = '#%02x%02x%02x' % tuple(int(x) for x in a[blau].mean(0)) if blau.any() else '#28408a'
        a = retenyeix(a, groc & ~regio(a, 0, 0.78, 1, 1), granota, 1.0, 0.85)       # l'armilla: blau de granota
        franges = (np.max(a, 2) - np.min(a, 2) < 45) & (L > 100) & regio(a, 0.28, 0, 0.72, 0.7)
        a = retenyeix(a, franges, granota, 0.6, 0.85)                                # les franges reflectants
        a = retenyeix(a, groc & regio(a, 0, 0.78, 1, 1), '#5a3a22', 1.0)             # els guants: cuir
    elif qui == 'vet' and peca == 'head':
        to, sat = to_sat(a)
        ros = (to > 25.5) & (to < 55) & (sat > 0.2) & (L > 50)                       # el cabell ros (la pell és més vermella)
        ros = densa(ros) & ((to > 24) | (L < 60))
        a = retenyeix(a, ros, '#1a1412', 1.4)                                        # negre
        pell = (r > g) & (g > b) & ~ros & (L > 40)
        a = to_pell(a, pell, (0.72, 0.6, 0.5))                                       # la pell, més morena
    elif qui == 'pilot' and peca == 'body':
        blanc = (L > 140) & (np.max(a, 2) - np.min(a, 2) < 30)
        a = retenyeix(a, blanc, '#e4d8c0', 1.0)                                      # la camisa: crema
        negre = (L < 55) & (np.max(a, 2) - np.min(a, 2) < 18) & regio(a, 0, 0.5, 1, 1) & ~regio(a, 0.34, 0.85, 0.66, 1)
        a = retenyeix(a, negre, '#d8ccb2', 0.5)                                      # els pantalons: crema
        or_ = (r > 130) & (g > 90) & (b < 0.55 * g)
        a = retenyeix(a, or_, '#e06a4a', 1.0)                                        # els galons: corall
    return a


def textures(qui, carpeta, prefix, peces):
    d = CACHE / qui
    for peca in peces:
        for tipus in (('color',) if peca == 'opacity' else ('color', 'normal')):
            nom = f'{prefix}_{peca}_{tipus}.tga'
            orig = d / 'orig' / nom
            baixa(f'{RAW}/Avatars/{carpeta}/Textures/{nom}', orig)
            im = Image.open(orig)
            alfa = im.getchannel('A') if im.mode == 'RGBA' else None
            a = np.asarray(im.convert('RGB'), dtype=np.float32)
            if tipus == 'color':
                a = repinta(qui, peca, a)
            out = Image.fromarray(a.astype(np.uint8)).resize((MIDA, MIDA), Image.LANCZOS)
            if alfa is not None:
                out.putalpha(alfa.resize((MIDA, MIDA), Image.LANCZOS))
                out.save(d / f'{peca}_{tipus}.png')
            else:
                out.save(d / f'{peca}_{tipus}.jpg', quality=90)


def main():
    for qui, (carpeta, prefix, peces) in MODELS.items():
        model = carpeta.split('/')[-1]
        baixa(f'{RAW}/Avatars/{carpeta}/Export/{model}.fbx', CACHE / qui / 'model.fbx')
        textures(qui, carpeta, prefix, peces)
    for tipus, noms in ANIMS.items():
        for n in noms:
            baixa(f'{RAW}/Animations/all_animations_max_motextr_{tipus}/{n}.max.fbx', CACHE / 'anim' / f'{n}_{tipus}.fbx')
    print('fet:', CACHE)


if __name__ == '__main__':
    sys.exit(main())
