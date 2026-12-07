#!/bin/bash
# Juga totes les missions amb el pilot automàtic i en fa un resum (uns 25 minuts).
cd "$(dirname "$0")"
for m in quatre-anys per-si-de-cas bombones sis rovell far-ferrum draga drassana gola aire-en-caixes antenes correu diposit fiblo respiradors tortuga-aire ulls-escull; do ./juga.sh $m 420; done | tee ${TMPDIR:-/tmp}/vesper-partida.log | python3 -c '
import sys, json
for l in sys.stdin:
    m, _, r = l.strip().partition(" ")
    try: d = json.loads(json.loads(r))
    except Exception: print(m, "ERROR"); continue
    print(f"{m:15} {\"FETA\" if d[\"completed\"] else \"NO \"} {d[\"t\"]:6.0f} s  buc mín {d[\"minHull\"]:.2f}  morts {d[\"morts\"]}  ajudes {len(d.get(\"ajudes\", []))}")'
