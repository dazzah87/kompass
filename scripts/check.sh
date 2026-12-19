#!/usr/bin/env bash
# Komplette Qualitaetspruefung – vor jedem Commit ausfuehren: npm run check
set -euo pipefail
cd "$(dirname "$0")/.."
step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$1"; }
step "Typen (tsc)";        npx tsc --noEmit
# Server und shared/ zusätzlich wie Node sie sieht: ohne DOM, relative Importe mit .ts (tsconfig.server.json)
step "Typen Server";       npx tsc -p tsconfig.server.json
step "Formatierung";      bash scripts/format.sh
step "Lint (eslint)";      npx eslint . --max-warnings=0
step "Tests + Abdeckung";  npx vitest run --coverage
step "Abdeckung je Datei"; node scripts/coverage-floor.ts
step "Build (vite)";       npx vite build --logLevel warn
# Startpaket (komprimiert) darf nicht unbemerkt wachsen – Seltenes wird erst bei Bedarf geladen (src/components/lazy.tsx)
step "Startpaket-Größe"
# das Startpaket ist das Modul, das dist/index.html lädt (nicht per Dateisuche – alte oder zweite index-*.js stören so nicht)
main="dist$(grep -o '<script type="module"[^>]* src="[^"]*"' dist/index.html | sed 's/.* src="//; s/"$//')"
[ -f "$main" ] || { echo "✘ Startpaket in dist/index.html nicht gefunden" >&2; exit 1; }
size="$(gzip -c "$main" | wc -c | tr -d ' ')"; limit=140000
echo "$(basename "$main"): $((size / 1024)) KB komprimiert (Grenze $((limit / 1024)) KB)"
[ "$size" -le "$limit" ] || { echo "✘ Startpaket zu groß – Seltenes per lazy.tsx auslagern" >&2; exit 1; }
step "Smoke-Test";         bash scripts/smoke.sh
printf '\n\033[1;32m✔ Alles grün\033[0m\n'
