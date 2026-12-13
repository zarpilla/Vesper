#!/bin/bash
# El navegador sense finestra de l'skill revisa-joc, al port 9444 (el joc ha de córrer a localhost:5199: `npx vite --port 5199` a vol/).
# Si hi ha una altra prova en marxa, PORT_NAV i PORT_JOC (també a tots.sh, juga.sh i diag.sh) en canvien els ports.
# Es tanca sol si fa 10 minuts que no rep cap ordre (REVISA_INACTIU).
export REVISA_INACTIU=${REVISA_INACTIU:-10} REVISA_PORT=${PORT_NAV:-9444} REVISA_HEADLESS=1 REVISA_DIR=${TMPDIR:-/tmp}/vesper-proves${PORT_NAV:+-$PORT_NAV}
NAVEGADOR="$(dirname "$0")/../../.claude/skills/revisa-joc/navegador.mjs"

# Com a molt NAV_MAX navegadors de proves alhora (3 per defecte), comptant els de totes les sessions i carpetes: cadascun
# gasta uns 2 GB i 5 nuclis, i amb 9 l'ordinador es va quedar sense memòria (2026-12-13). Si no n'hi ha cap de lliure,
# `obre` s'espera que se'n tanqui un. Es compten els que corren de debò: no hi ha res a alliberar si un script mor.
NAV_MAX=${NAV_MAX:-3}
ports() { ps -eo comm=,args= | grep '^chrom' | grep 'user-data-dir=[^ ]*vesper-proves' | grep -v -e ' --type=' -e crashpad |
  grep -o 'remote-debugging-port=[0-9]*' | cut -d= -f2 | sort -u; }
if [ "$1" = obre ]; then
  avisat=
  until ports | grep -qx "$REVISA_PORT"; do
    # (el pany, al mateix lloc per a tothom encara que canviï TMPDIR, perquè dos no agafin alhora l'últim lloc)
    exec 9> "/tmp/vesper-proves-$UID.pany"; flock 9
    if [ "$(ports | wc -l)" -lt "$NAV_MAX" ]; then
      timeout 60 node "$NAVEGADOR" obre about:blank 9>&- > /dev/null || exit 1
      exec 9>&-; break
    fi
    exec 9>&-
    [ -n "$avisat" ] || echo "nv.sh: ja hi ha $NAV_MAX navegadors de proves oberts (ports $(ports | xargs)); m'espero que se'n tanqui un" >&2
    avisat=1; sleep 3
  done
fi
exec node "$NAVEGADOR" "$@"
