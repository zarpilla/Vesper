#!/bin/bash
# El navegador sense finestra de l'skill revisa-joc, al port 9444 (el joc ha de córrer a localhost:5199: `npx vite --port 5199` a vol/).
# Si hi ha una altra prova en marxa, PORT_NAV i PORT_JOC (també a tots.sh, juga.sh i diag.sh) en canvien els ports.
# Es tanca sol si fa 10 minuts que no rep cap ordre (REVISA_INACTIU).
export REVISA_INACTIU=${REVISA_INACTIU:-10} REVISA_PORT=${PORT_NAV:-9444} REVISA_HEADLESS=1 REVISA_DIR=${TMPDIR:-/tmp}/vesper-proves${PORT_NAV:+-$PORT_NAV}
exec node "$(dirname "$0")/../../.claude/skills/revisa-joc/navegador.mjs" "$@"
