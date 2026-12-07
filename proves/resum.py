#!/usr/bin/env python3
"""Resum de les partides del pilot automàtic (llegeix la sortida de juga.sh). Surt amb 1 si alguna no s'ha acabat."""
import json
import sys

mal = n = 0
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
if not n:
    print('Cap partida: el joc no ha arrencat?')
print(f'Totes fetes ({n})' if n and not mal else f'{mal} de {n} sense acabar')
sys.exit(1 if mal or not n else 0)
