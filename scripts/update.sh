#!/usr/bin/env bash
# Kompass aktualisieren (macOS und Linux): holen → installieren (npm ci) → bauen → Dienst neu starten → pruefen.
# Gibt es nichts Neues und Kompass läuft mit genau diesem Stand, endet es gleich („nichts zu tun“). Sind die Pakete
# (package.json, package-lock.json) unverändert, wird nur die Oberfläche neu gebaut, ohne npm ci.
#   bash scripts/update.sh --neu   trotzdem alles neu installieren, bauen und starten (z. B. zum Reparieren)
# Am Linux-Terminal läuft es in einer eigenen Sitzung und übersteht eine abreißende SSH-Verbindung (setsid, unten).
# Installieren und Bauen laufen auf dem Linux-Server als Nutzer „kompass-bau“ ohne Rechte (scripts/build.sh).
#   bash scripts/update.sh
# Bricht bei jedem Fehler mit klarer Meldung ab. .env wird nie angefasst, Familiendaten (data/) nur im Notfall unten.
# Laeuft die neue Version nicht (Installieren, Bauen, Start oder Pruefung scheitert), kehrt es automatisch
# zur vorherigen Version zurueck und startet diese wieder (Ende mit Code 2). Hatte die neue Version den Datenstand
# schon angehoben, wird dabei die Kopie von vor dem Update zurueckgelegt (node server/restore-cli.ts; der Stand danach bleibt liegen).
# Die Pakete (node_modules) der laufenden Version liegen waehrend des Updates in .update/: scheitert npm ci (z. B. kein
# Internet), kommen sie zurueck – der Dienst startet dann auch nach dem naechsten Neustart, und der Rueckweg braucht
# kein Internet. Nur ein Update zur Zeit (Sperre .update/lock; bleibt sie nach einem Absturz liegen, wird sie erkannt).
# Laeuft Kompass, kann aber db.json nicht speichern (z. B. Platte voll), endet es laut mit Code 3 – ein
# Zurueckkehren hilft da nicht.
#
# Alles steckt in main(): bash liest die Funktion komplett ein, bevor sie laeuft.
# So stoert es nicht, dass `git pull` dieses Skript waehrend der Ausfuehrung aktualisiert.
set -euo pipefail
# npm stellt node_modules/.bin vor alle Programme, und den Ordner füllen die Pakete: raus damit, bevor hier (auf dem Server als
# root) ein Programm startet. bash selbst hat npm dann schon gestartet – darum dort den direkten Befehl nehmen.
clean=""; IFS=: read -ra parts <<< "$PATH"
for p in "${parts[@]}"; do case "$p" in */node_modules/.bin|*/node-gyp-bin) ;; *) clean="$clean${clean:+:}$p" ;; esac; done
export PATH="$clean"
[ "$EUID" = 0 ] && [ -n "${npm_lifecycle_event:-}" ] && echo "Hinweis: als root bitte ohne npm starten: bash scripts/update.sh (docs/SETUP-Linux.md)" >&2

main() {
  cd "$(dirname "$0")/.."
  local log; log="$(bash scripts/service.sh logfile 2>/dev/null || true)"
  step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$1"; }
  fail() { printf '\n\033[1;31m✘ %s\033[0m\n' "$1" >&2; exit 1; }
  local fresh=""
  case "${1:-}" in
    --neu) fresh=1 ;;
    "") ;;
    *) fail "Unbekannte Angabe „$1“. Möglich ist nur --neu (alles neu installieren, bauen und starten)." ;;
  esac

  [ -d .git ] || fail "Dieser Ordner ist keine Git-Kopie – Anleitung: docs/SETUP-macOS.md (Abschnitt „Aktualisieren“)."
  # Reißt die SSH-Verbindung mitten im Update ab, endete es bisher zwischen Stopp und Start – Kompass blieb aus. Darum am
  # Terminal (Linux, setsid aus util-linux) in einer eigenen Sitzung weiterlaufen lassen und nur das Protokoll mitlesen:
  # fällt die Verbindung weg (oder Strg-C), läuft das Update trotzdem zu Ende.
  if [ -z "${KOMPASS_DETACHED:-}" ] && { [ -t 0 ] || [ -n "${KOMPASS_TEST_DETACH:-}" ]; } && setsid --help 2>&1 | grep -q -- '--wait'; then
    mkdir -p .update
    local out=.update/letztes-update.log pid code=0
    : > "$out"
    echo "(Update läuft unabhängig von dieser Verbindung weiter; Protokoll: $(pwd)/$out)"
    KOMPASS_DETACHED=1 setsid --wait bash scripts/update.sh "$@" < /dev/null > "$out" 2>&1 &
    pid=$!
    tail -n +1 -f --pid="$pid" "$out" 2>/dev/null || true
    wait "$pid" || code=$?
    exit "$code"
  fi
  # Sperre: ein Symlink auf die eigene Prozessnummer – „ln -s“ legt ihn in einem Schritt an oder scheitert (flock fehlt
  # am Mac). Lebt der Prozess nicht mehr (Absturz, Neustart des Rechners), ist sie verwaist und wird übernommen.
  mkdir -p .update
  update_alive() {
    [[ "$1" =~ ^[0-9]+$ ]] && kill -0 "$1" 2>/dev/null || return 1
    # Linux: nach einem Neustart kann die Nummer einem fremden Prozess gehören
    [ -r "/proc/$1/cmdline" ] || return 0
    tr '\0' ' ' < "/proc/$1/cmdline" | grep -q 'update.sh'
  }
  if ! ln -s "$$" .update/lock 2>/dev/null; then
    local other; other="$(readlink .update/lock 2>/dev/null || true)"
    # Sperre gerade freigegeben (anderes Update fertig): normal neu anlegen statt übernehmen – „mv -f“ unten könnte sonst
    # die Sperre eines dritten Updates überschreiben, das sie inzwischen angelegt hat
    if [ -z "$other" ] && [ ! -e .update/lock ] && [ ! -L .update/lock ]; then ln -s "$$" .update/lock 2>/dev/null || fail "Es läuft schon ein Update. Erst abwarten, dann erneut: bash scripts/update.sh"; fi
  fi
  if [ "$(readlink .update/lock 2>/dev/null || true)" != "$$" ]; then
    update_alive "$other" && fail "Es läuft schon ein Update (Prozess $other). Erst abwarten, dann erneut: bash scripts/update.sh – ist sicher keins mehr aktiv: rm .update/lock"
    # Übernehmen nur mit eigenem Übernahme-Zeichen („ln -s“ gelingt nur einem) und danach erneut prüfen: sonst könnte ein
    # zweites Update, das dieselbe verwaiste Sperre gesehen hat, die frisch übernommene Sperre des ersten wegräumen
    local taker; taker="$(readlink .update/takeover 2>/dev/null || true)"
    if [ -n "$taker" ] && ! update_alive "$taker"; then rm -f .update/takeover; fi # Übernahme brach selbst ab
    ln -s "$$" .update/takeover 2>/dev/null || fail "Es läuft schon ein Update. Erst abwarten, dann erneut: bash scripts/update.sh"
    if [ "$(readlink .update/lock 2>/dev/null || true)" != "$other" ]; then
      rm -f .update/takeover
      fail "Es läuft schon ein Update. Erst abwarten, dann erneut: bash scripts/update.sh"
    fi
    ln -s "$$" ".update/lock-neu-$$" && mv -f ".update/lock-neu-$$" .update/lock
    rm -f .update/takeover
    echo "(Sperre eines abgebrochenen Updates entfernt)"
  fi
  # Pakete der laufenden Version: beiseitelegen, zurücklegen, verwerfen
  local kept=.update/node_modules
  # Die gebaute Oberfläche (dist/) ebenso: der Rückweg braucht dann weder Internet noch einen neuen Bau
  # Pakete unverändert ($same_lock): sie bleiben, wo sie sind – nur dist/ wird beiseitegelegt
  keep_modules() { rm -rf "$kept" .update/dist; if [ -z "$same_lock" ] && [ -d node_modules ]; then mv node_modules "$kept"; fi; if [ -d dist ]; then mv dist .update/dist; fi; }
  restore_modules() {
    if [ -d .update/dist ]; then rm -rf dist; mv .update/dist dist; fi
    [ -d .update/node_modules ] || return 1; rm -rf node_modules; mv .update/node_modules node_modules
  }
  # Endet das Skript unterwegs (Fehler, Strg-C, SSH weg): beiseitegelegte Pakete zurück, sonst fehlen sie beim nächsten
  # Neustart des Dienstes. Nach Erfolg sind sie schon verworfen. Die Sperre nur entfernen, wenn sie noch die eigene ist.
  trap 'restore_modules || true; [ "$(readlink .update/lock 2>/dev/null)" = "$$" ] && rm -f .update/lock' EXIT
  trap 'exit 130' INT TERM HUP
  # Ein früheres Update brach mitten im Installieren ab (Strom weg): dessen beiseitegelegte Pakete sind der letzte heile Stand
  restore_modules && echo "(Pakete aus einem abgebrochenen Update zurückgelegt)"
  # package-lock.json schreibt npm selbst um (z. B. Mac-spezifische Pakete) – das ist keine echte Aenderung
  if ! git diff --quiet -- package-lock.json; then
    git checkout -- package-lock.json && echo "(package-lock.json von npm verändert – zurückgesetzt)"
  fi
  if ! git diff --quiet || ! git diff --cached --quiet; then
    git status --short --untracked-files=no
    fail "Hier wurden Dateien geändert (siehe oben). Erst klären, z. B. mit „git stash“, dann erneut: bash scripts/update.sh"
  fi

  local before; before="$(git rev-parse HEAD)"
  # Wert aus .env (ohne Anführungszeichen), sonst leer
  env_value() { sed -nE "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*[\"']?([^\"'#]*[^\"'#[:space:]])[\"']?.*/\\1/p" .env 2>/dev/null | tail -1 || true; }
  local port; port="$(env_value PORT)"; port="${port:-8787}"
  local data_dir; data_dir="$(env_value DATA_DIR)"; data_dir="${data_dir:-data}"
  # Beginn dieses Updates (ms) – Kopien „vor-update-v…-<ms>.json“ danach stammen von der neuen Version
  local started_ms; started_ms="$(( $(date +%s) * 1000 ))"
  # Server läuft, kann aber db.json nicht speichern (503, ok:false) – laut melden, Code 3; Zurückkehren hilft da nicht
  cannot_save() {
    printf '%s' "$1" | grep -q '"ok":false' || return 1
    printf '\n\033[1;31m✘ %s\033[0m\n' "$2" >&2
    echo "Letzte Zeilen aus dem Server-Protokoll:" >&2; tail -15 "$log" 2>/dev/null | LC_ALL=C tr -d '\000-\010\013-\037\177' >&2 || true
    exit 3
  }
  # Schon VOR dem Update: ein Neustart jetzt verlöre alles seit dem letzten Speichern
  local running; running="$(curl -sS -m 2 "http://localhost:$port/api/health" 2>/dev/null || true)"
  cannot_save "$running" \
    "Kompass kann gerade db.json nicht speichern (Platte voll?). Erst Platz schaffen, dann erneut: bash scripts/update.sh – ein Neustart jetzt verlöre die letzten Änderungen." || true

  # Antwortet der NEU gestartete Server? (Startzeit nach $1, sekundengenau – Server liefert ms, „date“ nicht)
  healthy() {
    local since="$1" started
    for _ in $(seq 1 "${KOMPASS_HEALTH_TRIES:-30}"); do
      # ohne -f: auch 503 („kann nicht speichern“) zeigt den Start – der Grund steht in $health (unten ausgewertet)
      health="$(curl -sS -m 2 "http://localhost:$port/api/health" 2>/dev/null || true)"
      started="$(printf '%s' "$health" | sed -nE 's/.*"startedAt":"([^"]+)".*/\1/p')"
      if [ -n "$started" ] && [[ ! "${started:0:19}" < "${since:0:19}" ]]; then return 0; fi
      sleep "${KOMPASS_HEALTH_SLEEP:-1}"
    done
    return 1
  }
  # Zurück zu einer Version von vor scripts/build.sh: dort wie früher (als root ohne Installationsskripte der Pakete)
  build() {
    if [ -f scripts/build.sh ]; then bash scripts/build.sh "$@"; return; fi
    local flags=(--no-fund --no-audit); [ "${KOMPASS_TEST_UID:-$(id -u)}" = 0 ] && flags+=(--ignore-scripts)
    if [ "${1:-}" != reuse ]; then npm ci "${flags[@]}" || { echo "Installieren fehlgeschlagen (npm ci)." >&2; return 1; }; fi
    npm run build:ui || { echo "Bauen fehlgeschlagen." >&2; return 1; }
  }
  # installieren → bauen → neu starten → pruefen; Rueckgabe ≠ 0 mit Grund auf stderr
  # $1 = reuse: Pakete nicht neu installieren (die zurückgelegten der vorherigen Version passen schon)
  deploy() {
    local since; since="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    # Installieren und Bauen: als root (Linux-Server, kompass-update) über den Nutzer „kompass-bau“ ohne Rechte (scripts/build.sh)
    if [ "${1:-}" = reuse ] && [ -f dist/index.html ]; then step "Pakete und Oberfläche der vorherigen Version wiederverwenden"
    elif [ "${1:-}" = reuse ] && [ -n "$same_lock" ]; then step "Oberfläche bauen (Pakete unverändert)"; build reuse || return 1
    elif [ "${1:-}" = reuse ]; then step "Pakete der vorherigen Version wiederverwenden"; step "Oberfläche bauen"; build reuse || return 1
    else step "Pakete installieren und Oberfläche bauen"; build || return 1; fi
    step "Dienst neu starten";   bash scripts/service.sh || { echo "Dienst ließ sich nicht starten." >&2; return 1; }
    step "Prüfen";               healthy "$since" || { echo "Der neu gestartete Server antwortet nicht." >&2; return 1; }
  }

  # Kopie zurückspielen – als root (kompass-update) mit den Rechten des Dienstnutzers, dem data/ gehört: sonst folgte
  # ein Schritt mit allen Rechten Verknüpfungen, die der Dienst in data/ anlegen kann (Audit H5)
  data_owner() { echo "${KOMPASS_TEST_DATA_OWNER:-$(stat -c %U "$data_dir" 2>/dev/null || echo root)}"; }
  restore_copy() {
    local owner; owner="$(data_owner)"
    if [ "${KOMPASS_TEST_UID:-$(id -u)}" = 0 ] && [ "$owner" != root ]; then
      runuser -u "$owner" -- node server/restore-cli.ts "$1"
    else
      node server/restore-cli.ts "$1"
    fi
  }

  step "Neueste Version holen"
  git pull --ff-only || fail "Holen fehlgeschlagen (Internet? GitHub-Anmeldung: gh auth login)."
  local after; after="$(git rev-parse HEAD)"
  [ "$before" = "$after" ] && echo "Schon aktuell (${after:0:7})." || echo "${before:0:7} → ${after:0:7}"

  # Vorlesestimme Eva (Piper): darf scheitern – Kompass liest dann mit der Gerätestimme, beim nächsten Update neuer Versuch
  voice() {
    [ -f scripts/piper.sh ] || return 0
    step "Vorlesestimme Eva"
    PIPER_AS="$(stat -c %U "$data_dir" 2>/dev/null || true)" bash scripts/piper.sh || echo "(Vorlesestimme Eva gerade nicht eingerichtet – Kompass liest solange mit der Gerätestimme.)"
    # Mithören für „Kurz gemeldet“ (faster-whisper): darf ebenso scheitern – dann Themen aus dem Stream
    if [ -f scripts/whisper.sh ]; then
      step "Mithören (Spracherkennung)"
      WHISPER_AS="$(stat -c %U "$data_dir" 2>/dev/null || true)" bash scripts/whisper.sh || echo "(Mithören gerade nicht eingerichtet – „Kurz gemeldet“ nimmt solange die Themen aus dem Stream.)"
    fi
  }
  # .update/fertig: Stand, für den Pakete und Oberfläche zuletzt fertig gebaut wurden und der Dienst lief
  local mark=.update/fertig last
  last="$(cat "$mark" 2>/dev/null || true)"
  [[ "$last" =~ ^[0-9a-f]{40}$ ]] && git cat-file -e "$last^{commit}" 2>/dev/null || last=""
  local have_modules=""; [ -n "$(ls -A node_modules 2>/dev/null)" ] && have_modules=1
  # Nichts Neues, und Kompass läuft mit genau diesem Stand: kein Installieren, Bauen und Neustart nötig
  if [ -z "$fresh" ] && [ "$before" = "$after" ] && [ "$last" = "$after" ] && [ -n "$have_modules" ] && [ -f dist/index.html ] \
     && printf '%s' "$running" | grep -q '"startedAt"'; then
    voice
    printf '\n\033[1;32m✔ Kompass läuft schon mit dem neuesten Stand (%s) – nichts zu tun.\033[0m\n' "${after:0:7}"
    echo "  Trotzdem alles neu installieren, bauen und starten: bash scripts/update.sh --neu"
    return 0
  fi
  # Pakete seit dem letzten fertigen Stand unverändert: kein npm ci (spart Zeit und Internet), nur neu bauen
  local same_lock=""
  if [ -z "$fresh" ] && [ -n "$last" ] && [ -n "$have_modules" ] && git diff --quiet "$last" "$after" -- package.json package-lock.json; then same_lock=1; fi

  local health=""
  keep_modules
  if deploy ${same_lock:+reuse}; then
    rm -rf "$kept" .update/dist
    printf '%s\n' "$after" > "$mark"
    cannot_save "$health" "Kompass läuft (Stand ${after:0:7}), kann aber db.json nicht speichern – Änderungen gehen verloren. Platte voll?" || true
    voice
    printf '\n\033[1;32m✔ Kompass läuft auf http://localhost:%s (Stand %s)\033[0m\n' "$port" "${after:0:7}"
    echo "  Offene Geräte holen sich die neue Version selbst (in Ruhepausen; beim Öffnen sofort)."
    return 0
  fi

  rm -f "$mark" # Stand unklar: beim nächsten Mal alles neu
  echo "Letzte Zeilen aus dem Server-Protokoll:"; tail -15 "$log" 2>/dev/null | LC_ALL=C tr -d '\000-\010\013-\037\177' || true
  [ "$before" = "$after" ] && restore_modules && echo "(Pakete der laufenden Version zurückgelegt – sie startet auch nach einem Neustart)"
  [ "$before" = "$after" ] && fail "Kompass läuft nicht richtig – es gab keine neue Version, zu der man zurückkehren könnte. Bitte die Zeilen oben weitergeben (z. B. an Claude)."

  # Rueckweg: die vorherige, funktionierende Version wieder herstellen (data/ und .env bleiben unberuehrt)
  printf '\n\033[1;33m↩ Neue Version (%s) funktioniert nicht – zurück zu %s\033[0m\n' "${after:0:7}" "${before:0:7}"
  git reset --hard -q "$before" || fail "Zurücksetzen fehlgeschlagen. Bitte die Zeilen oben weitergeben (z. B. an Claude)."
  local install=""
  restore_modules && install=reuse
  # Pakete blieben an Ort und Stelle: passen sie auch zur vorherigen Version, wiederverwenden
  [ -n "$same_lock" ] && git diff --quiet "$before" "$after" -- package.json package-lock.json && install=reuse
  # Hat die neue Version den Datenstand schon angehoben? Dann startet die alte nicht mehr („Daten aus einer neueren
  # Version“) – also die Kopie von vor dem Update zurücklegen (der Stand danach bleibt als Sicherung liegen).
  local copy="" copy_ms=0 f ms
  for f in "$data_dir"/backups/vor-update-v*-*.json; do
    [ -e "$f" ] || continue
    ms="${f##*-}"; ms="${ms%.json}"
    [[ "$ms" =~ ^[0-9]+$ ]] && [ "$ms" -ge "$started_ms" ] || continue
    # die früheste Kopie seit Beginn = der Stand vor dem Update
    if [ -z "$copy" ] || [ "$ms" -lt "$copy_ms" ]; then copy="$f"; copy_ms="$ms"; fi
  done
  if [ -n "$copy" ]; then
    step "Datenstand von vor dem Update zurücklegen"
    bash scripts/service.sh stop || true
    local by="" owner; owner="$(data_owner)"
    [ "${KOMPASS_TEST_UID:-$(id -u)}" = 0 ] && [ "$owner" != root ] && by="runuser -u $owner -- "
    restore_copy "$copy" || fail "Datenstand ließ sich nicht zurücklegen ($copy). Kompass ist jetzt AUS.
  Von Hand: ${by}node server/restore-cli.ts \"$copy\" und danach bash scripts/service.sh start (beides im Ordner $(pwd)).
  Bitte die Zeilen oben weitergeben (z. B. an Claude)."
  fi
  if deploy "$install"; then
    printf '%s\n' "$before" > "$mark"
    cannot_save "$health" "Alte Version ${before:0:7} läuft wieder, kann aber db.json nicht speichern – Änderungen gehen verloren. Platte voll?" || true
    printf '\n\033[1;33m✔ Alte Version %s läuft wieder (http://localhost:%s). Das Update wurde zurückgenommen.\033[0m\n' "${before:0:7}" "$port"
    echo "  Die Zeilen oben zeigen, was an der neuen Version nicht ging – bitte weitergeben (z. B. an Claude)."
    exit 2
  fi
  fail "Auch die alte Version startet nicht mehr – Kompass ist jetzt AUS.
  Zustand: bash scripts/service.sh status · erneut starten: bash scripts/service.sh start (im Ordner $(pwd)).
  Bitte die Zeilen oben weitergeben (z. B. an Claude)."
}

main "$@"
