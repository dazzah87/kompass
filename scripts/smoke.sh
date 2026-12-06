#!/usr/bin/env bash
# Startet den echten Server mit leerer Datenbank und prueft die wichtigsten Wege per HTTP.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT=${SMOKE_PORT:-8799}
DATA=$(mktemp -d)
LOG="$DATA/server.log"
if curl -s -o /dev/null "http://localhost:$PORT/"; then echo "✗ Port $PORT ist belegt (läuft noch ein Server?) – SMOKE_PORT=… setzen"; exit 1; fi
DATA_DIR="$DATA" PORT=$PORT node server/index.ts >"$LOG" 2>&1 &
PID=$!
# Aufräumen: Server beenden UND auf ihn warten – beim Beenden schreibt er noch Daten/Sicherung; sonst räumt
# rm -rf gleichzeitig auf und scheitert („Directory not empty“). Danach zweiter Versuch, falls noch etwas nachkommt.
cleanup() { kill "$PID" 2>/dev/null || true; wait "$PID" 2>/dev/null || true; rm -rf "$DATA" 2>/dev/null || { sleep 0.5; rm -rf "$DATA"; }; }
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
fi
