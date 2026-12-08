#!/usr/bin/env bash
# Server-Protokoll begrenzen: groesser als MAX (Standard 5 MB) ⇒ wird zu server.log.1 (das vorige .1 faellt weg).
# Nur aufrufen, wenn der Dienst NICHT laeuft (launchd/systemd halten die Datei sonst offen) – die Dienst-Skripte tun das.
#   bash scripts/rotate-log.sh <datei> [max-bytes]
set -euo pipefail
file="$1"; max="${2:-5242880}"
[ -f "$file" ] || exit 0
size="$(wc -c < "$file" | tr -d ' ')"
if [ "$size" -gt "$max" ]; then
  mv -f "$file" "$file.1"
  echo "(Protokoll war $((size / 1048576)) MB – ältere Einträge jetzt in $(basename "$file").1)"
fi
