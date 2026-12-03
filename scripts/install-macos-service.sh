#!/usr/bin/env bash
# macOS: Praekerly beim Anmelden automatisch starten (launchd) und bei Absturz neu starten.
#   bash scripts/install-macos-service.sh          installieren/aktualisieren
#   bash scripts/install-macos-service.sh remove   entfernen
set -euo pipefail
cd "$(dirname "$0")/.."
LABEL="de.praekerly.server"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DIR="$(pwd)"
LOGDIR="$HOME/Library/Logs/Praekerly"
# Sonderzeichen (&, <, >, ", ') in Pfaden fuer XML maskieren
xml() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g' -e "s/'/\&apos;/g"; }

if [ "${1:-}" = "remove" ]; then
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"; echo "Dienst entfernt."; exit 0
fi

NPX="$(command -v npx)" || { echo "Node.js fehlt: brew install node@22"; exit 1; }
[ -f dist/index.html ] || npm run build
mkdir -p "$LOGDIR" "$(dirname "$PLIST")"
cat >"$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$(xml "$DIR")</string>
  <key>ProgramArguments</key><array><string>$(xml "$NPX")</string><string>tsx</string><string>server/index.ts</string></array>
  <key>EnvironmentVariables</key><dict>
    <key>PATH</key><string>$(xml "$(dirname "$NPX")"):/usr/bin:/bin</string>
    <key>NODE_ENV</key><string>production</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$(xml "$LOGDIR")/server.log</string>
  <key>StandardErrorPath</key><string>$(xml "$LOGDIR")/server.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "✔ Dienst läuft. Log: $LOGDIR/server.log"
echo "  Einrichtungscode (beim ersten Start): grep Einrichtungscode \"$LOGDIR/server.log\""
