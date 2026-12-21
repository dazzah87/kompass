#!/usr/bin/env bash
# Vorlesestimme „Eva“ einrichten: Piper (OHF-Voice/piper1-gpl, freie Sprachausgabe, läuft nur auf diesem Rechner) + deutsche Stimme eva_k.
# Läuft am Ende von bash scripts/update.sh (kompass-update); einzeln: bash scripts/piper.sh
# Lädt beides nach .piper/ (nicht in Git; Piper als Python-Umgebung .piper/venv) – nur mit festem Prüfwert (SHA-256), sonst wird nichts übernommen.
# Schon eingerichtet ⇒ nichts zu tun. Nur Linux (x86_64/aarch64); anderswo und bei jedem Fehler liest Kompass
# weiter mit der Gerätestimme (server/addons/tts/tts.ts meldet „nicht verfügbar“).
set -euo pipefail
cd "$(dirname "$0")/.."

PIPER_VERSION=1.9.1
VOICE=de_DE-eva_k-x_low
# Stimmen-Stand v1.0.0 von rhasspy/piper-voices (Hugging Face); Datensatz M-AILABS (MODEL_CARD)
VOICE_URL=https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/de/de_DE/eva_k/x_low
VOICE_SHA=e88cf290fbfb768bf111330d2e8a46e376b0d85e3423a28bfebbc863a260dad8
# Mit der Python-Version: nach einem Debian-Update (neues python3) passt die alte Umgebung nicht mehr ⇒ neu einrichten
WANT="piper-tts $PIPER_VERSION $VOICE py$(python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null || true)"
PY=.piper/venv/bin/python

case "${KOMPASS_TEST_ARCH:-$(uname -s)-$(uname -m)}" in
  Linux-x86_64 | Linux-aarch64 | Linux-arm64) ;;
  *) echo "Vorlesestimme Eva gibt es nur auf dem Linux-Server – hier liest die Gerätestimme."; exit 0 ;;
esac

if [ "$(cat .piper/stand 2>/dev/null || true)" = "$WANT" ] && [ -x "$PY" ] && [ -f ".piper/voices/$VOICE.onnx" ]; then
  echo "Vorlesestimme Eva ist eingerichtet."; exit 0
fi

# Piper (OHF-Voice/piper1-gpl) kommt als Python-Paket: braucht python3 mit venv (Debian: Paket python3-venv)
python3 -c 'import venv, ensurepip' 2>/dev/null \
  || { echo "Für die Vorlesestimme fehlt Python mit venv – einmal: apt-get install -y python3-venv (dann erneut kompass-update)." >&2; exit 1; }

new=.piper.new
rm -rf "$new"; mkdir -p "$new/voices"
trap 'rm -rf "$new"' EXIT
get() { curl -fsSL --retry 2 --connect-timeout 20 -m 600 -o "$2" "$1"; }
sha_ok() { [ "$(sha256sum "$1" | cut -d' ' -f1)" = "$2" ]; }

echo "Stimme Eva laden …"
get "$VOICE_URL/$VOICE.onnx" "$new/voices/$VOICE.onnx"
sha_ok "$new/voices/$VOICE.onnx" "$VOICE_SHA" || { echo "Stimme Eva: Prüfwert stimmt nicht – nicht übernommen." >&2; exit 1; }
get "$VOICE_URL/$VOICE.onnx.json" "$new/voices/$VOICE.onnx.json"
# Einstellungen der Stimme (klein, ohne festen Prüfwert): muss gültiges JSON dieser Stimme sein
node -e 'const c = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); if (c.dataset !== "eva_k" || typeof c.phoneme_id_map !== "object") process.exit(1)' "$new/voices/$VOICE.onnx.json" \
  || { echo "Stimme Eva: Einstellungen unbrauchbar – nicht übernommen." >&2; exit 1; }

echo "Piper $PIPER_VERSION einrichten …"
# Nur fertige Pakete (keine Installationsskripte, läuft als root), jedes mit festem Prüfwert (scripts/piper-requirements.txt)
python3 -m venv "$new/venv"
"$new/venv/bin/python" -m pip install -q --no-cache-dir --disable-pip-version-check --require-hashes --only-binary=:all: \
  -r scripts/piper-requirements.txt || { echo "Piper: Pakete ließen sich nicht einrichten – nicht übernommen." >&2; exit 1; }

[ "$(id -u)" = 0 ] && chown -R root:root "$new"
chmod -R u+rwX,go+rX,go-w "$new" # der Dienst läuft als eigener Nutzer und muss lesen und starten dürfen

echo "Probe sprechen …"
# Als root: Probe mit den Rechten des Dienstnutzers (PIPER_AS, von update.sh) – zeigt auch, dass er Piper starten darf
as=()
[ "$(id -u)" = 0 ] && [ -n "${PIPER_AS:-}" ] && [ "$PIPER_AS" != root ] && as=(runuser -u "$PIPER_AS" --)
echo "Hallo, ich bin Eva." | PYTHONDONTWRITEBYTECODE=1 "${as[@]}" "$new/venv/bin/python" -m piper_tts -m "$new/voices/$VOICE.onnx" -f - > "$new/probe.wav" 2>/dev/null || true
[ "$(wc -c < "$new/probe.wav")" -gt 1000 ] || { echo "Piper spricht hier nicht (Probe leer) – nicht übernommen." >&2; exit 1; }
rm -f "$new/probe.wav"
echo "$WANT" > "$new/stand"

rm -rf .piper.old
[ -d .piper ] && mv .piper .piper.old
mv "$new" .piper
rm -rf .piper.old
echo "Vorlesestimme Eva eingerichtet."
