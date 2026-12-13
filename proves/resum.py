#!/usr/bin/env python3
"""Resum de les partides del pilot automàtic (llegeix la sortida de juga.sh). Surt amb 1 si alguna no s'ha acabat.

Avisa (sense fer fallar la prova) de les onades que no han sortit i de les línies de ràdio que s'han perdut, tret de les
que ja se sap que passen, amb el motiu, a avisos-coneguts.json."""
import json
import pathlib
import sys

CONEGUTS = json.loads((pathlib.Path(__file__).parent / 'avisos-coneguts.json').read_text())
MOTIUS = {
    'abans': 'la fase s\'ha acabat abans ({2} s; havia de sortir als {1} s)',
    'condicio': 'la seva condició no s\'ha complert',
    'vella': 'ha esperat {1} s a la cua i ha canviat la fase',
    'esborrada': 'la cua s\'ha esborrat',
    'sense-valor': 'li falta un valor del text',
}


def avisos(m, d):
    """Els avisos d'una partida que no són a la llista dels coneguts."""
    for k, motiu, at, durada in d.get('onades', []):
        if f'{m}/{k}' not in CONEGUTS['onades']:
            yield f'onada {k} no ha sortit: ' + MOTIUS[motiu].format(motiu, at, durada)
    for id_, fase, motiu, espera in d.get('perdudes', []):
        if f'{m}/{id_}' not in CONEGUTS['radio']:
            yield f'ràdio {id_} ({fase}) perduda: ' + MOTIUS[motiu].format(motiu, espera)


def main():
    mal = n = avisades = 0
    for l in sys.stdin:
        n += 1
        m, _, r = l.strip().partition(' ')
        try:
            d = json.loads(json.loads(r))
        except Exception:
            print(f'{m:15} ERROR', flush=True)
            mal += 1
            continue
        if not d['completed']:
            mal += 1
        feta = 'FETA' if d['completed'] else 'NO  '
        print(f"{m:15} {feta} {d['t']:6.0f} s  buc mín {d['minHull']:.2f}  morts {d['morts']}  ajudes {len(d.get('ajudes', []))}", flush=True)
        for a in avisos(m, d):
            avisades += 1
            print(f'{"":15} AVÍS {a}', flush=True)
    if not n:
        print('Cap partida: el joc no ha arrencat?')
    print(f'Totes fetes ({n})' if n and not mal else f'{mal} de {n} sense acabar')
    if avisades:
        print(f'{avisades} avisos d\'onades o de ràdio: mireu-los (si són normals, a proves/avisos-coneguts.json)')
    sys.exit(1 if mal or not n else 0)


if __name__ == '__main__':
    main()
