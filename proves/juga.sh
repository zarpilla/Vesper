#!/bin/bash
# juga.sh <missio> [segons max]: obre la missió sola i la juga amb el pilot automàtic.
# Exemple: ./juga.sh just-in-case 420  → una línia amb la missió i el JSON de AP.estat() (completed, temps, buc mínim, morts, ajudes).
# El pilot (vol/src/pilot.ts, engegat per autopilot.js) llegeix què demana cada fase i en fa la maniobra: hi va, aterra, s'acobla, s'amaga...
# si s'encalla 4 s contra un sòlid fa una «ajuda» (el teletransporta) i l'apunta a `ajudes`.
# TRIA=1 ./juga.sh <missio>: a les decisions, agafa la segona opció (per defecte, la primera: 0).
# En acabar tanca el navegador; per mirar-hi després amb nv.sh, NAV_OBERT=1 ./juga.sh <missio>.
M=$1; MAX=${2:-420}
cd "$(dirname "$0")"
source ./neteja.sh; neteja
nj() { for i in 1 2 3 4 5; do R=$(timeout 240 ./nv.sh js "$1" 2>/dev/null) && [ -n "$R" ] && { echo "$R"; return 0; }; sleep 3; done; echo ERR; }
./nv.sh obre about:blank >/dev/null # (sense límit de temps: pot haver d'esperar torn, vegeu nv.sh)
for i in 1 2 3; do timeout 90 ./nv.sh obre "http://localhost:${PORT_JOC:-5199}/?mission=$M" >/dev/null 2>&1 && break; done
sleep 6
nj "$(cat helpers.js)" >/dev/null
nj "$(cat autopilot.js)" >/dev/null
nj "const g=__vesper; g.start(); 'ok'" >/dev/null
sleep 1
nj "AP.reset(); AP.st.tria=${TRIA:-0}; 'ok'" >/dev/null
t=0
while [ $t -lt $MAX ]; do
  R=$(nj "AP.corre(30)")
  t=$((t+30))
  if echo "$R" | grep -q 'completed\\":true\|state\\":\\"end'; then break; fi
done
echo "$M $R"
