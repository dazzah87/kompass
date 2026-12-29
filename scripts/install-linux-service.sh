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
LOGROTATE_FILE="${KOMPASS_LOGROTATE_FILE:-/etc/logrotate.d/$UNIT}"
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
# Wirklich gestartet? Kurz warten: ein Dienst, der gleich wieder abstürzt, wirkt im ersten Moment „aktiv“
started() {
  sleep "${KOMPASS_START_WAIT:-6}"
  running && [ "$(systemctl show -p NRestarts --value "$UNIT" 2>/dev/null || echo 0)" = "0" ]
}
not_started() { echo "✘ Dienst startet nicht (stürzt gleich wieder ab). Grund steht im Protokoll: tail -n 30 $LOGDIR/server.log – oder: journalctl -u $UNIT -n 30"; exit 1; }
# Diese Angaben landen wörtlich in der Unit-Datei: nur harmlose Zeichen (ein Zeilenumbruch schmuggelte sonst Befehle hinein)
[[ "$RUN_USER" =~ ^[a-z_][a-z0-9_-]{0,31}$ ]] && [ "$RUN_USER" != root ] \
  || { echo "✘ KOMPASS_USER bitte als einfacher Nutzername (Kleinbuchstaben, Ziffern, _ -), nicht root: $RUN_USER"; exit 1; }
[[ "$LISTEN" =~ ^[A-Za-z0-9.:_-]+$ ]] || { echo "✘ KOMPASS_HOST ungültig: $LISTEN"; exit 1; }
# Der Dienst sieht /home, /root und /run/user nicht (ProtectHome=yes): dort darf nichts liegen, was er braucht
hidden_home() { case "$1/" in /home/*|/root/*|/run/user/*) return 0 ;; esac; return 1; }
# Pfade aus .env landen in der Unit-Datei: nur einfache volle Pfade, und data/ nie der Code-Ordner selbst
check_paths() {
  local p
  for p in "$DIR" "$DATA" "$LOGDIR" ${BACKUP:+"$BACKUP"}; do
    [[ "$p" =~ ^/[A-Za-z0-9._/-]+$ ]] || { echo "✘ Pfad bitte nur mit Buchstaben, Ziffern, . _ - und vollem Pfad (beginnt mit /): $p"; exit 1; }
  done
  for p in "$DIR" "$DATA" ${BACKUP:+"$BACKUP"}; do
    hidden_home "$p" && { echo "✘ $p liegt unter /home oder /root – das sieht der Dienst nicht. Kompass z. B. nach /opt/kompass legen (docs/SETUP-Linux.md)."; exit 1; }
  done
  # Daten- und Sicherungsordner gehen ganz an den Dienst-Nutzer: nie ein Systemordner
  for p in "$DATA" ${BACKUP:+"$BACKUP"}; do
    case "${p%/}" in ''|/bin|/boot|/dev|/etc|/home|/lib|/lib64|/opt|/proc|/root|/run|/sbin|/srv|/sys|/tmp|/usr|/usr/*|/var|/var/lib|/var/log)
      echo "✘ Als DATA_DIR/BACKUP_DIR bitte einen eigenen Unterordner (z. B. /srv/kompass-sicherung), nicht $p"; exit 1 ;; esac
  done
  case "$DIR/" in "$DATA"/*) echo "✘ DATA_DIR darf nicht der Kompass-Ordner (oder darüber) sein: $DATA"; exit 1 ;; esac
  if [ -n "$BACKUP" ]; then
    [ -d "$BACKUP" ] || { echo "✘ BACKUP_DIR gibt es nicht: $BACKUP – erst anlegen (mkdir -p …)."; exit 1; }
    BACKUP="$(realpath -e "$BACKUP")"
    case "$DIR/" in "$BACKUP"/*) echo "✘ BACKUP_DIR darf nicht der Kompass-Ordner (oder darüber) sein: $BACKUP"; exit 1 ;; esac
  fi
}
# Dateien, die root angelegt hat (z. B. node server/restore-cli.ts), gehoeren danach wieder dem Dienst.
# Das Protokoll oeffnet systemd als root: der Ordner bleibt deshalb root (sonst koennte der Dienst ihn umbiegen).
own_data() {
  mkdir -p "$DATA" "$LOGDIR"; chown -R "$RUN_USER:" "$DATA"; chmod 700 "$DATA"
  chown root:root "$LOGDIR"; chmod 700 "$LOGDIR"
}

case "${1:-}" in
  remove)
    systemctl disable --now "$UNIT" 2>/dev/null || true
    rm -f "$UNIT_FILE" "$LOGROTATE_FILE"; systemctl daemon-reload
    if [ -f scripts/install-linux-autoupdate.sh ]; then bash scripts/install-linux-autoupdate.sh remove || true; fi
    echo "Dienst entfernt (kein Autostart mehr). Wieder einrichten: bash scripts/service.sh"; exit 0 ;;
  stop)
    # Immer anhalten – auch einen Dienst, der gerade in der Neustart-Schleife hängt („activating“ ist nicht „active“)
    was=running; running || was=""
    systemctl stop "$UNIT" 2>/dev/null || true
    if [ -n "$was" ]; then echo "Dienst angehalten. Startet beim nächsten Hochfahren wieder (dauerhaft aus: bash scripts/service.sh remove)."
    else echo "Dienst läuft nicht (angehalten, falls er gerade neu startete)."; fi
    exit 0 ;;
  start)
    [ -f "$UNIT_FILE" ] || { echo "Noch nicht eingerichtet: bash scripts/service.sh"; exit 1; }
    if ! running; then check_paths; own_data; bash scripts/rotate-log.sh "$LOGDIR/server.log"; systemctl reset-failed "$UNIT" 2>/dev/null || true; systemctl start "$UNIT"; started || not_started; fi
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

command -v systemctl >/dev/null || { echo "systemd fehlt – Kompass läuft als systemd-Dienst (docs/SETUP-Linux.md)"; exit 1; }
NODE="$(command -v node)" || { echo "Node.js fehlt – Anleitung: docs/SETUP-Linux.md (Schritt 1)"; exit 1; }
"$NODE" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)' \
  || { echo "Node.js $("$NODE" -v) ist zu alt – nötig ist 22.18 oder neuer (docs/SETUP-Linux.md, Schritt 1)"; exit 1; }
# landet wörtlich in der Unit-Datei: dort deutet systemd % und $ – nur einfache volle Pfade
[[ "$NODE" =~ ^/[A-Za-z0-9._/+-]+$ ]] || { echo "✘ Pfad zu Node.js bitte ohne Leerzeichen und Sonderzeichen: $NODE"; exit 1; }
NODE_REAL="$(realpath -e "$NODE")"
hidden_home "$NODE_REAL" && { echo "✘ Node.js liegt unter /home oder /root ($NODE_REAL, z. B. über nvm) – das sieht der Dienst nicht. Node systemweit installieren (docs/SETUP-Linux.md, Schritt 1)."; exit 1; }
check_paths
[ -f dist/index.html ] || bash scripts/build.sh # als Nutzer „kompass-bau“, nicht als root

id -u "$RUN_USER" >/dev/null 2>&1 || {
  useradd --system --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin "$RUN_USER"
  echo "Nutzer „$RUN_USER“ für den Dienst angelegt."
}
own_data
# Sicherungsordner: der Dienst schreibt, die Gruppe „kompass-sicherung“ darf nur lesen – z. B. der Nutzer „sicherung“, über den
# ein anderer Rechner die (verschlüsselten) Dateien abholt (docs/SETUP-Linux.md). setgid: neue Dateien erben die Gruppe.
# Dateien darin fasst root bewusst nicht an: der Dienst könnte sie gegen Verknüpfungen auf Systemdateien tauschen.
# Ältere Dateien bekommen die Leserechte, sobald die Sicherung sie neu schreibt.
if [ -n "$BACKUP" ]; then
  getent group kompass-sicherung >/dev/null || groupadd --system kompass-sicherung
  chown "$RUN_USER:kompass-sicherung" "$BACKUP"; chmod 2750 "$BACKUP"
fi
# .env enthält Geheimnisse: nur root schreibt, der Dienst liest
[ -f .env ] && { chown "root:$(id -gn "$RUN_USER")" .env; chmod 640 .env; }
runuser -u "$RUN_USER" -- test -r server/index.ts \
  || { echo "✘ Der Dienst-Nutzer „$RUN_USER“ kann $DIR nicht lesen. Kompass z. B. nach /opt/kompass legen (docs/SETUP-Linux.md)."; exit 1; }

cat >"$UNIT_FILE" <<UNIT
[Unit]
Description=Kompass Familien-Dashboard
After=network-online.target
Wants=network-online.target
# Startet er gar nicht (z. B. Fehler im Datenstand), nicht endlos weiter versuchen: hoechstens 10 Starts in 10 Minuten (gut 2 Minuten Versuche),
# dann bleibt er aus („failed“). Wieder an: bash scripts/service.sh start (setzt die Sperre zurueck).
StartLimitIntervalSec=600
StartLimitBurst=10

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
RestartSec=15
# Beendet Linux wegen Speichermangel ein Hilfsprogramm (Mithören), läuft Kompass selbst weiter statt neu zu starten
OOMPolicy=continue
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
ReadWritePaths=$DATA${BACKUP:+ -$BACKUP}

[Install]
WantedBy=multi-user.target
UNIT
# Im Dauerbetrieb wächst server.log sonst unbegrenzt (rotate-log.sh greift nur beim Start): logrotate prüft täglich.
# copytruncate: systemd hält die Datei offen und schreibt weiter ans Ende – kein Neustart nötig.
if [ -d "$(dirname "$LOGROTATE_FILE")" ]; then
  cat >"$LOGROTATE_FILE" <<ROT
$LOGDIR/server.log {
  weekly
  maxsize 10M
  rotate 4
  compress
  delaycompress
  missingok
  notifempty
  copytruncate
}
ROT
else
  echo "Hinweis: logrotate fehlt – server.log wird nur bei jedem Neustart auf 5 MB begrenzt (einrichten: sudo apt install logrotate, dann bash scripts/service.sh)."
fi
systemctl daemon-reload
systemctl stop "$UNIT" 2>/dev/null || true
bash scripts/rotate-log.sh "$LOGDIR/server.log" # Dienst ist jetzt aus ⇒ Protokoll gefahrlos begrenzen
systemctl reset-failed "$UNIT" 2>/dev/null || true # nach zu vielen Fehlstarts sonst „start request repeated too quickly“
systemctl enable --now "$UNIT" >/dev/null 2>&1 || { echo "✘ Dienst ließ sich nicht starten: systemctl status $UNIT"; exit 1; }
started || not_started
echo "✔ Dienst läuft (nur auf diesem Rechner: http://localhost:$PORT). Log: $LOGDIR/server.log"
# Nächtliches Update nach .env (AUTO_UPDATE=1) ein- oder ausschalten – darf scheitern: der Dienst läuft ja
if [ -f scripts/install-linux-autoupdate.sh ]; then bash scripts/install-linux-autoupdate.sh || echo "(Nächtliches Update gerade nicht eingerichtet – Grund siehe oben.)"; fi
# Den Einrichtungscode gibt es nur, solange noch niemand eingerichtet ist (dann steht er beim Start im Protokoll)
if tail -n 200 "$LOGDIR/server.log" 2>/dev/null | grep -q Einrichtungscode; then echo "  Einrichtungscode (Ersteinrichtung): grep Einrichtungscode $LOGDIR/server.log"; fi
