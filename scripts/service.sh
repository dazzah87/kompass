#!/usr/bin/env bash
# Kompass als Dienst – waehlt je nach Rechner launchd (macOS) oder systemd (Linux).
#   bash scripts/service.sh [stop|start|status|remove]   ohne Angabe: installieren/aktualisieren (und starten)
#   bash scripts/service.sh logfile                      Pfad des Server-Protokolls (fuer scripts/update.sh)
set -euo pipefail
# npm stellt node_modules/.bin vor alle Programme, und den Ordner füllen die Pakete: raus damit, bevor hier (auf dem Server als
# root) ein Programm startet. bash selbst hat npm dann schon gestartet – darum dort den direkten Befehl nehmen.
clean=""; IFS=: read -ra parts <<< "$PATH"
for p in "${parts[@]}"; do case "$p" in */node_modules/.bin|*/node-gyp-bin) ;; *) clean="$clean${clean:+:}$p" ;; esac; done
export PATH="$clean"
[ "$EUID" = 0 ] && [ -n "${npm_lifecycle_event:-}" ] && echo "Hinweis: als root bitte ohne npm starten: bash scripts/service.sh (docs/SETUP-Linux.md)" >&2
cd "$(dirname "$0")/.."
case "$(uname -s)" in
  Darwin)
    [ "${1:-}" = logfile ] && { echo "$HOME/Library/Logs/Kompass/server.log"; exit 0; }
    exec bash scripts/install-macos-service.sh "$@" ;;
  Linux)
    [ "${1:-}" = logfile ] && { echo "${KOMPASS_LOG_DIR:-/var/log/kompass}/server.log"; exit 0; }
    exec bash scripts/install-linux-service.sh "$@" ;;
  *) echo "Dieses System wird als Dienst nicht unterstützt ($(uname -s))" >&2; exit 1 ;;
esac
