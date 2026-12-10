#!/usr/bin/env python3
"""
La música del final de la temporada 1: game/final/final.ogg (estèreo, 28,5 s), a mida dels plans del vídeo
(game/final/final.json, munta.py --final) i del títol. Fa servir els instruments de musica.py (el mateix pad, les
campanetes, la guitarra i la flauta), i el mateix tema, que aquí acaba en Re major.

Re menor que s'obre a Re major, 80 negres per minut. Per trossos:

- 0–8 s, la mare: un brunzit greu que baixa i s'atura (els motors que s'apaguen), un pad fosc que es va obrint, i
  campanetes.
- 8–13 s, la pluja: soroll de pluja suau.
- 13–23 s, l'arribada: guitarra, bombo suau, escombretes, baix, i el tema de la intro a la flauta, que acaba en La.
- 23–28,5 s, el títol: el cop greu i l'acord de Re major, amb el Fa sostingut a la flauta, que s'apaga.

    python3 intro/musica_final.py
"""
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import musica as M  # noqa: E402

SR = M.SR
DUR = 28.5
M.DUR = DUR
M.N = N = int(SR * DUR)
OUT = Path(__file__).resolve().parents[1] / 'game' / 'final' / 'final.ogg'
rng = np.random.default_rng(11)
BEAT = M.BEAT

ACORDS = [  # (des de, fins a, notes MIDI)
    (0.0, 3.0, [38, 50, 53, 57, 62]),       # Rem, fosc
    (3.0, 5.5, [46, 53, 57, 62, 65]),       # Sib maj7
    (5.5, 8.0, [43, 50, 57, 58, 62]),       # Solm9
    (8.0, 11.0, [41, 53, 57, 60, 65]),      # Fa
    (11.0, 13.0, [36, 52, 55, 60, 64]),     # Do
    (13.0, 16.0, [41, 53, 57, 60, 65]),     # Fa
    (16.0, 19.0, [36, 52, 55, 60, 64]),     # Do
    (19.0, 20.5, [43, 50, 55, 58, 62]),     # Solm
    (20.5, 21.25, [43, 50, 55, 59, 62]),    # Sol (major: s'obre)
    (21.25, 23.0, [45, 52, 57, 61, 64]),    # La
    (23.0, 28.5, [38, 50, 57, 62, 66, 69]),  # Re major
]
TEMA = [  # (temps, nota, durada): la flauta (el tema de la intro)
    (13.0, 69, 1.5), (14.5, 72, 0.75), (15.25, 69, 0.75),
    (16.0, 67, 2.25), (18.25, 64, 0.75),
    (19.0, 62, 0.75), (19.75, 67, 0.75), (20.5, 71, 0.75),
    (21.25, 73, 1.75),
    (23.0, 78, 4.5),
]


def main():
    pads, camp, ritme, baix, guit, tema, aire = (M.Bus() for _ in range(7))

    for a, b, notes in ACORDS:
        d = b - a + 0.6
        vol = 0.42 if a < 3.0 else (0.5 if a < 13.0 else 0.4)
        pads.posa(a, M.pad(notes, d, a=0.9 if a else 2.0, r=1.0 if b < DUR else 3.5), -0.15, vol)
        pads.posa(a, M.pad([n + 12 for n in notes[2:]], d, a=1.2, r=1.0) * (1.0 if a >= 8.0 else 0.0), 0.25, 0.2)

    # La Draga que s'apaga: un brunzit greu que baixa de to i s'atura.
    x = M.tt(3.6)
    f = 62 * np.exp(-x * 0.55)
    brunzit = (np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.3 * np.sin(4 * np.pi * np.cumsum(f) / SR)) * np.clip(1 - x / 3.6, 0, 1) ** 1.5
    baix.posa(0.3, brunzit, 0, 0.5)

    # Les campanetes: de la mare fins al preu, i al títol.
    for a, b, notes in ACORDS:
        if not (3.0 <= a < 13.0 or a >= 23.0):
            continue
        pas = BEAT / 2
        k = 0
        tn = a
        while tn < min(b, DUR - 1.0) - 0.01:
            up = [n + 24 for n in notes[1:]]
            m = up[(k * 2 + (k // 4)) % len(up)]
            if rng.random() > 0.25 or a >= 23.0:
                v = 0.16 if a < 23.0 else 0.15 * max(0.0, 1 - (tn - 23.0) / 4.5)
                camp.posa(tn, M.campana(m), rng.uniform(-0.6, 0.6), v)
            tn += pas
            k += 1

    # La pluja: soroll suau, filtrat, des de la Lluna Gris fins que entra el ritme.
    pluja = M.filtre(rng.standard_normal(N), 1200, 7000)
    gotes = (rng.random(N) > 0.9993).astype(float)
    gotes = M.filtre(gotes, 2500, 9000) * 6
    vol_pluja = np.interp(np.arange(N) / SR, [0, 8.0, 9.5, 12.0, 14.5, DUR], [0, 0, 0.05, 0.05, 0, 0])
    aire.posa(0, (pluja + gotes) * vol_pluja, 0.2, 1.0)

    # La guitarra, el ritme i el baix, des de l'arribada.
    for a, b, notes in ACORDS:
        if not (13.0 <= a < 23.0):
            continue
        n_beats = int(round((b - a) / BEAT))
        for j in range(n_beats):
            tn = a + j * BEAT
            if a >= 13.0:
                if j % 2 == 0:
                    ritme.posa(tn, M.bombo(0.9), 0, 0.6)
                for h in (0, 1):
                    ritme.posa(tn + h * BEAT / 2, M.escombreta(), 0.35 if h else -0.35, 0.10 if h else 0.06)
                if j % 2 == 0:
                    arrel = notes[0] if notes[0] < 48 else notes[0] - 12
                    m = arrel if j % 4 == 0 else arrel + (7 if j % 4 == 2 else 12)
                    baix.posa(tn, M.pinça(m - 12 if m > 40 else m, 1.4, 0.6), 0, 0.5)
            for h in (0, 1):
                m = notes[1 + ((j * 2 + h) % (len(notes) - 1))]
                guit.posa(tn + h * BEAT / 2, M.pinça(m + 12, 1.0, 1.4), 0.45, 0.12)

    # L'arribada: un plat quan la Cantimplora entra; el títol: el cop greu i el plat.
    ritme.posa(13.0, M.plat(), -0.3, 0.12)
    x = M.tt(4.0)
    cop = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-x * 0.35)) / SR) * np.exp(-x * 1.1)
    baix.posa(23.0, cop, 0, 0.75)
    ritme.posa(23.0, M.plat(4.5), 0.3, 0.18)

    for tn, m, d in TEMA:
        tema.posa(tn, M.flauta(m, d + 0.05), 0.05, 0.3)

    mix = (M.reverb(pads.x, 4.0, 0.45) + M.reverb(camp.x, 5.0, 0.6) + M.reverb(ritme.x, 1.4, 0.2) + baix.x * 0.9
           + M.reverb(guit.x, 1.8, 0.3) + M.reverb(tema.x, 2.6, 0.35) + aire.x)
    mix = M.filtre(mix, 28, None)
    t_ = np.arange(N) / SR
    mix *= np.clip(t_ / 1.0, 0, 1) * np.clip((DUR - t_) / 2.5, 0, 1)
    mix = np.tanh(mix / np.max(np.abs(mix)) * 1.4) / np.tanh(1.4) * 0.89

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        w = Path(d) / 'final.wav'
        with wave.open(str(w), 'wb') as fw:
            fw.setnchannels(2)
            fw.setsampwidth(2)
            fw.setframerate(SR)
            fw.writeframes((mix.T * 32767).astype(np.int16).tobytes())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(w), '-c:a', 'libvorbis', '-q:a', '5', str(OUT)], check=True)
    print(f'{OUT}: {OUT.stat().st_size / 1e3:.0f} kB')


if __name__ == '__main__':
    main()
