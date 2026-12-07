#!/bin/bash
# El navegador sense finestra de l'skill revisa-joc, al port 9444 (el joc ha de córrer a localhost:5199: `npx vite --port 5199` a vol/).
export REVISA_PORT=9444 REVISA_HEADLESS=1 REVISA_DIR=${TMPDIR:-/tmp}/vesper-proves
exec node "$(dirname "$0")/../../../../.claude/skills/revisa-joc/navegador.mjs" "$@"
