#!/usr/bin/env bash
# Kompass als Dienst – waehlt je nach Rechner launchd (macOS) oder systemd (Linux).
#   bash scripts/service.sh [stop|start|status|remove]   ohne Angabe: installieren/aktualisieren (und starten)
#   bash scripts/service.sh logfile                      Pfad des Server-Protokolls (fuer scripts/update.sh)
set -euo pipefail
cd "$(dirname "$0")/.."
case "$(uname -s)" in
  Darwin)
    [ "${1:-}" = logfile ] && { echo "$HOME/Library/Logs/Kompass/server.log"; exit 0; }
    exec bash scripts/install-macos-service.sh "$@" ;;
  Linux)
    [ "${1:-}" = logfile ] && { echo "${KOMPASS_LOG_DIR:-/var/log/kompass}/server.log"; exit 0; }
    exec bash scripts/install-linux-service.sh "$@" ;;
  *) echo "Dieses System wird als Dienst nicht unterstützt ($(uname -s)) – Docker geht überall: docker compose up -d --build" >&2; exit 1 ;;
esac
