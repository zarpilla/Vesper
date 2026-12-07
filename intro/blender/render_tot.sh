#!/bin/bash
# Fa tots els plans de la intro. Unes hores amb la GPU. (Els fons dels hangars: render_hangars.sh.)
cd "$(dirname "$0")"
mkdir -p sortida
B=${BLENDER:-$HOME/.local/opt/blender-5.2.5-linux-x64/blender}
# Les persones del pla «pilot» (Rocketbox): es descarreguen i es preparen un cop (persones/prepara.py).
[ -f persones/cache/pilot/model.fbx ] || python3 persones/prepara.py
for p in sistema lluna draga; do $B -b -P espai.py -- --pla $p > sortida/log_$p.txt 2>&1 || echo "FALLA $p"; echo "fet $p $(date +%T)"; done
for p in moll pilot surt; do $B -b -P moll.py -- --pla $p > sortida/log_$p.txt 2>&1 || echo "FALLA $p"; echo "fet $p $(date +%T)"; done
