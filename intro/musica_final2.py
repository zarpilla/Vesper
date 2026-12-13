#!/usr/bin/env python3
"""
La música del final de la temporada 2: game/final2/final2.ogg (estèreo, 46 s), a mida dels plans del vídeo
(game/final2/final2.json, temporada2_munta.py --bo) i del títol. Són els instruments i el tema de la temporada 1
(musica.py i musica_final.py), més llargs. 80 negres per minut. Per trossos:

- 0–6,3 s, la Draga encallada: un pad fosc i un batec greu que s'espaia.
- 6,3–13,2 s, els peatges s'apaguen: un brunzit que baixa de to i s'atura, i campanetes.
- 13,2–29,7 s, la ruta franca i la Fira: guitarra, bombo suau, escombretes, baix, i el tema a la flauta.
- 29,7–39,7 s, la ràdio: gairebé res (un pad lluny), perquè se senti el senyal d'Hèlix (el soroll el fa el joc).
- 39,7–46 s, el títol: el cop greu i l'acord de Re major, que s'apaga.

    python3 intro/musica_final2.py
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
DUR = 46.0
M.DUR = DUR
M.N = N = int(SR * DUR)
OUT = Path(__file__).resolve().parents[1] / 'game' / 'final2' / 'final2.ogg'
rng = np.random.default_rng(22)
BEAT = M.BEAT
CAMI, RADIO, TITOL = 13.2, 29.7, 39.7      # quan comencen la ruta franca, la ràdio i el títol

FA, DO, SOLM, LA = [41, 53, 57, 60, 65], [36, 52, 55, 60, 64], [43, 50, 55, 58, 62], [45, 52, 57, 61, 64]
ACORDS = [  # (des de, fins a, notes MIDI)
    (0.0, 3.3, [38, 50, 53, 57, 62]),            # Rem, fosc
    (3.3, 6.3, [46, 53, 57, 62, 65]),            # Sib maj7
    (6.3, 9.8, [43, 50, 57, 58, 62]),            # Solm9
    (9.8, CAMI, DO),
    (CAMI, 16.2, FA), (16.2, 19.2, DO), (19.2, 22.2, SOLM), (22.2, 25.2, FA), (25.2, 28.2, DO), (28.2, RADIO, LA),
    (RADIO, 35.0, [38, 50, 53, 57, 62]),         # Rem
    (35.0, 38.2, [46, 53, 57, 62, 65]),          # Sib maj7
    (38.2, TITOL, LA),
    (TITOL, DUR, [38, 50, 57, 62, 66, 69]),      # Re major
]
TEMA = [  # (temps des de CAMI, nota, durada): la flauta (el tema de la intro, i la resposta)
    (0.0, 69, 1.5), (1.5, 72, 0.75), (2.25, 69, 0.75),
    (3.0, 67, 2.25), (5.25, 64, 0.75),
    (6.0, 62, 0.75), (6.75, 67, 0.75), (7.5, 70, 1.5),
    (9.0, 69, 1.5), (10.5, 72, 0.75), (11.25, 77, 0.75),
    (12.0, 76, 2.25), (14.25, 74, 0.75),
    (15.0, 73, 1.5),
    (TITOL - CAMI, 78, 4.8),
]


def main():
    pads, camp, ritme, baix, guit, tema = (M.Bus() for _ in range(6))

    for a, b, notes in ACORDS:
        d = b - a + 0.6
        radio = RADIO <= a < TITOL
        vol = 0.2 if radio else (0.48 if a < CAMI else 0.4)
        pads.posa(a, M.pad(notes, d, a=0.9 if a else 2.0, r=1.0 if b < DUR else 3.5), -0.15, vol)
        if a >= 9.8 and not radio:
            pads.posa(a, M.pad([n + 12 for n in notes[2:]], d, a=1.2, r=1.0), 0.25, 0.2)

    # La Draga, encallada: un batec greu cada cop més espaiat i més fluix.
    for tn, v in ((0.6, 0.5), (1.9, 0.42), (3.5, 0.34), (5.5, 0.24)):
        baix.posa(tn, M.bombo(1.0), 0, v)

    # Els peatges: un brunzit greu que baixa de to i s'atura.
    x = M.tt(4.4)
    fase = np.cumsum(74 * np.exp(-x * 0.45)) / SR
    brunzit = (np.sin(2 * np.pi * fase) + 0.3 * np.sin(4 * np.pi * fase)) * np.clip(x / 0.5, 0, 1) * np.clip(1 - x / 4.4, 0, 1) ** 1.3
    baix.posa(6.6, brunzit, 0, 0.45)

    # Les campanetes: mentre s'apaguen els peatges, i al títol.
    for a, b, notes in ACORDS:
        if not (6.3 <= a < CAMI or a >= TITOL):
            continue
        k, tn = 0, a
        while tn < min(b, DUR - 1.0) - 0.01:
            up = [n + 24 for n in notes[1:]]
            m = up[(k * 2 + (k // 4)) % len(up)]
            if rng.random() > 0.25 or a >= TITOL:
                v = 0.14 if a < TITOL else 0.15 * max(0.0, 1 - (tn - TITOL) / 4.8)
                camp.posa(tn, M.campana(m), rng.uniform(-0.6, 0.6), v)
            tn += BEAT / 2
            k += 1

    # La guitarra, el ritme i el baix: la ruta franca i la Fira.
    for a, b, notes in ACORDS:
        if not (CAMI <= a < RADIO):
            continue
        for j in range(int(round((b - a) / BEAT))):
            tn = a + j * BEAT
            if j % 2 == 0:
                ritme.posa(tn, M.bombo(0.9), 0, 0.6)
                arrel = notes[0] if notes[0] < 48 else notes[0] - 12
                m = arrel + (0 if j % 4 == 0 else 7)
                baix.posa(tn, M.pinça(m - 12 if m > 40 else m, 1.4, 0.6), 0, 0.5)
            for h in (0, 1):
                ritme.posa(tn + h * BEAT / 2, M.escombreta(), 0.35 if h else -0.35, 0.10 if h else 0.06)
                m = notes[1 + ((j * 2 + h) % (len(notes) - 1))]
                guit.posa(tn + h * BEAT / 2, M.pinça(m + 12, 1.0, 1.4), 0.45, 0.12)

    ritme.posa(CAMI, M.plat(), -0.3, 0.12)
    x = M.tt(4.0)
    cop = np.sin(2 * np.pi * np.cumsum(70 * np.exp(-x * 0.35)) / SR) * np.exp(-x * 1.1)
    baix.posa(TITOL, cop, 0, 0.75)
    ritme.posa(TITOL, M.plat(4.5), 0.3, 0.18)

    for tn, m, d in TEMA:
        tema.posa(CAMI + tn, M.flauta(m, d + 0.05), 0.05, 0.3)

    mix = (M.reverb(pads.x, 4.0, 0.45) + M.reverb(camp.x, 5.0, 0.6) + M.reverb(ritme.x, 1.4, 0.2) + baix.x * 0.9
           + M.reverb(guit.x, 1.8, 0.3) + M.reverb(tema.x, 2.6, 0.35))
    mix = M.filtre(mix, 28, None)
    t_ = np.arange(N) / SR
    mix *= np.clip(t_ / 1.0, 0, 1) * np.clip((DUR - t_) / 2.5, 0, 1)
    mix = np.tanh(mix / np.max(np.abs(mix)) * 1.4) / np.tanh(1.4) * 0.89

    OUT.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as d:
        w = Path(d) / 'final2.wav'
        with wave.open(str(w), 'wb') as fw:
            fw.setnchannels(2)
            fw.setsampwidth(2)
            fw.setframerate(SR)
            fw.writeframes((mix.T * 32767).astype(np.int16).tobytes())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(w), '-c:a', 'libvorbis', '-q:a', '5', str(OUT)], check=True)
    print(f'{OUT}: {OUT.stat().st_size / 1e3:.0f} kB')


if __name__ == '__main__':
    main()
