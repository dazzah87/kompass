#!/usr/bin/env bash
# Formatierung schrittweise (Prettier, .prettierrc.json): geprüft werden nur Dateien, die dieser Stand gegenüber main
# neu anlegt oder ändert. So wird jede Datei beim nächsten Anfassen einmal formatiert – ohne riesigen Umbau auf einen Schlag.
#   bash scripts/format.sh          prüfen (Teil von npm run check)
#   bash scripts/format.sh --write  die geänderten Dateien formatieren
set -euo pipefail
cd "$(dirname "$0")/.."
base="$(git merge-base HEAD origin/main 2>/dev/null || true)"
if [ -z "$base" ]; then echo "(kein origin/main – Formatierung übersprungen; holen mit: git fetch origin main)"; exit 0; fi
# geändert seit main, auch noch nicht eingecheckt; nur Code-Dateien, die es noch gibt
files="$( { git diff --name-only --diff-filter=ACMR "$base"; git ls-files --others --exclude-standard; } \
  | grep -E '^(server|shared|src|e2e|scripts)/.*\.(ts|tsx)$' | sort -u | while read -r f; do [ -f "$f" ] && echo "$f"; done || true)"
if [ -z "$files" ]; then echo "keine geänderten Code-Dateien"; exit 0; fi
mode="--check"; [ "${1:-}" = "--write" ] && mode="--write"
# shellcheck disable=SC2086
npx prettier $mode $files || { echo "✘ Nicht formatiert – beheben mit: npm run format" >&2; exit 1; }
