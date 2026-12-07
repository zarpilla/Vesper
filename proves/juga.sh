#!/bin/bash
# juga.sh <missio> [segons max]: obre la missió sola i la juga amb el pilot automàtic.
# Exemple: ./juga.sh per-si-de-cas 420  → una línia amb la missió i el JSON de AP.estat() (completed, temps, buc mínim, morts, ajudes).
# El pilot automàtic (autopilot.js) vola cap al destí, esquiva roques, dispara als blancs, fa servir el fibló, prem E, s'acobla a la mànega;
# si s'encalla 4 s contra un sòlid fa una «ajuda» (el teletransporta) i l'apunta a `ajudes`.
M=$1; MAX=${2:-420}
cd "$(dirname "$0")"
nj() { for i in 1 2 3 4 5; do R=$(timeout 240 ./nv.sh js "$1" 2>/dev/null) && [ -n "$R" ] && { echo "$R"; return 0; }; sleep 3; done; echo ERR; }
for i in 1 2 3; do timeout 90 ./nv.sh obre "http://localhost:5199/?missio=$M" >/dev/null 2>&1 && break; done
sleep 6
nj "$(cat helpers.js)" >/dev/null
nj "$(cat autopilot.js)" >/dev/null
nj "const g=__vesper; g.start(); 'ok'" >/dev/null
sleep 1
nj "const g=__vesper; if (g.state==='sala' && g.sala) { g.sala.estat.indicatiu='Gavina'; g.sala.busy=false; g.sala.use('gavina'); } AP.reset(); 'ok'" >/dev/null
t=0
while [ $t -lt $MAX ]; do
  R=$(nj "AP.corre(30)")
  t=$((t+30))
  if echo "$R" | grep -q 'completed\\":true\|state\\":\\"fi'; then break; fi
done
echo "$M $R"
