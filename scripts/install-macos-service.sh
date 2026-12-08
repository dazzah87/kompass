#!/usr/bin/env bash
# macOS: Kompass beim Anmelden automatisch starten (launchd) und bei Absturz neu starten.
#   bash scripts/install-macos-service.sh          installieren/aktualisieren (und starten)
#   bash scripts/install-macos-service.sh stop     anhalten (startet erst bei der naechsten Anmeldung wieder)
#   bash scripts/install-macos-service.sh start    wieder starten
#   bash scripts/install-macos-service.sh status   laeuft er?
#   bash scripts/install-macos-service.sh remove   ganz entfernen (kein Autostart mehr)
set -euo pipefail
cd "$(dirname "$0")/.."
LABEL="de.kompass.server"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DIR="$(pwd)"
LOGDIR="$HOME/Library/Logs/Kompass"
# Sonderzeichen (&, <, >, ", ') in Pfaden fuer XML maskieren
xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g' -e "s/'/\&apos;/g"; }

# PORT aus .env lesen; erlaubt Anfuehrungszeichen, Leerzeichen und Kommentar (PORT="8787"  # ...)
PORT="$(sed -nE 's/^[[:space:]]*PORT[[:space:]]*=[[:space:]]*["'\'']?([0-9]+).*/\1/p' .env 2>/dev/null | tail -1 || true)"; PORT="${PORT:-8787}"
running() { launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; }

case "${1:-}" in
  remove)
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"; echo "Dienst entfernt (kein Autostart mehr). Wieder einrichten: npm run service:install"; exit 0 ;;
  stop)
    # KeepAlive startet einen beendeten Prozess sofort neu -> den Dienst bei launchd abmelden
    if running; then launchctl bootout "gui/$(id -u)/$LABEL"; echo "Dienst angehalten. Startet bei der nächsten Anmeldung am Mac wieder (dauerhaft aus: npm run service:remove)."
    else echo "Dienst läuft nicht."; fi
    exit 0 ;;
  start)
    [ -f "$PLIST" ] || { echo "Noch nicht eingerichtet: npm run service:install"; exit 1; }
    running || bash scripts/rotate-log.sh "$LOGDIR/server.log"
    running || launchctl bootstrap "gui/$(id -u)" "$PLIST" || { sleep 2; running || launchctl bootstrap "gui/$(id -u)" "$PLIST"; }
    echo "✔ Dienst läuft (http://localhost:$PORT)."; exit 0 ;;
  status)
    if running; then echo "● Dienst läuft (Autostart an)."; elif [ -f "$PLIST" ]; then echo "○ Dienst angehalten (Autostart bei nächster Anmeldung)."; else echo "○ Dienst nicht eingerichtet."; fi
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

NODE="$(command -v node)" || { echo "Node.js fehlt: brew install node"; exit 1; }
# TypeScript fuehrt Node ab 22.18 selbst aus (kein Zusatzpaket mehr noetig)
"$NODE" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)' \
  || { echo "Node.js $("$NODE" -v) ist zu alt – nötig ist 22.18 oder neuer: brew upgrade node"; exit 1; }
[ -f dist/index.html ] || npm run build
mkdir -p "$LOGDIR" "$(dirname "$PLIST")"
cat >"$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$(xml "$DIR")</string>
  <key>ProgramArguments</key><array><string>$(xml "$NODE")</string><string>server/index.ts</string></array>
  <key>EnvironmentVariables</key><dict>
    <key>PATH</key><string>$(xml "$(dirname "$NODE")"):/usr/bin:/bin</string>
    <key>NODE_ENV</key><string>production</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$(xml "$LOGDIR")/server.log</string>
  <key>StandardErrorPath</key><string>$(xml "$LOGDIR")/server.log</string>
</dict></plist>
PL
# Neustart: bootout arbeitet im Hintergrund weiter. Ein zu fruehes bootstrap scheitert mit
# „Bootstrap failed: 5: Input/output error“ -> warten, bis der alte Dienst weg ist, und notfalls wiederholen.
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
for _ in $(seq 1 20); do running || break; sleep 0.5; done
bash scripts/rotate-log.sh "$LOGDIR/server.log" # Dienst ist jetzt aus ⇒ Protokoll gefahrlos begrenzen
ok=0
for try in 1 2 3 4 5; do
  if launchctl bootstrap "gui/$(id -u)" "$PLIST" 2>/dev/null; then ok=1; break; fi
  running && { ok=1; break; } # inzwischen doch angemeldet
  echo "  Dienst noch nicht bereit – neuer Versuch ($try/5) …"; sleep 2
done
[ "$ok" = 1 ] || { echo "✘ Dienst ließ sich nicht anmelden. Abmelden und neu versuchen: npm run service:stop && npm run service:install"; exit 1; }
echo "✔ Dienst läuft. Log: $LOGDIR/server.log"
echo "  Einrichtungscode (beim ersten Start): grep Einrichtungscode \"$LOGDIR/server.log\""
