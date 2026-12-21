#!/usr/bin/env bash
# Nächtliches Update ein- oder ausschalten (Linux, systemd): AUTO_UPDATE=1 in .env ⇒ Zeitplan kompass-update.timer,
# jede Nacht um 4 Uhr scripts/auto-update.sh (Update mit Rücknahme, Ergebnis als Hinweis am Zahnrad). Sonst wird er entfernt.
# Aufgerufen von scripts/install-linux-service.sh (npm run service:install bzw. remove). Braucht root.
#   bash scripts/install-linux-autoupdate.sh          nach .env einrichten oder entfernen
#   bash scripts/install-linux-autoupdate.sh remove   immer entfernen
set -euo pipefail
cd "$(dirname "$0")/.."
UNIT_DIR="${KOMPASS_SYSTEMD_DIR:-/etc/systemd/system}"
SERVICE="$UNIT_DIR/kompass-update.service"
TIMER="$UNIT_DIR/kompass-update.timer"
DIR="$(pwd)"
env_value() { sed -nE "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*[\"']?([^\"'#]*[^\"'#[:space:]])[\"']?.*/\\1/p" .env 2>/dev/null | tail -1 || true; }

off() {
  [ -f "$TIMER" ] || [ -f "$SERVICE" ] || return 0
  systemctl disable --now kompass-update.timer >/dev/null 2>&1 || true
  rm -f "$TIMER" "$SERVICE"; systemctl daemon-reload
  echo "Nächtliches Update aus (einschalten: AUTO_UPDATE=1 in .env, dann npm run service:install)."
}
if [ "${1:-}" = remove ] || [ "$(env_value AUTO_UPDATE)" != 1 ]; then off; exit 0; fi

NODE="$(command -v node)" || { echo "Node.js fehlt"; exit 1; }
ZONE="$(env_value TZ)"; ZONE="${ZONE:-Europe/Berlin}" # 4 Uhr in der Zeit des Haushalts, egal wie der Server eingestellt ist
[[ "$ZONE" =~ ^[A-Za-z0-9_+/-]+$ ]] || { echo "✘ TZ in .env ungültig: $ZONE"; exit 1; }
# landet wörtlich in der Unit-Datei: nur einfache volle Pfade
for p in "$DIR" "$NODE"; do [[ "$p" =~ ^/[A-Za-z0-9._/+-]+$ ]] || { echo "✘ Pfad bitte ohne Leerzeichen und Sonderzeichen: $p"; exit 1; }; done

write() { # nur schreiben, wenn sich etwas ändert (läuft auch während eines nächtlichen Updates)
  local file="$1" body; body="$(cat)"
  [ "$(cat "$file" 2>/dev/null || true)" = "$body" ] && return 1
  printf '%s\n' "$body" > "$file"
}
changed=""
write "$SERVICE" <<UNIT && changed=1
[Unit]
Description=Kompass nächtliches Update (mit Rücknahme)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=$DIR
Environment=PATH=$(dirname "$NODE"):/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ExecStart=/bin/bash $DIR/scripts/auto-update.sh
# Installieren und Bauen dauern ein paar Minuten; hängt es, nach einer Stunde abbrechen (Pakete kommen dann zurück)
TimeoutStartSec=1h
Nice=10
UNIT
write "$TIMER" <<UNIT && changed=1
[Unit]
Description=Kompass jede Nacht aktualisieren

[Timer]
OnCalendar=*-*-* 04:00:00 $ZONE
# War der Server um 4 Uhr aus, gleich nach dem Hochfahren nachholen
Persistent=true

[Install]
WantedBy=timers.target
UNIT
[ -n "$changed" ] && systemctl daemon-reload
systemctl enable --now kompass-update.timer >/dev/null 2>&1 || { echo "✘ Zeitplan ließ sich nicht einschalten: systemctl status kompass-update.timer"; exit 1; }
echo "✔ Nächtliches Update an (jede Nacht um 4 Uhr, Protokoll: $DIR/.update/auto-update.log)."
