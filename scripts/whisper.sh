#!/usr/bin/env bash
# Mithören für „Kurz gemeldet“ einrichten: Spracherkennung faster-whisper (SYSTRAN, MIT) + Modell „small“
# (Systran/faster-whisper-small, MIT, von Hugging Face). Läuft nur auf diesem Rechner, kein Ton verlässt ihn.
# Läuft am Ende von npm run update (kompass-update); einzeln: bash scripts/whisper.sh
# Lädt nach .whisper/ (nicht in Git; Python-Umgebung .whisper/venv, Modell .whisper/model, etwa 0,5 GB) – nur mit festem
# Prüfwert (SHA-256), sonst wird nichts übernommen. Schon eingerichtet ⇒ nichts zu tun. Nur Linux (x86_64/aarch64);
# anderswo und bei jedem Fehler nimmt „Kurz gemeldet“ die Themen aus dem Stream (server/home/listen.ts).
set -euo pipefail
cd "$(dirname "$0")/.."

MODEL_REV=536b0662742c02347bc0e980a01041f333bce120
MODEL_URL=https://huggingface.co/Systran/faster-whisper-small/resolve/$MODEL_REV
MODEL_FILES=(
  "config.json b55496ac7940a7ae47d2c01eab40edfd8701feec1229d9cce3b40014383fb828"
  "model.bin 3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671"
  "tokenizer.json fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab"
  "vocabulary.txt 34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913"
)
# Mit Python-Version und Paketliste: nach einem Debian-Update oder neuen Paketen ⇒ neu einrichten
WANT="faster-whisper small $MODEL_REV $(sha256sum scripts/whisper-requirements.txt | cut -c1-12) py$(python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null || true)"
PY=.whisper/venv/bin/python

case "${KOMPASS_TEST_ARCH:-$(uname -s)-$(uname -m)}" in
  Linux-x86_64 | Linux-aarch64 | Linux-arm64) ;;
  *) echo "Mithören gibt es nur auf dem Linux-Server."; exit 0 ;;
esac

if [ "$(cat .whisper/stand 2>/dev/null || true)" = "$WANT" ] && [ -x "$PY" ] && [ -f .whisper/model/model.bin ]; then
  echo "Mithören ist eingerichtet."; exit 0
fi

python3 -c 'import venv, ensurepip' 2>/dev/null \
  || { echo "Fürs Mithören fehlt Python mit venv – einmal: apt-get install -y python3-venv (dann erneut kompass-update)." >&2; exit 1; }

new=.whisper.new
rm -rf "$new"; mkdir -p "$new/model"
trap 'rm -rf "$new"' EXIT
get() { curl -fsSL --retry 2 --connect-timeout 20 -m 1800 -o "$2" "$1"; }
sha_ok() { [ "$(sha256sum "$1" | cut -d' ' -f1)" = "$2" ]; }

echo "Sprachmodell laden (etwa 480 MB) …"
for entry in "${MODEL_FILES[@]}"; do
  read -r file sum <<< "$entry"
  # schon vorhandenes Modell weiterverwenden, wenn der Prüfwert stimmt (spart den großen Download)
  if [ -f ".whisper/model/$file" ] && sha_ok ".whisper/model/$file" "$sum"; then cp ".whisper/model/$file" "$new/model/$file"; continue; fi
  get "$MODEL_URL/$file" "$new/model/$file"
  sha_ok "$new/model/$file" "$sum" || { echo "Sprachmodell: Prüfwert von $file stimmt nicht – nicht übernommen." >&2; exit 1; }
done

echo "faster-whisper einrichten …"
# Nur fertige Pakete (keine Installationsskripte, läuft als root), jedes mit festem Prüfwert
python3 -m venv "$new/venv"
"$new/venv/bin/python" -m pip install -q --no-cache-dir --disable-pip-version-check --require-hashes --only-binary=:all: \
  -r scripts/whisper-requirements.txt || { echo "Mithören: Pakete ließen sich nicht einrichten – nicht übernommen." >&2; exit 1; }

[ "$(id -u)" = 0 ] && chown -R root:root "$new"
chmod -R u+rwX,go+rX,go-w "$new" # der Dienst läuft als eigener Nutzer und muss lesen und starten dürfen

echo "Probe …"
# Als root: Probe mit den Rechten des Dienstnutzers (WHISPER_AS, von update.sh) – lädt das Modell und erkennt eine Sekunde Stille
as=()
[ "$(id -u)" = 0 ] && [ -n "${WHISPER_AS:-}" ] && [ "$WHISPER_AS" != root ] && as=(runuser -u "$WHISPER_AS" --)
PYTHONDONTWRITEBYTECODE=1 "${as[@]}" "$new/venv/bin/python" -c '
import sys, numpy as np
from faster_whisper import WhisperModel
m = WhisperModel(sys.argv[1], device="cpu", compute_type="int8", cpu_threads=2)
list(m.transcribe(np.zeros(16000, dtype=np.float32), language="de", beam_size=1)[0])
' "$new/model" || { echo "Mithören: Probe fehlgeschlagen – nicht übernommen." >&2; exit 1; }
echo "$WANT" > "$new/stand"

rm -rf .whisper.old
[ -d .whisper ] && mv .whisper .whisper.old
mv "$new" .whisper
rm -rf .whisper.old
echo "Mithören eingerichtet."
