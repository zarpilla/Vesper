#!/bin/bash
# Prova de totes les missions: les juga amb el pilot automàtic (uns 30–45 minuts) i en fa un resum.
#   ./tots.sh                 totes
#   ./tots.sh shipyard maw    només aquestes
# Si el joc no corre a localhost:5199, l'engega (i l'atura en acabar). Surt amb 1 si alguna missió no s'acaba:
# passa-la abans d'un commit gran de Vesper. «ajudes» = cops que el pilot s'ha encallat i s'ha hagut de recol·locar
# (no és un error del joc, però si en surten de noves, mireu-ho). «AVÍS» = una onada que no ha sortit o una línia de ràdio que
# s'ha perdut a la cua (no la fa fallar; les que ja se sap que passen, amb el motiu, són a avisos-coneguts.json). Una missió que no s'acaba es torna a jugar un cop.
cd "$(dirname "$0")"
MISSIONS=${*:-four-years just-in-case canisters sis rovell ferrum-beacon pass draga shipyard maw boxed-air antennas courier tank sting respirators tortoise-air reef-eyes kessel-tower kessel-vault village-water house salt salt-iron graveyard-light convoy shadow big-hull false-bottom barrier clouds belly rorqual free-route}
LOG=${TMPDIR:-/tmp}/vesper-partida${PORT_JOC:+-$PORT_JOC}.log
VITE=
if ! curl -s -o /dev/null http://localhost:${PORT_JOC:-5199}/; then
  (cd ../vol && exec npx vite --port ${PORT_JOC:-5199} --strictPort > "${TMPDIR:-/tmp}/vesper-vite.log" 2>&1) &
  VITE=$!
  for i in $(seq 30); do curl -s -o /dev/null http://localhost:${PORT_JOC:-5199}/ && break; sleep 1; done
fi
# (700 s de joc com a màxim: «La ruta franca» en dura uns 500)
# (el pilot automàtic no sempre s'amaga bé de les guardes: una missió que no acaba es torna a jugar un cop)
juga() { R=$(./juga.sh "$1" 700); echo "$R" | grep -q 'completed\\":true' || R=$(./juga.sh "$1" 700); echo "$R"; }
for m in $MISSIONS; do juga "$m"; done | tee "$LOG" | python3 resum.py || { echo "Detall: $LOG"; false; }
R=$?
[ -n "$VITE" ] && pkill -P "$VITE" 2>/dev/null; [ -n "$VITE" ] && kill "$VITE" 2>/dev/null
./nv.sh tanca >/dev/null 2>&1
exit $R
