#!/usr/bin/env python3
"""
L'art del joc d'una sala de Blender: del render (sortida/<sala>/render.png i meta.json, els fa el programa de la sala)
a game/sales/<sala>/: el fons a 640×260 amb la paleta reduïda a 48 colors (com l'art pixelat d'Aigua Verne), sala.json
(on són les coses i la gent) i els sprites de l'Iri i la Vet (els d'Aigua Verne). També fa sortida/<sala>/previa.png,
el fons amb la gent, a 2×, per mirar-lo.

    python3 games/vesper/sales/blender/sala.py terra2-hangar
"""
import json
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
GAME = HERE.parents[1] / 'game' / 'sales'
# Els sprites de l'Iri i la Vet: els d'Aigua Verne.
AV_CHARS = HERE.parents[3] / 'jocs-benne' / 'games' / 'aigua-verne' / 'aigua-verne' / 'src' / 'game' / 'assets' / 'images' / 'characters'
TAGS = ['IdleD', 'IdleDL', 'TalkD', 'TalkDL', 'BlinkD', 'BlinkDL']
COLORS = 48
W, H = 640, 260


def pixela(render):
    img = render.convert('RGB').resize((W, H), Image.LANCZOS)
    return img.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')


def strip(frames):
    w, h = frames[0].size
    out = Image.new('RGBA', (w * len(frames), h))
    for i, f in enumerate(frames):
        out.paste(f, (i * w, 0))
    return out


def personatge(cid, out):
    """L'sprite d'una persona d'Aigua Verne (només els fotogrames que es fan servir): personatges/<qui>.png + .json."""
    sheet = json.loads((AV_CHARS / cid / f'{cid}.json').read_text())
    img = Image.open(AV_CHARS / cid / f'{cid}.png').convert('RGBA')
    frames = list(sheet['frames'].values())
    tags = {t['name']: (t['from'], t['to']) for t in sheet['meta']['frameTags']}
    ch = json.loads((AV_CHARS.parents[2] / 'characters' / cid / f'{cid}.character.json').read_text())
    cells, meta = [], {}
    for tag in TAGS:
        a, b = tags[tag]
        meta[tag] = {'from': len(cells), 'count': b - a + 1, 'ms': frames[a].get('duration', 100)}
        for i in range(a, b + 1):
            f = frames[i]['frame']
            cells.append(img.crop((f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h'])))
    w, h = cells[0].size
    (out / 'personatges').mkdir(parents=True, exist_ok=True)
    strip(cells).save(out / 'personatges' / f'{cid}.png', optimize=True)
    feet = ch.get('feet', {'x': w // 2, 'y': h - 2})
    (out / 'personatges' / f'{cid}.json').write_text(json.dumps(
        {'w': w, 'h': h, 'feet': feet, 'artScale': ch.get('artScale', 1), 'tags': meta}, indent=1) + '\n')


def amb_gent(bg, gent, dir_sprites, gira=()):
    bg = bg.convert('RGBA')
    for cid, g in gent.items():
        m = json.loads((dir_sprites / f'{cid}.json').read_text())
        st = Image.open(dir_sprites / f'{cid}.png')
        f = m['tags']['IdleDL']['from']
        cell = st.crop((f * m['w'], 0, (f + 1) * m['w'], m['h']))
        if cid in gira:
            cell = cell.transpose(Image.FLIP_LEFT_RIGHT)
        k = g['scale'] * m['artScale']
        cell = cell.resize((round(m['w'] * k), round(m['h'] * k)), Image.NEAREST)
        fx = m['w'] - m['feet']['x'] if cid in gira else m['feet']['x']
        bg.alpha_composite(cell, (round(g['x'] - fx * k), round(g['y'] - m['feet']['y'] * k)))
    return bg


def main(sala):
    src = HERE / 'sortida' / sala
    out = GAME / sala
    meta = json.loads((src / 'meta.json').read_text())
    (out / 'personatges').mkdir(parents=True, exist_ok=True)
    fons = pixela(Image.open(src / 'render.png'))
    fons.save(out / 'fons.png', optimize=True)
    for cid in meta['gent']:
        personatge(cid, out)
    sala_json = {'w': W, 'h': H, 'fons': 'fons.png', 'anims': {}, 'things': meta['coses'], 'gent': meta['gent']}
    (out / 'sala.json').write_text(json.dumps(sala_json, indent=1) + '\n')
    # La previsualització, amb la gent (la Vet girada, com al joc).
    contingut = GAME / f'{sala}.json'
    gira = ()
    if contingut.exists():
        gira = tuple(k for k, v in json.loads(contingut.read_text()).get('gent', {}).items() if v.get('gira'))
    amb_gent(fons, meta['gent'], out / 'personatges', gira).resize((W * 2, H * 2), Image.NEAREST).save(src / 'previa.png')
    print('fet:', out, '· previa:', src / 'previa.png')


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'terra2-hangar')
