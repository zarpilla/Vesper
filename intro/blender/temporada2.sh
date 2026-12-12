#!/bin/bash
# L'esborrany de la intro i del final de la temporada 2 (temporada2.py). Sense arguments, tots els plans; o bé només
# els que es diguin:  ./temporada2.sh pont mercat
cd "$(dirname "$0")"
mkdir -p sortida/esborrany
B=${BLENDER:-$HOME/.local/opt/blender-5.2.5-linux-x64/blender}
for p in ${@:-draga2 sal anell pont marxa encallada apaga comboi mercat veu}; do
  $B -b -P temporada2.py -- --pla $p > sortida/esborrany/log_t2-$p.txt 2>&1
  grep -q '^FET' sortida/esborrany/log_t2-$p.txt && echo "fet $p $(date +%T)" || echo "FALLA $p"
done
python3 temporada2_munta.py
