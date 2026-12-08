#!/usr/bin/env python3
"""
La música de la intro de Vesper: game/intro/intro.ogg (estèreo, 42 s), feta a mida dels plans del vídeo
(game/intro/intro.json) i del títol del final. El joc la fa sonar amb el vídeo (vol/src/intro.ts).

Re menor, 80 negres per minut (un compàs, 3 s). Per trossos:

- 0–12 s, l'espai i la lluna: un pad lent i campanetes que arpegien l'acord, lluny, amb molt d'eco.
- 12–15,5 s, la Draga: fosc. Un Mi bemoll contra el Re, un pols greu i l'aire que xucla (soroll que puja).
- 15,5–31 s, el Moll 7: s'escalfa. Bombo suau, escombretes, baix i una guitarra que arpegia; des dels 18 s, el
  tema (una flauta càlida). Una mica de vent amb pols de fons.
- 31–37,5 s, la Gavina surt: el tema una octava amunt, el pad s'obre, plats i un redoble de timbales.
- 37,5–42 s, el títol: un cop greu i l'acord de Re major (el Fa sostingut del tema, que s'obre), que s'apaga.

Si canvien els plans del vídeo (munta.py), cal revisar els temps d'aquí. Tot sintetitzat, i sempre igual.

    python3 intro/musica.py

Cal python3 amb numpy, i ffmpeg.
"""
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
DUR = 42.0
OUT = Path(__file__).resolve().parents[1] / 'game' / 'intro' / 'intro.ogg'
N = int(SR * DUR)
rng = np.random.default_rng(7)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def tt(d):
    return np.arange(int(SR * d)) / SR


class Bus:
    """Una pista estèreo; `posa` hi suma un so (mono, amb panoràmica de -1 a 1) a partir d'un temps."""

    def __init__(self):
        self.x = np.zeros((2, N))

    def posa(self, t0, s, pan=0.0, vol=1.0):
        i = int(t0 * SR)
        if i >= N:
            return
        s = s[: N - i] * vol
        a = (pan + 1) * np.pi / 4
        self.x[0, i:i + len(s)] += s * np.cos(a)
        self.x[1, i:i + len(s)] += s * np.sin(a)


def filtre(x, lo=None, hi=None):
    """Passa-banda amb la FFT (talls suaus)."""
    spec = np.fft.rfft(x, axis=-1)
    f = np.fft.rfftfreq(x.shape[-1], 1 / SR)
    g = np.ones_like(f)
    if lo:
        g *= 1 / (1 + (lo / np.maximum(f, 1e-3)) ** 4)
    if hi:
        g *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(spec * g, n=x.shape[-1], axis=-1)


def reverb(x, segons, mescla):
    """Reverberació: convolució amb soroll que s'apaga (diferent a cada canal)."""
    n = int(SR * segons)
    out = np.empty_like(x)
    for c in range(2):
        ir = rng.standard_normal(n) * np.exp(-np.arange(n) / (SR * segons / 6.0))
        ir = filtre(ir, 200, 6000)
        ir /= np.sqrt(np.sum(ir ** 2))
        m = 1 << int(np.ceil(np.log2(x.shape[1] + n)))
        w = np.fft.irfft(np.fft.rfft(x[c], m) * np.fft.rfft(ir, m), m)[: x.shape[1]]
        out[c] = x[c] * (1 - mescla) + w * mescla
    return out


def env(d, a, r, caiguda=None):
    x = tt(d)
    e = np.minimum(1, x / max(a, 1e-4))
    if caiguda:
        e = e * np.exp(-x / caiguda)
    n = min(int(SR * r), len(e))
    if n:
        e[-n:] *= np.linspace(1, 0, n) ** 1.5
    return e


# ─── Instruments ─────────────────────────────────────────────────────────────

def serra(f, d, desafina=0.0):
    x = tt(d)
    ph = 2 * np.pi * f * (1 + desafina) * x + rng.uniform(0, 6.3)
    return sum(np.sin(k * ph) / k for k in range(1, 14)) * 0.6


def pad(notes, d, a=1.2, r=1.2):
    s = sum(serra(hz(m), d, dt) for m in notes for dt in (-0.004, 0.0, 0.0047))
    return s * env(d, a, r) / (3 * len(notes))


def campana(m, d=2.6):
    x = tt(d)
    f = hz(m)
    s = np.sin(2 * np.pi * f * x) + 0.35 * np.sin(2 * np.pi * f * 2.76 * x) * np.exp(-x * 3) + 0.15 * np.sin(2 * np.pi * f * 5.4 * x) * np.exp(-x * 6)
    return s * env(d, 0.004, 0.3, caiguda=0.9)


def pinça(m, d=1.4, brillant=1.0):
    """Una corda pinçada (guitarra, baix): harmònics que s'apaguen, els aguts abans."""
    x = tt(d)
    f = hz(m)
    s = sum(np.sin(2 * np.pi * f * k * x) * np.exp(-x * (1.5 + k * 1.6 / brillant)) / k ** 1.1 for k in range(1, 10))
    return s * env(d, 0.003, 0.15)


def flauta(m, d):
    """El tema: una flauta càlida (harmònics senars suaus), amb vibrato que arriba tard i una mica d'alè."""
    x = tt(d)
    vib = 1 + 0.006 * np.sin(2 * np.pi * 5.2 * x) * np.minimum(1, x / 0.6)
    ph = 2 * np.pi * np.cumsum(hz(m) * vib) / SR
    s = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.08 * np.sin(3 * ph)
    s += filtre(rng.standard_normal(len(x)), 1500, 5000) * 0.05
    return s * env(d, 0.07, min(0.25, d * 0.4))


def bombo(vol=1.0):
    x = tt(0.5)
    f = 45 + 80 * np.exp(-x * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 9) * vol


def escombreta(d=0.18):
    return filtre(rng.standard_normal(int(SR * d)), 3000, 11000) * env(d, 0.01, 0.1, caiguda=0.05)


def plat(d=3.5):
    return filtre(rng.standard_normal(int(SR * d)), 4000, 14000) * env(d, 0.002, 0.5, caiguda=0.9)


def timbal(m, vol=1.0):
    x = tt(0.6)
    f = hz(m) * (1 + 0.4 * np.exp(-x * 25))
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 7) + filtre(rng.standard_normal(len(x)), 200, 2000) * np.exp(-x * 30) * 0.3) * vol


# ─── L'harmonia ──────────────────────────────────────────────────────────────

ACORDS = [  # (des de, fins a, notes MIDI)
    (0.0, 3.0, [50, 57, 62, 64, 65]),       # Rem (add9)
    (3.0, 6.0, [46, 53, 57, 62, 65]),       # Sib maj7
    (6.0, 9.0, [43, 50, 57, 58, 62]),       # Solm9
    (9.0, 10.5, [45, 52, 57, 62, 64]),      # La sus4
    (10.5, 12.0, [45, 52, 57, 61, 64]),     # La
    (12.0, 15.5, [38, 50, 51, 55, 58]),     # la Draga: Re contra Mi bemoll
    (15.5, 18.0, [38, 50, 57, 60, 65]),     # Rem7
    (18.0, 21.0, [41, 53, 57, 60, 65]),     # Fa
    (21.0, 24.0, [36, 52, 55, 60, 64]),     # Do
    (24.0, 27.0, [43, 50, 55, 58, 62]),     # Solm
    (27.0, 30.0, [46, 53, 58, 62, 65]),     # Sib
    (30.0, 31.5, [45, 52, 57, 61, 64]),     # La
    (31.5, 33.0, [46, 53, 58, 62, 65]),     # Sib
    (33.0, 34.5, [48, 55, 60, 64, 67]),     # Do
    (34.5, 36.0, [50, 57, 62, 65, 69]),     # Rem
    (36.0, 37.5, [46, 53, 58, 62, 65]),     # Sib
    (37.5, 42.0, [38, 50, 57, 62, 66, 69]),  # Re major
]
TEMA = [  # (temps, nota, durada): la flauta
    (18.0, 69, 1.5), (19.5, 72, 0.75), (20.25, 69, 0.75),
    (21.0, 67, 2.25), (23.25, 64, 0.75),
    (24.0, 62, 0.75), (24.75, 67, 0.75), (25.5, 70, 1.5),
    (27.0, 69, 1.5), (28.5, 65, 0.75), (29.25, 62, 0.75),
    (30.0, 64, 1.5),
    (31.5, 74, 0.75), (32.25, 77, 0.75),
    (33.0, 76, 1.5), (34.5, 74, 1.5),
    (36.0, 77, 0.75), (36.75, 76, 0.75),
    (37.5, 78, 4.0),
]
BEAT = 0.75


def main():
    pads, camp, ritme, baix, guit, tema, aire = (Bus() for _ in range(7))

    # El pad: tot el temps, més fosc a l'espai i a la Draga, i s'obre quan surt la Gavina.
    for a, b, notes in ACORDS:
        d = b - a + 0.6
        vol = 0.5 if a < 15.5 else (0.38 if a < 31.0 else 0.55)
        pads.posa(a, pad(notes, d, a=0.9 if a else 2.5, r=1.0 if b < 42 else 3.5), -0.15, vol)
        pads.posa(a, pad([n + 12 for n in notes[2:]], d, a=1.2, r=1.0) * (1.0 if a >= 31 else 0.0), 0.25, 0.25)

    # Les campanetes: l'espai i la lluna, i un altre cop al títol.
    for a, b, notes in ACORDS:
        if not (a < 12.0 or a >= 37.5):
            continue
        pas = BEAT / 2
        k = 0
        tn = a
        while tn < min(b, 41.0) - 0.01:
            up = [n + 24 for n in notes[1:]]
            m = up[(k * 2 + (k // 4)) % len(up)]
            if rng.random() > 0.2 or a >= 37.5:
                v = 0.18 * min(1.0, 0.35 + tn / 10) if a < 12 else 0.16 * max(0.0, 1 - (tn - 37.5) / 4.5)
                camp.posa(tn, campana(m), rng.uniform(-0.6, 0.6), v)
            tn += pas
            k += 1

    # La Draga: un pols greu, i l'aire que xucla (soroll que puja de to i de volum).
    for i in range(int(3.5 / (BEAT / 2))):
        tn = 12.0 + i * BEAT / 2
        x = tt(0.35)
        baix.posa(tn, np.sin(2 * np.pi * hz(26) * x) * np.exp(-x * 8), 0, 0.55)
    baix.posa(12.0, timbal(33, 1.2), 0, 0.6)
    d = 3.8
    sw = rng.standard_normal(int(SR * d))
    trossos = np.array_split(sw, 24)
    sw = np.concatenate([filtre(tr, 200 + 120 * i, 600 + 260 * i) for i, tr in enumerate(trossos)])
    aire.posa(12.0, sw * np.linspace(0.05, 1, len(sw)) ** 2 * env(d, 0.5, 0.4), 0.3, 0.35)

    # El Moll 7: bombo, escombretes, baix i guitarra; i el vent amb pols.
    for a, b, notes in ACORDS:
        if not (15.5 <= a < 37.5):
            continue
        n_beats = int(round((b - a) / BEAT))
        for j in range(n_beats):
            tn = a + j * BEAT
            sortida = a >= 31.0
            if j % 2 == 0 or sortida:
                ritme.posa(tn, bombo(0.9 if j % 2 == 0 else 0.55), 0, 0.7)
            for h in (0, 1):
                ritme.posa(tn + h * BEAT / 2, escombreta(), 0.35 if h else -0.35, 0.10 if h else 0.06)
            # El baix: la fonamental al temps 1, i la quinta o l'octava a mig compàs.
            if j % 2 == 0:
                arrel = notes[0] if notes[0] < 48 else notes[0] - 12
                m = arrel if j % 4 == 0 else arrel + (7 if j % 4 == 2 else 12)
                baix.posa(tn, pinça(m - 12 if m > 40 else m, 1.4, 0.6), 0, 0.55)
            # La guitarra: corxeres amb les notes de l'acord.
            for h in (0, 1):
                m = notes[1 + ((j * 2 + h) % (len(notes) - 1))]
                guit.posa(tn + h * BEAT / 2, pinça(m + 12, 1.0, 1.4), 0.45, 0.13 if not sortida else 0.16)
    vent = filtre(rng.standard_normal(N), 300, 1600)
    vol_vent = np.interp(np.arange(N) / SR, [0, 14.5, 16.5, 30, 33, 38, 42], [0, 0, 0.11, 0.11, 0.05, 0, 0])
    lfo = 0.7 + 0.3 * np.sin(2 * np.pi * np.arange(N) / SR / 6.0)
    aire.posa(0, vent * vol_vent * lfo, -0.4, 1.0)

    # La sortida: plats i un redoble de timbales abans del títol.
    ritme.posa(31.5, plat(), -0.3, 0.16)
    for i in range(8):
        tn = 36.0 + i * BEAT / 4
        ritme.posa(tn, timbal(45 - (i // 2) * 2, 0.5 + i * 0.07), 0.2 - i * 0.05, 0.6)

    # El títol: el cop greu i el plat.
    x = tt(4.0)
    cop = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-x * 0.35) + 0 * x) / SR) * np.exp(-x * 1.1)
    baix.posa(37.5, cop, 0, 0.8)
    ritme.posa(37.5, plat(4.5), 0.3, 0.2)

    # El tema.
    for tn, m, d in TEMA:
        tema.posa(tn, flauta(m, d + 0.05), 0.05, 0.3 if tn < 31 else 0.34)

    mix = (reverb(pads.x, 4.0, 0.45) + reverb(camp.x, 5.0, 0.6) + reverb(ritme.x, 1.4, 0.2) + baix.x * 0.9
           + reverb(guit.x, 1.8, 0.3) + reverb(tema.x, 2.6, 0.35) + aire.x)
    mix = filtre(mix, 28, None)
    # Entra des del silenci i s'apaga al final.
    t_ = np.arange(N) / SR
    mix *= np.clip(t_ / 1.5, 0, 1) * np.clip((DUR - t_) / 2.0, 0, 1)
    mix = np.tanh(mix / np.max(np.abs(mix)) * 1.4) / np.tanh(1.4) * 0.89

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        w = Path(d) / 'intro.wav'
        with wave.open(str(w), 'wb') as f:
            f.setnchannels(2)
            f.setsampwidth(2)
            f.setframerate(SR)
            f.writeframes((mix.T * 32767).astype(np.int16).tobytes())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(w), '-c:a', 'libvorbis', '-q:a', '5', str(OUT)], check=True)
    print(f'{OUT}: {OUT.stat().st_size / 1e3:.0f} kB')


if __name__ == '__main__':
    main()
