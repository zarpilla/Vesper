#!/usr/bin/env python3
"""
Munta els esborranys de la temporada 2 (els plans de temporada2.py, segons temporada2.json): els plans un darrere
l'altre amb fosos, el text de la narradora, el número i el nom de cada pla a dalt, i la música de la temporada 1 de
referència. Deixa sortida/esborrany/t2-intro.mp4 i t2-final.mp4, i una làmina de cada un (t2-*.jpg).

    python3 temporada2_munta.py [intro | final]
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE / 'sortida' / 'esborrany'
GUIO = json.loads((HERE / 'temporada2.json').read_text(encoding='utf-8'))
FPS, FOSA = 6, 0.7
LLETRA = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'


def munta(quin, v, tmp):
    plans = v['plans']
    args, filtres, txt = ['ffmpeg', '-y', '-loglevel', 'error'], [], []

    def escriu(text, mida, x, y, t0, t1, fosa=0.35, color='white'):
        f = tmp / f'{quin}{len(txt)}.txt'
        f.write_text(text, encoding='utf-8')
        a = f"if(lt(t,{t0 + fosa:.2f}),(t-{t0:.2f})/{fosa},if(gt(t,{t1 - fosa:.2f}),({t1:.2f}-t)/{fosa},1))"
        txt.append(f"drawtext=fontfile={LLETRA}:textfile={f}:expansion=none:fontsize={mida}:fontcolor={color}:borderw=2:bordercolor=black@0.7:"
                   f"x={x}:y={y}:alpha='clip({a},0,1)':enable='between(t,{t0:.2f},{t1:.2f})'")

    t, durs = 0.0, []
    for i, p in enumerate(plans):
        d = OUT / f"t2-{p['id']}"
        n = len(list(d.glob('[0-9][0-9][0-9][0-9].png')))
        if not n:
            sys.exit(f'falta el pla {p["id"]} ({d})')
        durs.append(n / FPS)
        args += ['-framerate', str(FPS), '-pattern_type', 'glob', '-i', str(d / '????.png')]
        filtres.append(f'[{i}:v]scale=1280:536:flags=lanczos,fps=24,settb=AVTB[e{i}]')
        escriu(f"{i + 1} · {p['nom']}", 15, 16, 14, t, t + durs[i] - FOSA, 0.1, 'white@0.6')
        for a, b, s in p['text']:
            escriu(s, 25, '(w-text_w)/2', 'h-62', t + a, min(t + b, t + durs[i]))
        t += durs[i] - FOSA
    total = t + FOSA
    escriu(v['titol'][0], 76, '(w-text_w)/2', f"{v.get('titol_y', 0.42)}*h-text_h/2", total - 4.0, total - 0.3, 0.7)
    escriu(v['titol'][1], 27, '(w-text_w)/2', f"{v.get('titol_y', 0.42)}*h+64", total - 3.5, total - 0.3, 0.7)
    prev, off = '[e0]', 0.0
    for i in range(1, len(plans)):
        off += durs[i - 1] - FOSA
        filtres.append(f'{prev}[e{i}]xfade=transition=fade:duration={FOSA}:offset={off:.3f}[v{i}]')
        prev = f'[v{i}]'
    filtres.append(f"{prev}fade=t=in:st=0:d=0.8,fade=t=out:st={total - 0.9:.2f}:d=0.9,{','.join(txt)},format=yuv420p[v]")
    filtres.append(f'[{len(plans)}:a]atrim=0:{total:.2f},afade=t=out:st={total - 2.5:.2f}:d=2.5[a]')
    dest = OUT / f't2-{quin}.mp4'
    args += ['-stream_loop', '-1', '-i', str(HERE / v['so']), '-filter_complex', ';'.join(filtres), '-map', '[v]', '-map', '[a]', '-t', f'{total:.2f}',
             '-c:v', 'libx264', '-crf', '21', '-c:a', 'aac', '-movflags', '+faststart', str(dest)]
    subprocess.run(args, check=True)
    # La làmina: dos moments de cada pla.
    moments, t = [], 0.0
    for d in durs:
        moments += [t + d * 0.33, t + d * 0.78]
        t += d - FOSA
    for i, m in enumerate(moments):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{m:.2f}', '-i', str(dest), '-frames:v', '1', str(tmp / f'{quin}_{i:02d}.png')], check=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(tmp / f'{quin}_%02d.png'), '-vf', f'scale=800:-1,tile=2x{len(durs)}:padding=6', '-frames:v', '1', '-q:v', '3', str(OUT / f't2-{quin}.jpg')], check=True)
    print(f'{dest}: {total:.1f} s')


with tempfile.TemporaryDirectory() as tmp:
    for quin, v in GUIO.items():
        if not sys.argv[1:] or quin in sys.argv[1:]:
            munta(quin, v, Path(tmp))
