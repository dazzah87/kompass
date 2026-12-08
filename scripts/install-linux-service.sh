#!/usr/bin/env bash
# Linux (systemd, z. B. Debian-Server): Kompass beim Hochfahren starten und bei Absturz neu starten.
# Der Dienst laeuft als eigener Nutzer „kompass“ ohne Zusatzrechte; schreiben darf er nur in data/ (und BACKUP_DIR).
# Braucht root (ruft sich sonst selbst mit sudo auf).
#   bash scripts/install-linux-service.sh          installieren/aktualisieren (und starten)
#   bash scripts/install-linux-service.sh stop     anhalten (startet beim naechsten Hochfahren wieder)
#   bash scripts/install-linux-service.sh start    wieder starten
#   bash scripts/install-linux-service.sh status   laeuft er?
#   bash scripts/install-linux-service.sh remove   ganz entfernen (kein Autostart mehr)
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "$(id -u)" -ne 0 ]; then
  command -v sudo >/dev/null || { echo "Bitte als root ausführen."; exit 1; }
  exec sudo --preserve-env=KOMPASS_USER,KOMPASS_LOG_DIR,KOMPASS_HOST bash "$0" "$@"
fi
UNIT="kompass"
UNIT_FILE="${KOMPASS_UNIT_FILE:-/etc/systemd/system/$UNIT.service}"
DIR="$(pwd)"
RUN_USER="${KOMPASS_USER:-kompass}"
LOGDIR="${KOMPASS_LOG_DIR:-/var/log/kompass}"
# Nur lokal lauschen: von aussen geht es ueber Tailscale (tailscale serve). Hat Vorrang vor HOST in .env.
LISTEN="${KOMPASS_HOST:-127.0.0.1}"

# Wert aus .env (ohne Anführungszeichen), sonst leer
env_value() { sed -nE "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*[\"']?([^\"'#]*[^\"'#[:space:]])[\"']?.*/\\1/p" .env 2>/dev/null | tail -1 || true; }
PORT="$(env_value PORT)"; PORT="${PORT:-8787}"
DATA="$(env_value DATA_DIR)"; DATA="$(realpath -m "${DATA:-data}")"
BACKUP="$(env_value BACKUP_DIR)"
running() { systemctl is-active --quiet "$UNIT"; }
# Pfade aus .env landen in der Unit-Datei: nur einfache volle Pfade, und data/ nie der Code-Ordner selbst
check_paths() {
  local p
  for p in "$DIR" "$DATA" "$LOGDIR" ${BACKUP:+"$BACKUP"}; do
    [[ "$p" =~ ^/[A-Za-z0-9._/-]+$ ]] || { echo "✘ Pfad bitte nur mit Buchstaben, Ziffern, . _ - und vollem Pfad (beginnt mit /): $p"; exit 1; }
  done
  case "$DIR/" in "$DATA"/*) echo "✘ DATA_DIR darf nicht der Kompass-Ordner (oder darüber) sein: $DATA"; exit 1 ;; esac
  if [ -n "$BACKUP" ]; then
    [ -d "$BACKUP" ] || { echo "✘ BACKUP_DIR gibt es nicht: $BACKUP – erst anlegen (mkdir -p …)."; exit 1; }
    BACKUP="$(realpath -e "$BACKUP")"
    case "$DIR/" in "$BACKUP"/*) echo "✘ BACKUP_DIR darf nicht der Kompass-Ordner (oder darüber) sein: $BACKUP"; exit 1 ;; esac
  fi
}
# Dateien, die root angelegt hat (z. B. npm run restore), gehoeren danach wieder dem Dienst.
# Das Protokoll oeffnet systemd als root: der Ordner bleibt deshalb root (sonst koennte der Dienst ihn umbiegen).
own_data() {
  mkdir -p "$DATA" "$LOGDIR"; chown -R "$RUN_USER:" "$DATA"; chmod 700 "$DATA"
  chown root:root "$LOGDIR"; chmod 700 "$LOGDIR"
}

case "${1:-}" in
  remove)
    systemctl disable --now "$UNIT" 2>/dev/null || true
    rm -f "$UNIT_FILE"; systemctl daemon-reload
    echo "Dienst entfernt (kein Autostart mehr). Wieder einrichten: npm run service:install"; exit 0 ;;
  stop)
    if running; then systemctl stop "$UNIT"; echo "Dienst angehalten. Startet beim nächsten Hochfahren wieder (dauerhaft aus: npm run service:remove)."
    else echo "Dienst läuft nicht."; fi
    exit 0 ;;
  start)
    [ -f "$UNIT_FILE" ] || { echo "Noch nicht eingerichtet: npm run service:install"; exit 1; }
    if ! running; then check_paths; own_data; bash scripts/rotate-log.sh "$LOGDIR/server.log"; systemctl start "$UNIT"; fi
    echo "✔ Dienst läuft (http://localhost:$PORT)."; exit 0 ;;
  status)
    if running; then echo "● Dienst läuft (Autostart an)."; elif [ -f "$UNIT_FILE" ]; then echo "○ Dienst angehalten (Autostart beim Hochfahren)."; else echo "○ Dienst nicht eingerichtet."; fi
    # 503 = läuft, kann aber db.json nicht speichern (z. B. Platte voll) – nicht als „antwortet“ durchgehen lassen
    case "$(curl -sS -m 3 -o /dev/null -w '%{http_code}' "http://localhost:$PORT/api/health" 2>/dev/null || true)" in
      200) echo "  Antwortet auf http://localhost:$PORT" ;;
      503) echo "  ✘ Antwortet, kann aber db.json nicht speichern (Platte voll?) – Änderungen gehen verloren. Protokoll: $LOGDIR/server.log"; exit 1 ;;
      *) echo "  Keine Antwort auf Port $PORT." ;;
    esac
    exit 0 ;;
  "") ;;
  *) echo "Unbekannt: $1 (install | stop | start | status | remove)"; exit 1 ;;
esac

command -v systemctl >/dev/null || { echo "systemd fehlt – ohne systemd geht Docker: docker compose up -d --build"; exit 1; }
NODE="$(command -v node)" || { echo "Node.js fehlt – Anleitung: docs/SETUP-Linux.md (Schritt 1)"; exit 1; }
"$NODE" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)' \
  || { echo "Node.js $("$NODE" -v) ist zu alt – nötig ist 22.18 oder neuer (docs/SETUP-Linux.md, Schritt 1)"; exit 1; }
case "$NODE" in *[[:space:]]*) echo "✘ Pfad mit Leerzeichen geht hier nicht: $NODE"; exit 1 ;; esac
check_paths
[ -f dist/index.html ] || npm run build

id -u "$RUN_USER" >/dev/null 2>&1 || {
  useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$RUN_USER"
  echo "Nutzer „$RUN_USER“ für den Dienst angelegt."
}
own_data
[ -n "$BACKUP" ] && chown "$RUN_USER:" "$BACKUP"
# .env enthält Geheimnisse: nur root schreibt, der Dienst liest
[ -f .env ] && { chown "root:$(id -gn "$RUN_USER")" .env; chmod 640 .env; }
runuser -u "$RUN_USER" -- test -r server/index.ts \
  || { echo "✘ Der Dienst-Nutzer „$RUN_USER“ kann $DIR nicht lesen. Kompass z. B. nach /opt/kompass legen (docs/SETUP-Linux.md)."; exit 1; }

cat >"$UNIT_FILE" <<UNIT
[Unit]
Description=Kompass Familien-Dashboard
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$RUN_USER
WorkingDirectory=$DIR
ExecStart=$NODE server/index.ts
Environment=NODE_ENV=production
Environment=HOST=$LISTEN
Environment=PATH=$(dirname "$NODE"):/usr/bin:/bin
# Code gehoert root, der Dienst liest nur: git (Stand fuer /api/health) soll den Ordner trotzdem lesen
Environment=GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=safe.directory GIT_CONFIG_VALUE_0=$DIR
Restart=always
RestartSec=5
StandardOutput=append:$LOGDIR/server.log
StandardError=append:$LOGDIR/server.log
UMask=0077
# Haertung: schreiben nur in data/ (und BACKUP_DIR), keine Zusatzrechte
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
LockPersonality=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX AF_NETLINK
RestrictNamespaces=yes
ProtectProc=invisible
ProtectClock=yes
ProtectHostname=yes
SystemCallArchitectures=native
ReadWritePaths=$DATA${BACKUP:+ $BACKUP}

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl stop "$UNIT" 2>/dev/null || true
bash scripts/rotate-log.sh "$LOGDIR/server.log" # Dienst ist jetzt aus ⇒ Protokoll gefahrlos begrenzen
systemctl enable --now "$UNIT" >/dev/null 2>&1 || { echo "✘ Dienst ließ sich nicht starten: systemctl status $UNIT"; exit 1; }
echo "✔ Dienst läuft (nur auf diesem Rechner: http://localhost:$PORT). Log: $LOGDIR/server.log"
echo "  Einrichtungscode (beim ersten Start): grep Einrichtungscode $LOGDIR/server.log"
