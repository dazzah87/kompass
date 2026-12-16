#!/bin/bash
# Cloud-Sitzungen (claude.ai/code): Pakete installieren, damit `npm run check` sofort läuft.
# Lokal (Mac) passiert nichts. Installiert nur, wenn sich package.json, package-lock.json
# oder dieses Skript seit der letzten erfolgreichen Installation geändert haben.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"

hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  rm -f "$hashes"
  # npm ci statt npm install: lässt package-lock.json unverändert (npm 10 im Container würde sie umschreiben)
  npm ci --no-audit --no-fund --loglevel=error
  sha256sum .claude/hooks/session-start.sh package.json package-lock.json > "$hashes" || rm -f "$hashes"
fi
