#!/usr/bin/env bash
# Komplette Qualitaetspruefung – vor jedem Commit ausfuehren: npm run check
set -euo pipefail
cd "$(dirname "$0")/.."
step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$1"; }
step "Typen (tsc)";        npx tsc --noEmit
step "Lint (eslint)";      npx eslint . --max-warnings=0
step "Tests + Abdeckung";  npx vitest run --coverage
step "Build (vite)";       npx vite build --logLevel warn
step "Smoke-Test";         bash scripts/smoke.sh
printf '\n\033[1;32m✔ Alles grün\033[0m\n'
