#!/usr/bin/env bash
# Pakete installieren (npm ci) und die Oberfläche bauen – von bash scripts/update.sh und bei der Einrichtung.
# Als root (Linux-Server, kompass-update): als eigener Nutzer „kompass-bau“ ohne Rechte. Bau-Werkzeuge aus npm
# (Vite, Plugins) laufen so nie mit allen Rechten; schreiben darf er nur node_modules/, dist/ und sein eigenes Zuhause.
# Der Neustart des Dienstes bleibt bei root (scripts/update.sh). Als normaler Nutzer (Mac) wie gewohnt.
#   bash scripts/build.sh          installieren + bauen
#   bash scripts/build.sh reuse    nur bauen (Pakete liegen schon da)
set -euo pipefail
cd "$(dirname "$0")/.."
BUILD_USER="${KOMPASS_BUILD_USER:-kompass-bau}"
BUILD_HOME="${KOMPASS_BUILD_HOME:-/var/lib/kompass-bau}"
as=()
flags=(--no-fund --no-audit)
if [ "${KOMPASS_TEST_UID:-$(id -u)}" = 0 ]; then
  [[ "$BUILD_USER" =~ ^[a-z_][a-z0-9_-]{0,31}$ ]] && [ "$BUILD_USER" != root ] || { echo "✘ KOMPASS_BUILD_USER ungültig: $BUILD_USER" >&2; exit 1; }
  id -u "$BUILD_USER" >/dev/null 2>&1 || {
    useradd --system --no-create-home --home-dir "$BUILD_HOME" --shell /usr/sbin/nologin "$BUILD_USER"
    echo "Nutzer „$BUILD_USER“ zum Bauen angelegt."
  }
  # Zuhause (npm-Zwischenspeicher) nur für ihn
  mkdir -p "$BUILD_HOME"; chown "$BUILD_USER:" "$BUILD_HOME"; chmod 700 "$BUILD_HOME"
  # node_modules/ und dist/ bekommt er. Was ganz root gehört (Stand vor diesem Skript), bekommt er per chown -R – darin kann
  # er nichts angelegt haben. Gehört schon alles ihm: nichts zu tun. Gemischt (z. B. einmal von Hand als root gebaut):
  # root ändert darin nichts (er könnte Verknüpfungen angelegt haben), sondern löscht den Ordner (rm folgt keinen
  # Verknüpfungen) und legt ihn neu an – dist/ entsteht beim Bauen ohnehin neu, node_modules/ dann über npm ci.
  bau_uid="${KOMPASS_TEST_BUILD_UID:-$(id -u "$BUILD_USER")}"; root_uid="${KOMPASS_TEST_ROOT_UID:-0}"
  all_by() { [ -z "$(find "$1" ! -uid "$2" -print -quit)" ]; }
  for d in node_modules dist; do
    [ -L "$d" ] && { echo "✘ $d ist eine Verknüpfung – bitte prüfen und entfernen." >&2; exit 1; }
    if [ -d "$d" ] && ! all_by "$d" "$bau_uid"; then
      if all_by "$d" "$root_uid"; then chown -R "$BUILD_USER:" "$d"
      else echo "($d: gemischte Besitzer – neu angelegt)"; rm -rf "$d"; fi
    fi
    mkdir -p "$d"; chown "$BUILD_USER:" "$d"; chmod 755 "$d" # der Dienst-Nutzer liest beides
  done
  # Pakete eben neu angelegt ⇒ doch installieren, auch wenn nur gebaut werden sollte
  [ -z "$(ls -A node_modules)" ] && [ "${1:-}" = reuse ] && { echo "(Pakete fehlen – werden neu installiert)"; set -- ""; }
  umask 022
  # Mit frischer Umgebung (keine Zugangsdaten, kein SSH-Agent von root); git soll den root gehörenden Ordner lesen dürfen
  as=(runuser -u "$BUILD_USER" -- env -i PATH="$PATH" HOME="$BUILD_HOME" npm_config_cache="$BUILD_HOME/.npm" LANG=C.UTF-8
      GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=safe.directory GIT_CONFIG_VALUE_0="$(pwd)")
  # keine Installationsskripte der Pakete (Kompass braucht keine; esbuild bringt sein Programm als eigenes Paket mit)
  flags+=(--ignore-scripts)
fi
if [ "${1:-}" != reuse ]; then
  ${as[@]+"${as[@]}"} npm ci "${flags[@]}" || { echo "Installieren fehlgeschlagen (npm ci)." >&2; exit 1; }
fi
# nur die Oberfläche: die Typprüfung (tsc) lief schon in GitHub Actions, bevor der Stand in main kam
# ohne Vites lange Dateiliste – Fehler und Warnungen erscheinen weiter
${as[@]+"${as[@]}"} npm run build:ui -- --logLevel warn || { echo "Bauen fehlgeschlagen." >&2; exit 1; }
# Die Oberfläche liefert der Dienst aus: Verknüpfungen in dist/ könnten auf Familiendaten zeigen – dann lieber nicht weiter
if [ ${#as[@]} -gt 0 ] && [ -n "$(find dist -type l -print -quit)" ]; then
  echo "✘ dist/ enthält Verknüpfungen – das macht der normale Bau nie. Nicht übernommen, bitte prüfen." >&2; exit 1
fi
echo "Oberfläche gebaut."
