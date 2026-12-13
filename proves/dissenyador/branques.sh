#!/bin/bash
# branques.sh <ids...>: juga cada esborrany amb el pilot automàtic, un cop per cada opció de les seves decisions, en 3
# carrils (els navegadors que nv.sh deixa obrir alhora), i desa cada partida a branques/<id>.<opció>.txt (ho llegeix `npm run retoca -- --mira <ids>`).
# Engega (i para en acabar) el seu servidor al port 5198, amb el codi i els esborranys d'ara.
cd "$(dirname "$0")"; mkdir -p branques
source ../neteja.sh; neteja 9444 9445 9446
export PORT_JOC=${PORT_JOC:-5198}
(cd ../../vol && exec npx vite --port $PORT_JOC --strictPort --config vite.estable.config.ts) > /dev/null 2>&1 &
V=$!
for i in $(seq 30); do curl -s -o /dev/null "http://localhost:$PORT_JOC/" && break; sleep 1; done
T=()
for m in "$@"; do
  n=$(node -e 'const fs=require("fs"),f=["drafts","daily","missions"].map(d=>"../../game/"+d+"/"+process.argv[1]+".json").find(x=>fs.existsSync(x)),j=JSON.parse(fs.readFileSync(f)),m=j.mission??j;console.log(Math.max(1,...m.phases.map(f=>f.choice?f.choice.options.length:0)))' "$m")
  rm -f branques/"$m".*.txt
  for ((k = 0; k < n; k++)); do T+=("$m $k"); done
done
bona() { grep -q "^$1 .*missio[^a-z]*$1[^a-z-]" "$2"; }
P=()
for c in 0 1 2; do
  ( for i in "${!T[@]}"; do
      [ $((i % 3)) = $c ] || continue
      set -- ${T[$i]}
      for j in 1 2 3; do PORT_NAV=$((9444 + c)) TRIA=$2 ../juga.sh "$1" 480 > branques/"$1.$2.txt"; bona "$1" branques/"$1.$2.txt" && break; done
    done
    PORT_NAV=$((9444 + c)) ../nv.sh tanca ) & P+=($!)
  sleep 2
done
wait "${P[@]}"
kill $(ss -ltnp | grep ":$PORT_JOC " | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u) $V 2>/dev/null
for m in "$@"; do cat branques/"$m".*.txt; done | python3 ../resum.py
