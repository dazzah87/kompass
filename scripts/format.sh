#!/usr/bin/env bash
# Formatierung (Prettier, .prettierrc.json) für den ganzen Code: Server, gemeinsamer Teil, App, Stilvorlagen, Browser-Tests, Skripte.
#   bash scripts/format.sh          prüfen (Teil von npm run check)
#   bash scripts/format.sh --write  alles formatieren
set -euo pipefail
cd "$(dirname "$0")/.."
mode="--check"; [ "${1:-}" = "--write" ] && mode="--write"
npx prettier "$mode" --log-level warn '{server,shared,src,e2e,scripts}/**/*.{ts,tsx,css}' '*.ts' \
  || { echo "✘ Nicht formatiert – beheben mit: npm run format" >&2; exit 1; }
