#!/bin/bash
# El render bo de la intro i del final de la temporada 2 (temporada2.py --bo): Cycles, tots els fotogrames, a
# sortida/t2-<pla>/. Amb la GPU. Si es talla, en tornar-lo a cridar continua on era. Sense arguments, tots els plans;
# per refer-ne un, primer s'ha d'esborrar la seva carpeta.
cd "$(dirname "$0")"
B=${BLENDER:-$HOME/.local/opt/blender-5.2.5-linux-x64/blender}
for p in ${@:-draga2 anell marxa encallada apaga comboi sal veu pont mercat}; do
  $B -b -P temporada2.py -- --pla $p --bo --continua > sortida/log_t2-$p.txt 2>&1
  grep -q '^FET' sortida/log_t2-$p.txt && echo "fet $p $(date +%T)" || echo "FALLA $p $(date +%T)"
done
echo ACABAT
