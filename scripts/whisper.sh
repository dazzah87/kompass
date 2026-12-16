#!/usr/bin/env bash
# Mithören für „Kurz gemeldet“ einrichten: Spracherkennung faster-whisper (SYSTRAN, MIT) + das genaueste Sprachmodell, das
# dieser Rechner in Echtzeit schafft: „large-v3“ (Systran/faster-whisper-large-v3, MIT), sonst „large-v3-turbo“ (dropbox-dash/faster-whisper-large-v3-turbo, MIT), sonst „medium“,
# sonst „small“ (Systran/faster-whisper-*, MIT), alle von Hugging Face. Läuft nur auf diesem Rechner, kein Ton verlässt ihn.
# Läuft am Ende von npm run update (kompass-update); einzeln: bash scripts/whisper.sh. Festes Modell: WHISPER_MODEL=small|medium|turbo|large
# Lädt nach .whisper/ (nicht in Git; Python-Umgebung .whisper/venv, Modell .whisper/model, 0,5–3 GB) – nur mit festem
# Prüfwert (SHA-256), sonst wird nichts übernommen. Schon eingerichtet ⇒ nichts zu tun (gemessen wird nur beim Einrichten).
# Nur Linux (x86_64/aarch64); anderswo und bei jedem Fehler hört Kompass nicht mit (server/home/listen.ts).
set -euo pipefail
cd "$(dirname "$0")/.."

# Je Modell: Name, Hugging-Face-Adresse mit fester Version, Dateien mit Prüfwert. Genauestes zuerst.
MODELS=(large turbo medium small)
declare -A URL FILES
URL[large]=https://huggingface.co/Systran/faster-whisper-large-v3/resolve/edaa852ec7e145841d8ffdb056a99866b5f0a478
FILES[large]="config.json:a9306624f5ec14270a014b647e5c316b6e03a662c369758d1b90697a7b0655b9
model.bin:69f74147e3334731bc3a76048724833325d2ec74642fb52620eda87352e3d4f1
preprocessor_config.json:7ccc62c6f2765af1f3b46c00c9b5894426835a05021c8b9c01eecb6dfb542711
tokenizer.json:6d8cbd7cd0d8d5815e478dac67b85a26bbe77c1f5e0c6d76d1ce2abc0e5f21ca
vocabulary.json:c69260f2ab26d659b7c398f9a2b2b48ed0df16c3b47d7326782fd9cba71690c1"
URL[turbo]=https://huggingface.co/dropbox-dash/faster-whisper-large-v3-turbo/resolve/0a363e9161cbc7ed1431c9597a8ceaf0c4f78fcf
FILES[turbo]="config.json:b0253ea6c0d3bea6b1e19e91a02acfd3b53f4467362efcb5a3e6b16c9b3a9b7e
model.bin:e76620f83d5f5b69efd3d87e3dc180c1bd21df9fbebacfd4335e5e1efcc018da
preprocessor_config.json:7ccc62c6f2765af1f3b46c00c9b5894426835a05021c8b9c01eecb6dfb542711
tokenizer.json:297b13372ac43916285644fb9687add3cc62ee2a1adb60da3dc25cc94c1871fd
vocabulary.json:c69260f2ab26d659b7c398f9a2b2b48ed0df16c3b47d7326782fd9cba71690c1"
URL[medium]=https://huggingface.co/Systran/faster-whisper-medium/resolve/08e178d48790749d25932bbc082711ddcfdfbc4f
FILES[medium]="config.json:3622a2ddc41ec0e0fd4e68c13c6830f03b90c38d89aaad184de02c8c642cf807
model.bin:9b45e1009dcc4ab601eff815b61d80e60ce3fd8c74c1a14f4a282258286b51ae
tokenizer.json:fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab
vocabulary.txt:34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913"
URL[small]=https://huggingface.co/Systran/faster-whisper-small/resolve/536b0662742c02347bc0e980a01041f333bce120
FILES[small]="config.json:b55496ac7940a7ae47d2c01eab40edfd8701feec1229d9cce3b40014383fb828
model.bin:3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671
tokenizer.json:fb7b63191e9bb045082c79fd742a3106a12c99513ab30df4a0d47fa6cb6fd0ab
vocabulary.txt:34ce3fe1c5041027b3f8d42912270993f986dbc4bb34cf27f951e34a1e453913"
case "${WHISPER_MODEL:-}" in
  '') ;;
  large | turbo | medium | small) MODELS=("$WHISPER_MODEL") ;;
  *) echo "WHISPER_MODEL: nur small, medium, turbo oder large." >&2; exit 1 ;;
esac
# Mit Python-Version, Paketliste und Modellauswahl: nach einem Debian-Update oder neuen Paketen ⇒ neu einrichten
WANT="faster-whisper v2 ${MODELS[*]} $(sha256sum scripts/whisper-requirements.txt | cut -c1-12) py$(python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])' 2>/dev/null || true)"
PY=.whisper/venv/bin/python

case "${KOMPASS_TEST_ARCH:-$(uname -s)-$(uname -m)}" in
  Linux-x86_64 | Linux-aarch64 | Linux-arm64) ;;
  *) echo "Mithören gibt es nur auf dem Linux-Server."; exit 0 ;;
esac

if [ "$(head -1 .whisper/stand 2>/dev/null || true)" = "$WANT" ] && [ -x "$PY" ] && [ -f .whisper/model/model.bin ]; then
  echo "Mithören ist eingerichtet (Modell $(sed -n 2p .whisper/stand))."; exit 0
fi

python3 -c 'import venv, ensurepip' 2>/dev/null \
  || { echo "Fürs Mithören fehlt Python mit venv – einmal: apt-get install -y python3-venv (dann erneut kompass-update)." >&2; exit 1; }

new=.whisper.new
rm -rf "$new"; mkdir -p "$new/model"
trap 'rm -rf "$new"' EXIT
get() { curl -fsSL --retry 2 --connect-timeout 20 -m 1800 -o "$2" "$1"; }
sha_ok() { [ "$(sha256sum "$1" | cut -d' ' -f1)" = "$2" ]; }

echo "faster-whisper einrichten …"
# Nur fertige Pakete (keine Installationsskripte, läuft als root), jedes mit festem Prüfwert
python3 -m venv "$new/venv"
"$new/venv/bin/python" -m pip install -q --no-cache-dir --disable-pip-version-check --require-hashes --only-binary=:all: \
  -r scripts/whisper-requirements.txt || { echo "Mithören: Pakete ließen sich nicht einrichten – nicht übernommen." >&2; exit 1; }

# Als root: Proben mit den Rechten des Dienstnutzers (WHISPER_AS, von update.sh)
as=()
[ "$(id -u)" = 0 ] && [ -n "${WHISPER_AS:-}" ] && [ "$WHISPER_AS" != root ] && as=(runuser -u "$WHISPER_AS" --)
own() {
  [ "$(id -u)" = 0 ] && chown -R root:root "$new"
  chmod -R u+rwX,go+rX,go-w "$new" # der Dienst läuft als eigener Nutzer und muss lesen und starten dürfen
}

# Probe: Modell laden und 10 s Rauschen erkennen (zweimal, gezählt wird das zweite). Schafft der Rechner das in höchstens
# 6 s, bleibt genug Luft für echte Sprache und alles andere auf der Seedbox (es kommt alle 10 s ein neues Stück).
probe() {
  PYTHONDONTWRITEBYTECODE=1 "${as[@]}" "$new/venv/bin/python" -c '
import sys, time, numpy as np
from faster_whisper import WhisperModel
m = WhisperModel(sys.argv[1], device="cpu", compute_type="int8", cpu_threads=2)
audio = np.random.default_rng(0).normal(0, 0.02, 160000).astype(np.float32)
for _ in range(2):
    t = time.monotonic()
    list(m.transcribe(audio, language="de", beam_size=1, vad_filter=False, condition_on_previous_text=False)[0])
    took = time.monotonic() - t
print(f"{took:.1f}")
sys.exit(0 if took <= float(sys.argv[2]) or sys.argv[2] == "0" else 3)
' "$new/model" "$1"
}

chosen=
for name in "${MODELS[@]}"; do
  rm -rf "$new/model"; mkdir -p "$new/model"
  echo "Sprachmodell $name laden …"
  ok=1
  while IFS=: read -r file sum; do
    # schon vorhandenes Modell weiterverwenden, wenn der Prüfwert stimmt (spart den großen Download)
    if [ -f ".whisper/model/$file" ] && sha_ok ".whisper/model/$file" "$sum"; then cp ".whisper/model/$file" "$new/model/$file"; continue; fi
    get "${URL[$name]}/$file" "$new/model/$file" && sha_ok "$new/model/$file" "$sum" \
      || { echo "Sprachmodell $name: $file nicht geladen oder Prüfwert falsch – nicht übernommen." >&2; ok=0; break; }
  done <<< "${FILES[$name]}"
  [ "$ok" = 1 ] || continue
  own
  # das letzte Modell (bzw. ein fest gewähltes) muss nur laufen, nicht schnell sein
  limit=6; [ "$name" = "${MODELS[-1]}" ] && limit=0
  if took=$(probe "$limit"); then echo "Probe $name: ${took} s je 10-s-Stück – passt."; chosen=$name; break; fi
  echo "Probe $name: ${took:+$took s je 10-s-Stück}${took:-Fehler} – zu langsam für Echtzeit, nächstes Modell."
done
[ -n "$chosen" ] || { echo "Mithören: kein Modell lief – nicht übernommen." >&2; exit 1; }
printf '%s\n%s\n' "$WANT" "$chosen" > "$new/stand"

rm -rf .whisper.old
[ -d .whisper ] && mv .whisper .whisper.old
mv "$new" .whisper
rm -rf .whisper.old
echo "Mithören eingerichtet (Modell $chosen)."
