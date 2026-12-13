#!/bin/bash
# diag.sh <missio> <segons> <expr js>
cd "$(dirname "$0")"
source ./neteja.sh; neteja
nj() { for i in 1 2 3 4 5; do R=$(timeout 240 ./nv.sh js "$1" 2>/dev/null) && [ -n "$R" ] && { echo "$R"; return 0; }; sleep 3; done; echo ERR; }
./nv.sh obre about:blank >/dev/null # (sense límit de temps: pot haver d'esperar torn, vegeu nv.sh)
for i in 1 2 3; do timeout 90 ./nv.sh obre "http://localhost:${PORT_JOC:-5199}/?mission=$1" >/dev/null 2>&1 && break; done
sleep 6
nj "$(cat helpers.js)" >/dev/null; nj "$(cat autopilot.js)" >/dev/null
nj "__vesper.start(); AP.reset(); 'ok'" >/dev/null
for ((s=0; s<$2; s+=20)); do nj "AP.corre(20); (()=>{const g=__vesper,p=g.player; $3})()"; done
