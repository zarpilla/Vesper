# Per fer-hi `source`: en sortir l'script (també amb Ctrl-C o un kill), para el que hagi engegat i tanca el seu navegador.
#   neteja [ports...]   els ports dels navegadors (per defecte, el de PORT_NAV)
# NAV_OBERT=1 el deixa obert: ho posen els scripts que en criden d'altres (i el tanquen ells al final), o vosaltres si
# després voleu mirar la pàgina amb nv.sh. Un kill -9 no es pot atrapar: llavors el tanca navegador.mjs, per inactivitat.
PROVES=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# (primer tota la llista i després matar: si npx mor abans, el vite que té a sota canvia de pare i ja no es troba)
fills() { local c; for c in $(pgrep -P "$1"); do echo "$c"; fills "$c"; done; }
mata_fills() { local f; f=$(fills "$1"); [ -z "$f" ] || kill $f 2>/dev/null; }
neteja() {
  NAV_TANCA=; [ -n "$NAV_OBERT" ] || { NAV_TANCA=1; NAV_PORTS=("$@"); [ $# -gt 0 ] || NAV_PORTS=("$PORT_NAV"); }
  export NAV_OBERT=1
  trap en_sortir EXIT
}
en_sortir() {
  local p
  mata_fills $$
  [ -n "$NAV_TANCA" ] && for p in "${NAV_PORTS[@]}"; do PORT_NAV=$p "$PROVES/nv.sh" tanca >/dev/null 2>&1; done
}
