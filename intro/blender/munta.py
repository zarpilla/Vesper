#!/usr/bin/env python3
"""
Munta la intro: els fotogrames de cada pla (sortida/<pla>/NNNN.png, els fan espai.py i moll.py) en un sol vídeo, amb
fosos encadenats entre plans i fosa des del negre i cap al negre. Fa:

  game/intro/intro.mp4   — H.264, 1280×536, 24 fps, sense so (el so el fa el joc)
  game/intro/intro.json  — quan comença i acaba cada pla (segons), per posar-hi el text del narrador

    python3 intro/blender/munta.py

(Els fons dels hangars del joc no són aquí: els fa render_hangars.sh.)
"""
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / 'sortida'
GAME = HERE.parents[1] / 'game'
PLANS = ['sistema', 'lluna', 'draga', 'moll', 'pilot', 'surt']
ID = dict(zip(PLANS, ['system', 'moon', 'draga', 'moll', 'pilot', 'leave']))   # com els anomena el joc (vol/src/intro.ts)
FPS = 24
FOSA = 1.0          # segons de cada fosa encadenada

def main():
    durades = []
    for p in PLANS:
        n = len(sorted((OUT / p).glob('[0-9][0-9][0-9][0-9].png')))
        if not n:
            sys.exit(f'falta el pla {p} (sortida/{p}/)')
        durades.append(n / FPS)
    args = ['ffmpeg', '-y', '-loglevel', 'error']
    for p in PLANS:
        args += ['-framerate', str(FPS), '-start_number', '1', '-i', str(OUT / p / '%04d.png')]
    # Els fosos encadenats (xfade): cada pla comença FOSA segons abans que acabi l'anterior.
    filtres, prev, t = [], '[0:v]', durades[0]
    plans = [{'id': ID[PLANS[0]], 't0': 0.0, 't1': durades[0]}]
    for i in range(1, len(PLANS)):
        off = t - FOSA
        out = f'[v{i}]'
        filtres.append(f'{prev}[{i}:v]xfade=transition=fade:duration={FOSA}:offset={off:.3f}{out}')
        plans.append({'id': ID[PLANS[i]], 't0': round(off, 3), 't1': round(off + durades[i], 3)})
        prev, t = out, off + durades[i]
    total = t
    filtres.append(f'{prev}fade=t=in:st=0:d=1.2,fade=t=out:st={total - 1.4:.3f}:d=1.4,format=yuv420p[v]')
    dest = GAME / 'intro'
    dest.mkdir(parents=True, exist_ok=True)
    args += ['-filter_complex', ';'.join(filtres), '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23',
             '-movflags', '+faststart', str(dest / 'intro.mp4')]
    subprocess.run(args, check=True)
    (dest / 'intro.json').write_text(json.dumps({'duration': round(total, 3), 'shots': plans}, indent=2) + '\n')
    print(f'intro.mp4: {total:.1f} s, {(dest / "intro.mp4").stat().st_size / 1e6:.1f} MB')

if __name__ == '__main__':
    main()
