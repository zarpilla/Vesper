#!/bin/bash
# Fa tots els plans del final de la temporada 1 (després, `python3 munta.py --final`). Unes hores amb la GPU.
cd "$(dirname "$0")"
mkdir -p sortida
B=${BLENDER:-$HOME/.local/opt/blender-5.2.5-linux-x64/blender}
[ -f persones/cache/obrer1/model.fbx ] || python3 persones/prepara.py
for p in apagada mare pluja; do $B -b -P final.py -- --pla $p --continua > sortida/log_$p.txt 2>&1 || echo "FALLA $p"; echo "fet $p $(date +%T)"; done
for p in preu arriba caixa; do $B -b -P moll.py -- --pla $p --continua > sortida/log_$p.txt 2>&1 || echo "FALLA $p"; echo "fet $p $(date +%T)"; done
