#!/bin/bash
# Els fons dels hangars del joc (game/hangars/*.jpg): el Moll 7 (moll.py, pla hangar), Rovell, el far i Alena,
# amb núvols i seca, i els de la temporada 2 (hangars.py).
# Uns minuts cada un, amb la GPU.
cd "$(dirname "$0")"
B=${BLENDER:-$HOME/.local/opt/blender-5.2.5-linux-x64/blender}
mkdir -p sortida
$B -b -P moll.py -- --pla hangar > sortida/log_hangar_moll7.txt 2>&1 || echo "FALLA moll7"
$B -b -P moll.py -- --pla hangar --sense-cantimplora > sortida/log_moll7_sense.txt 2>&1 || echo "FALLA moll7-sense"
for p in rovell far vila vila-seca aqua fira ferrum terra2; do $B -b -P hangars.py -- --pla $p > sortida/log_hangar_$p.txt 2>&1 || echo "FALLA $p"; done
python3 - <<'P'
from PIL import Image
for n in ('moll7', 'moll7-sense', 'rovell', 'far', 'vila', 'vila-seca', 'aqua', 'fira', 'ferrum', 'terra2'):
    Image.open(f'sortida/hangar/{n}.png').convert('RGB').save(f'../../game/hangars/{n}.jpg', quality=86, optimize=True)
    print('fet', n)
P
