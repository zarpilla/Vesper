#!/bin/bash
# Juga amb el pilot automàtic els esborranys de la tanda (els que passen el validador, de lot.json) o els que es diguin:
#   ./juga-lot.sh               tots els de lot.json
#   ./juga-lot.sh lens tank     només aquests
# El joc ha de córrer a localhost:${PORT_JOC:-5199} amb `npx vite --port 5199` (en desenvolupament: els esborranys no
# van al build). Escriu una línia per partida a partides.txt (la sortida de ../juga.sh). Per jugar-ne uns quants alhora,
# cada tros amb el seu PORT_NAV (i el seu partides-<port>.txt), engegats amb uns segons de diferència.
# Si la partida no és de la missió que toca (la pàgina no s'ha obert a temps i el pilot ha jugat la que hi havia), es
# torna a obrir, fins a 3 cops; una que no s'acaba es torna a jugar un cop, com a ../tots.sh.
cd "$(dirname "$0")"
source ../neteja.sh; neteja
# (PARTIDES: la carpeta on van les partides; per defecte, aquesta)
OUT=${PARTIDES:-.}/partides${PORT_NAV:+-$PORT_NAV}.txt
IDS=${*:-$(node -e 'console.log(require("./lot.json").filter((r) => r.ok).map((r) => r.id).join(" "))')}
# què ha passat: «right» (la missió que toca), «done» (i l'ha acabada), o res
check() { python3 -c 'import sys,json
m,_,r=sys.stdin.read().strip().partition(" ")
try: d=json.loads(json.loads(r))
except Exception: print(""); sys.exit()
print("done" if d.get("missio")==m and d.get("completed") else "right" if d.get("missio")==m else "")'; }
for m in $IDS; do
  for i in 1 2 3; do R=$(../juga.sh "$m" 420); [ -n "$(echo "$R" | check)" ] && break; done
  [ "$(echo "$R" | check)" = right ] && R=$(../juga.sh "$m" 420)
  grep -v "^$m " "$OUT" > "$OUT.tmp" 2>/dev/null; mv "$OUT.tmp" "$OUT"
  echo "$R" | tee -a "$OUT"
done | python3 ../resum.py
