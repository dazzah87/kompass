#!/usr/bin/env bash
# Kompass aktualisieren (macOS): holen → installieren (npm ci) → bauen → Dienst neu starten → pruefen.
#   npm run update
# Bricht bei jedem Fehler mit klarer Meldung ab. Familiendaten (data/) und .env werden nie angefasst.
#
# Alles steckt in main(): bash liest die Funktion komplett ein, bevor sie laeuft.
# So stoert es nicht, dass `git pull` dieses Skript waehrend der Ausfuehrung aktualisiert.
set -euo pipefail

main() {
  cd "$(dirname "$0")/.."
  local log="$HOME/Library/Logs/Kompass/server.log"
  step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$1"; }
  fail() { printf '\n\033[1;31m✘ %s\033[0m\n' "$1" >&2; exit 1; }

  [ -d .git ] || fail "Dieser Ordner ist keine Git-Kopie – Anleitung: docs/SETUP-macOS.md (Abschnitt „Aktualisieren“)."
  # package-lock.json schreibt npm selbst um (z. B. Mac-spezifische Pakete) – das ist keine echte Aenderung
  if ! git diff --quiet -- package-lock.json; then
    git checkout -- package-lock.json && echo "(package-lock.json von npm verändert – zurückgesetzt)"
  fi
  if ! git diff --quiet || ! git diff --cached --quiet; then
    git status --short --untracked-files=no
    fail "Hier wurden Dateien geändert (siehe oben). Erst klären, z. B. mit „git stash“, dann erneut: npm run update"
  fi

  local before; before="$(git rev-parse --short HEAD)"
  local since; since="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

  step "Neueste Version holen"
  git pull --ff-only || fail "Holen fehlgeschlagen (Internet? GitHub-Anmeldung: gh auth login)."
  local after; after="$(git rev-parse --short HEAD)"
  [ "$before" = "$after" ] && echo "Schon aktuell ($after)." || echo "$before → $after"

  # npm ci: genau die festgelegten Versionen, veraendert package-lock.json nicht (naechstes Update bleibt sauber)
  step "Pakete installieren";  npm ci --no-fund --no-audit || fail "Installieren fehlgeschlagen (npm ci)."
  step "Oberfläche bauen";      npm run build || fail "Bauen fehlgeschlagen – nichts neu gestartet, die alte Version läuft weiter."
  step "Dienst neu starten";    bash scripts/install-macos-service.sh || fail "Dienst ließ sich nicht starten."

  step "Prüfen"
  local port; port="$(sed -nE 's/^[[:space:]]*PORT[[:space:]]*=[[:space:]]*["'\'']?([0-9]+).*/\1/p' .env 2>/dev/null | tail -1 || true)"; port="${port:-8787}"
  local health=""
  for _ in $(seq 1 30); do
    health="$(curl -fsS -m 2 "http://localhost:$port/api/health" 2>/dev/null || true)"
    # Nur der NEU gestartete Server zaehlt (Startzeit nach Beginn des Updates)
    local started; started="$(printf '%s' "$health" | sed -nE 's/.*"startedAt":"([^"]+)".*/\1/p')"
    # Sekundengenau vergleichen (Server liefert Millisekunden, „date“ nicht)
    if [ -n "$started" ] && [[ ! "${started:0:19}" < "${since:0:19}" ]]; then
      local version; version="$(printf '%s' "$health" | sed -nE 's/.*"version":"([^"]+)".*/\1/p')"
      printf '\n\033[1;32m✔ Kompass %s läuft auf http://localhost:%s (Stand %s)\033[0m\n' "$version" "$port" "$after"
      echo "  Falls der Browser noch die alte Ansicht zeigt: einmal neu laden (⌘ + Shift + R)."
      return 0
    fi
    sleep 1
  done
  echo "Letzte Zeilen aus dem Server-Protokoll:"; tail -15 "$log" 2>/dev/null || true
  fail "Der neu gestartete Server antwortet nicht. Bitte die Zeilen oben weitergeben (z. B. an Claude)."
}

main "$@"
