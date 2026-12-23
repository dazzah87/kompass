#!/usr/bin/env bash
# Nächtliches Update (Linux, systemd-Zeitplan kompass-update.timer aus scripts/install-linux-autoupdate.sh).
# Läuft wie kompass-update (scripts/update.sh, mit Rücknahme) und hält danach das Ergebnis in .update/auto.json fest –
# daraus wird der Hinweis am Zahnrad für den Admin (server/autoUpdate.ts). Protokoll: .update/auto-update.log.
# Alles in main(): `git pull` darf dieses Skript während der Ausführung ändern (wie in scripts/update.sh).
set -uo pipefail

main() {
  cd "$(dirname "$0")/.."
  mkdir -p .update
  local log=.update/auto-update.log code=0
  # Im Hintergrund und mit „wait“: nur so reagiert bash sofort, wenn systemd abbricht (TimeoutStartSec, Herunterfahren)
  local update stopped=""
  trap 'stopped=1' TERM
  KOMPASS_DETACHED=1 bash scripts/update.sh < /dev/null > "$log" 2>&1 &
  update=$!
  wait "$update" || code=$?
  # letzte Fehler-Zeile ohne Farbcodes und ohne Zeichen, die das JSON brechen
  local msg=""
  [ "$code" = 0 ] || msg="$(sed -E 's/\x1b\[[0-9;]*m//g' "$log" | grep '✘' | tail -1 | sed -E 's/^✘ *//' | LC_ALL=C tr -d '"\\\000-\037' | cut -c1-200 || true)"
  [ -z "$stopped" ] || { code=143; msg="Abgebrochen – es dauerte über eine Stunde oder der Server wurde heruntergefahren"; }
  printf '{"at":"%s","code":%d,"message":"%s"}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$code" "$msg" > .update/auto.json.neu
  mv -f .update/auto.json.neu .update/auto.json
  # Abgebrochen: update.sh legt gerade noch die Pakete zurück – darauf warten, sonst bricht systemd es dabei erneut ab
  [ -z "$stopped" ] || wait "$update" || true
  cat "$log" # fürs Journal: journalctl -u kompass-update
  return "$code"
}

main "$@"
