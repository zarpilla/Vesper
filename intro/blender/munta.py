#!/usr/bin/env python3
"""
Munta la intro: els fotogrames de cada pla (sortida/<pla>/NNNN.png, els fan espai.py i moll.py) en un sol vídeo, amb
fosos encadenats entre plans i fosa des del negre i cap al negre. Fa:

  game/intro/intro.mp4   — H.264, 1280×536, 24 fps, sense so (el so el fa el joc)
  game/intro/intro.json  — quan comença i acaba cada pla (segons), per posar-hi el text del narrador

    python3 games/vesper/intro/blender/munta.py           (la intro i la sala)
    python3 games/vesper/intro/blender/munta.py --sala    (només la sala)

I la sala del joc (game/sales/terra2-hangar/): fons.jpg i sala.json, de sortida/sala/, i l'animació dels llums de la
plataforma (llums.jpg: una tira de fotogrames d'un tros del fons), de sortida/sala-llums/.
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE / 'sortida'
GAME = HERE.parents[1] / 'game'
PLANS = ['sistema', 'lluna', 'draga', 'moll', 'pilot', 'surt']
FPS = 24
FOSA = 1.0          # segons de cada fosa encadenada
AMAGATS = {'anunci'}  # coses de la sala que no es veuen des de la càmera de la sala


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
    plans = [{'id': PLANS[0], 't0': 0.0, 't1': durades[0]}]
    for i in range(1, len(PLANS)):
        off = t - FOSA
        out = f'[v{i}]'
        filtres.append(f'{prev}[{i}:v]xfade=transition=fade:duration={FOSA}:offset={off:.3f}{out}')
        plans.append({'id': PLANS[i], 't0': round(off, 3), 't1': round(off + durades[i], 3)})
        prev, t = out, off + durades[i]
    total = t
    filtres.append(f'{prev}fade=t=in:st=0:d=1.2,fade=t=out:st={total - 1.4:.3f}:d=1.4,format=yuv420p[v]')
    dest = GAME / 'intro'
    dest.mkdir(parents=True, exist_ok=True)
    args += ['-filter_complex', ';'.join(filtres), '-map', '[v]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '23',
             '-movflags', '+faststart', str(dest / 'intro.mp4')]
    subprocess.run(args, check=True)
    (dest / 'intro.json').write_text(json.dumps({'durada': round(total, 3), 'plans': plans}, indent=1) + '\n')
    print(f'intro.mp4: {total:.1f} s, {(dest / "intro.mp4").stat().st_size / 1e6:.1f} MB')
    sala()


def sala():
    # La sala: el fons (jpg) i on és cada cosa. Les persones són dins del fons (a contrallum): no hi ha sprites.
    meta = json.loads((OUT / 'sala' / 'meta.json').read_text())
    sala = GAME / 'sales' / 'terra2-hangar'
    Image.open(OUT / 'sala' / 'fons.png').convert('RGB').save(sala / 'fons.jpg', quality=88)
    (sala / 'fons.png').unlink(missing_ok=True)
    shutil.rmtree(sala / 'personatges', ignore_errors=True)
    # (l'anunci de la Kessel, des d'aquest pla, queda darrere la Cantimplora: no s'hi pot clicar)
    things = {k: {'rect': v} for k, v in meta['things'].items() if k not in AMAGATS}
    anims = {}
    # Els llums de la plataforma de la Gavina: una roda de llum (un tros del fons, en una tira, en bucle).
    ll = OUT / 'sala-llums'
    fots = sorted(ll.glob('[0-9][0-9][0-9][0-9].png'))
    if fots:
        m = json.loads((ll / 'meta.json').read_text())
        x0, y0, x1, y1 = m['rect']
        w, h = x1 - x0, y1 - y0
        tira = Image.new('RGB', (w * len(fots), h))
        for i, p in enumerate(fots):
            tira.paste(Image.open(p).convert('RGB').resize((w, h)), (i * w, 0))
        tira.save(sala / 'llums.jpg', quality=88)
        anims['llums'] = {'frames': len(fots), 'ms': 110, 'fitxer': 'llums.jpg', 'rect': m['rect']}
    (sala / 'sala.json').write_text(json.dumps({'w': meta['w'], 'h': meta['h'], 'fons': 'fons.jpg', 'realista': True, 'anims': anims,
                                                'things': things, 'gent': {}}, indent=1) + '\n')
    print('sala: fons.jpg, sala.json' + (', llums.jpg' if anims else ''))


if __name__ == '__main__':
    if '--sala' in sys.argv:
        sala()
    else:
        main()
