#!/usr/bin/env bash
# Startet den echten Server mit leerer Datenbank und prueft die wichtigsten Wege per HTTP.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT=${SMOKE_PORT:-8799}
DATA=$(mktemp -d)
LOG="$DATA/server.log"
# Sicherung am zweiten Ort an (für die Rückspiel-Übung am Ende); Ordner liegt außerhalb der Daten wie beim echten Betrieb
OFF=$(mktemp -d); SICHER_PW="smoke-sicherung-passwort"
if curl -s -o /dev/null "http://localhost:$PORT/"; then echo "✗ Port $PORT ist belegt (läuft noch ein Server?) – SMOKE_PORT=… setzen"; exit 1; fi
BACKUP_DIR="$OFF" BACKUP_PASSWORD="$SICHER_PW" DATA_DIR="$DATA" PORT=$PORT node server/index.ts >"$LOG" 2>&1 &
PID=$!
# Aufräumen: Server beenden UND auf ihn warten – beim Beenden schreibt er noch Daten/Sicherung; sonst räumt
# rm -rf gleichzeitig auf und scheitert („Directory not empty“). Danach zweiter Versuch, falls noch etwas nachkommt.
cleanup() { kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; rm -rf "$DATA" "$OFF" 2>/dev/null || { sleep 0.5; rm -rf "$DATA" "$OFF"; }; }
trap cleanup EXIT
for _ in $(seq 1 40); do curl -sf "http://localhost:$PORT/api/auth/status" >/dev/null && break; sleep 0.25; done

B="http://localhost:$PORT/api"; J='content-type: application/json'; JAR="$DATA/jar"
CODE=$(grep -o 'Einrichtungscode: [A-Z0-9-]*' "$LOG" | awk '{print $2}')
fail() { echo "✗ $1"; cat "$LOG"; exit 1; }
expect() { [ "$2" = "$3" ] && echo "✓ $1" || fail "$1 (erwartet $3, war $2)"; }

expect "Ersteinrichtung nötig"   "$(curl -s $B/auth/status | grep -c '"setupRequired":true')" 1
expect "Ohne Login gesperrt"     "$(curl -s -o /dev/null -w '%{http_code}' $B/todos)" 401
expect "Admin anlegen"           "$(curl -s -o /dev/null -w '%{http_code}' -c "$JAR" -X POST -H "$J" -d "{\"setupCode\":\"$CODE\",\"username\":\"admin\",\"password\":\"smoke-test-passwort\"}" $B/auth/setup)" 200
expect "Termine abrufbar"        "$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR" "$B/events?from=2026-01-01T00:00:00Z&to=2026-01-08T00:00:00Z")" 200
expect "Suche"                   "$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR" "$B/search?q=milch")" 200
if [ -f dist/index.html ]; then
  expect "Web-App ausgeliefert"  "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:$PORT/)" 200
  expect "Security-Header (CSP)" "$(curl -sI http://localhost:$PORT/ | grep -ci 'content-security-policy')" 1
  # Nach einem Update keine alten Grafiken: Seite und Icons immer nachfragen, Dateien mit Prüfwert ewig behalten
  expect "Seite wird nachgefragt"  "$(curl -sI http://localhost:$PORT/icon.svg | grep -ci 'cache-control: no-cache')" 1
  asset="$(ls dist/assets/index-*.js | head -1)"
  expect "Assets bleiben gespeichert" "$(curl -sI "http://localhost:$PORT/assets/$(basename "$asset")" | grep -ci 'immutable')" 1
  expect "Dateien gepackt"       "$(curl -s -o /dev/null -D - -H "Accept-Encoding: gzip" "http://localhost:$PORT/assets/$(basename "$asset")" | grep -ci "content-encoding: gzip")" 1
fi

# Rücksicherung echt durchspielen: Sicherung am zweiten Ort → Kompass aus → npm run restore in einen neuen Ordner →
# Kompass dort starten → mit dem alten Passwort anmelden → die Aufgabe ist da (docs/SETUP-Linux.md, „Zurückspielen üben“)
rm -f "$OFF"/*.enc # die Sicherung vom Start (noch ohne Konto) zählt nicht; die nächste Änderung schreibt sofort eine neue
expect "Aufgabe anlegen"         "$(curl -s -o /dev/null -w '%{http_code}' -b "$JAR" -X POST -H "$J" -d '{"title":"Rückspiel-Probe","list":"todo"}' $B/todos)" 201
for _ in $(seq 1 40); do ls "$OFF"/kompass-*.json.enc >/dev/null 2>&1 && break; sleep 0.25; done
ENC="$(ls "$OFF"/kompass-*.json.enc 2>/dev/null | head -1)"
[ -n "$ENC" ] || fail "Sicherung am zweiten Ort geschrieben"
echo "✓ Sicherung am zweiten Ort geschrieben"
kill "$PID"; wait "$PID" 2>/dev/null || true
NEU="$DATA/zurueck"
DATA_DIR="$NEU" BACKUP_PASSWORD="$SICHER_PW" node server/restore-cli.ts "$ENC" >"$DATA/restore.log" 2>&1 || { cat "$DATA/restore.log"; fail "npm run restore"; }
echo "✓ Zurückgespielt ($(grep -o '[0-9]* Personen' "$DATA/restore.log"))"
[ -f "$NEU/secret.key" ] || fail "Schlüssel der Zugangsdaten mit zurückgespielt"
LOG="$DATA/server-zurueck.log"
DATA_DIR="$NEU" PORT=$PORT node server/index.ts >"$LOG" 2>&1 &
PID=$!
for _ in $(seq 1 40); do curl -sf "$B/auth/status" >/dev/null && break; sleep 0.25; done
JAR2="$DATA/jar2"
expect "Keine neue Einrichtung"  "$(curl -s $B/auth/status | grep -c '"setupRequired":false')" 1
expect "Anmelden mit altem Passwort" "$(curl -s -o /dev/null -w '%{http_code}' -c "$JAR2" -X POST -H "$J" -d '{"username":"admin","password":"smoke-test-passwort"}' $B/auth/login)" 200
expect "Aufgabe ist zurück"      "$(curl -s -b "$JAR2" $B/todos | grep -c 'Rückspiel-Probe')" 1
