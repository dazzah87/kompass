#!/usr/bin/env bash
# Einmaliger Hörtest (gehört nicht zu Kompass): Whisper „small“ und Parakeet v3 hören dieselben 30 Minuten Inforadio.
#   bash hoertest.sh          einrichten und im Hintergrund starten
#   bash hoertest.sh status   Stand ansehen
#   bash hoertest.sh weg      alles wieder löschen (nur ~/kompass-hoertest)
# Läuft als normaler Nutzer, schreibt nur nach ~/kompass-hoertest und ändert nichts an Kompass (liest dort nur das
# Whisper-Modell und die Paketliste). Der Ton bleibt im Arbeitsspeicher, gespeichert werden nur Text und Schlagzeilen.
set -euo pipefail
umask 077
KOMPASS=${KOMPASS:-/opt/kompass}
STREAM=${STREAM:-https://dispatcher.rndfnk.com/rbb/inforadio/live/mp3/mid}
MINUTES=${MINUTES:-30}
DIR=$HOME/kompass-hoertest
OUT=$DIR/ergebnis.jsonl
LOG=$DIR/protokoll.txt

running() { [ -f "$DIR/pid" ] && ps -p "$(cat "$DIR/pid")" -o args= 2>/dev/null | grep -q "$DIR/hoeren.py"; }

case "${1:-start}" in
  status)
    [ -d "$DIR" ] || { echo "Es gibt keinen Hörtest."; exit 0; }
    if running; then echo "Läuft noch."; else echo "Läuft nicht (mehr)."; fi
    tail -n 6 "$LOG" 2>/dev/null || true
    exit 0 ;;
  weg)
    if running; then kill "$(cat "$DIR/pid")"; sleep 1; fi
    rm -rf "$DIR"; echo "Gelöscht: $DIR"; exit 0 ;;
  start) ;;
  *) echo "Aufruf: bash hoertest.sh [status|weg]" >&2; exit 2 ;;
esac

[ "$(id -u)" != 0 ] || { echo "Bitte als normaler Nutzer starten, nicht als root." >&2; exit 1; }
if running; then echo "Der Hörtest läuft schon – Stand: bash hoertest.sh status"; exit 0; fi
for f in .whisper/model/model.bin scripts/whisper-requirements.txt; do
  [ -r "$KOMPASS/$f" ] || { echo "$KOMPASS/$f ist nicht da oder nicht lesbar – bitte diese Zeile an Claude schicken." >&2; exit 1; }
done
mkdir -p "$DIR/parakeet"
[ "$(df -Pm "$DIR" | awk 'NR==2 {print $4}')" -gt 2500 ] || { echo "Zu wenig Platz: gebraucht werden etwa 2,5 GB in $HOME." >&2; exit 1; }
[ "$(awk '/MemAvailable/ {print int($2/1024)}' /proc/meminfo)" -gt 3500 ] || { echo "Zu wenig freier Arbeitsspeicher: gebraucht werden etwa 3,5 GB." >&2; exit 1; }

URL=https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx/resolve/14bad591109f9512ad41f964d38c55b3c5d4a67e
echo "Parakeet laden (etwa 660 MB) …"
while read -r file sum; do
  ok() { [ -f "$DIR/parakeet/$file" ] && [ "$(sha256sum "$DIR/parakeet/$file" | cut -d' ' -f1)" = "$sum" ]; }
  ok || curl -fsSL --retry 5 --retry-delay 5 --connect-timeout 20 -m 1800 -o "$DIR/parakeet/$file" "$URL/$file" </dev/null
  ok || { echo "Prüfwert von $file stimmt nicht – abgebrochen." >&2; exit 1; }
done <<'E'
config.json eaab520009b972fb278a2ecdadb80661031aac7d14cda8b23b6a89eefe1ddd1c
decoder_joint-model.int8.onnx 4a4a463225c6fb65618ce2d26b4a38e825a372a170b7dcbc1cd23a3e6d6dc5b0
encoder-model.int8.onnx 9aae7296cc0207f48dab8f983a8a359ec21cf7bdc224d0e70af1a817681cc441
nemo128.onnx 52a876971ab68a567d3654ae5790234601146ca2808381204e00fdc5b99a3c07
vocab.txt d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d
E

PY=$DIR/venv/bin/python
if [ ! -f "$DIR/venv/fertig" ]; then
  echo "Pakete einrichten …"
  python3 -m venv --clear "$DIR/venv"
  echo 'onnx-asr==0.13.0 --hash=sha256:086b6b8caf6986e23d80a992dec4066e4427df315345a0bb0f342002861141cd' > "$DIR/onnx-asr.txt"
  pip() { "$PY" -m pip install -q --no-cache-dir --disable-pip-version-check --require-hashes --only-binary=:all: "$@"; }
  pip -r "$KOMPASS/scripts/whisper-requirements.txt"
  pip --no-deps -r "$DIR/onnx-asr.txt"
  touch "$DIR/venv/fertig"
fi

# Schlagzeilen und Spickzettel wie in Kompass (nur lesen)
cat > "$DIR/schlagzeilen.mjs" <<'E'
const k = process.argv[2];
const { SOURCES, load, fetchText } = await import(`${k}/server/addons/news/newsSources.ts`);
const { keywords } = await import(`${k}/shared/addons/news/heard.ts`);
const lists = await Promise.all(SOURCES.map((s) => load(s, fetchText, Date.now())));
const items = lists.flatMap((l) => l.items);
const hint = keywords(items.map((e) => e.title).join('. '), 40).join(', ').slice(0, 600);
await new Promise((r) => process.stdout.write(JSON.stringify({ hint, items }), r));
process.exit(0);
E

cat > "$DIR/hoeren.py" <<'E'
import json, os, queue, subprocess, sys, threading, time
from datetime import datetime, timezone
import av
import numpy as np
import onnx_asr
import onnxruntime as ort
from faster_whisper import WhisperModel

kompass, here, url, minutes = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
RATE, CHUNK, THREADS = 16000, 10, 4  # wie scripts/listen.py
os.nice(10)
say = lambda t: print(datetime.now().strftime("%H:%M:%S"), t, flush=True)
now = lambda: datetime.now(timezone.utc).isoformat()
out = open(os.path.join(here, "ergebnis.jsonl"), "w", encoding="utf-8")
lock = threading.Lock()


def write(**row):
    with lock:
        out.write(json.dumps(row, ensure_ascii=False) + "\n")
        out.flush()


hint = {"text": ""}
stop = threading.Event()


def news():
    while True:
        try:
            r = subprocess.run(["node", "--experimental-strip-types", "--no-warnings", f"{here}/schlagzeilen.mjs", kompass], capture_output=True, text=True, timeout=60)
            if r.returncode:
                raise RuntimeError(r.stderr.strip()[-300:])
            d = json.loads(r.stdout)
            hint["text"] = d["hint"]
            write(art="schlagzeilen", at=now(), **d)
            say(f"{len(d['items'])} Meldungen geholt" if d["items"] else "Keine Meldungen bekommen")
        except Exception as e:
            say(f"Schlagzeilen gehen nicht (Test läuft ohne Spickzettel weiter): {e}")
        if stop.wait(300):
            return


chunks = queue.Queue()  # unbegrenzt: hier fällt nichts weg, damit beide Modelle genau dasselbe hören


def listen():
    end, fails = time.time() + minutes * 60, 0
    while time.time() < end and fails < 5:
        try:
            opts = {"reconnect": "1", "reconnect_streamed": "1", "protocol_whitelist": "https,http,tls,tcp"}
            with av.open(url, timeout=(15, 30), options=opts) as box:
                res, parts, size = av.AudioResampler(format="flt", layout="mono", rate=RATE), [], 0
                for frame in box.decode(box.streams.audio[0]):
                    for f in res.resample(frame):
                        a = f.to_ndarray().reshape(-1)
                        parts.append(a)
                        size += a.size
                    if size >= CHUNK * RATE:
                        chunks.put((now(), np.concatenate(parts).astype(np.float32)))
                        parts, size, fails = [], 0, 0
                        if time.time() >= end:
                            break
                else:
                    raise RuntimeError("Stream zu Ende")
        except Exception as e:
            fails += 1
            say(f"Stream: {e} – neuer Versuch")
            time.sleep(5)
    chunks.put(None)


say("Modelle laden …")
whisper = WhisperModel(f"{kompass}/.whisper/model", device="cpu", compute_type="int8", cpu_threads=THREADS)
o = ort.SessionOptions()
o.intra_op_num_threads, o.inter_op_num_threads = THREADS, 1
parakeet = onnx_asr.load_model("nemo-parakeet-tdt-0.6b-v3", f"{here}/parakeet", quantization="int8", sess_options=o, providers=["CPUExecutionProvider"])
write(art="start", at=now(), minuten=minutes, kerne=os.cpu_count())
threading.Thread(target=news, daemon=True).start()
time.sleep(min(20, minutes * 20))  # erste Schlagzeilen abwarten
threading.Thread(target=listen, daemon=True).start()
say(f"Höre {minutes:g} Minuten zu …")

tw, tp = [], []
while (item := chunks.get()) is not None:
    at, audio = item
    h = hint["text"]
    t0 = time.time()
    seg, _ = whisper.transcribe(audio, language="de", beam_size=1, vad_filter=True, condition_on_previous_text=False, hotwords=h or None)
    w = " ".join(s.text.strip() for s in seg).strip()
    t1 = time.time()
    p = parakeet.recognize(audio, sample_rate=RATE).strip()
    t2 = time.time()
    tw.append(t1 - t0)
    tp.append(t2 - t1)
    write(art="stueck", at=at, whisper=w, parakeet=p, whisper_s=round(t1 - t0, 2), parakeet_s=round(t2 - t1, 2), spickzettel=bool(h))
    if len(tw) % 12 == 0:
        say(f"{len(tw)} Stücke fertig, {chunks.qsize()} warten")
stop.set()
if not tw:
    say("FEHLER: nichts gehört")
    sys.exit(1)
write(art="ende", at=now(), stuecke=len(tw))
say(f"FERTIG: {len(tw)} Stücke. Je 10 s Radio: Whisper {np.median(tw):.1f} s, Parakeet {np.median(tp):.1f} s (typischer Wert)")
E

nohup setsid "$PY" "$DIR/hoeren.py" "$KOMPASS" "$DIR" "$STREAM" "$MINUTES" > "$LOG" 2>&1 < /dev/null &
echo $! > "$DIR/pid"
sleep 45
if ! running && ! grep -q FERTIG "$LOG"; then echo "Der Test ist abgebrochen:" >&2; tail -n 15 "$LOG" >&2; exit 1; fi
cat "$LOG"
echo
echo "Der Hörtest läuft im Hintergrund, etwa $MINUTES Minuten. Du kannst das Fenster schließen."
echo "Stand:    bash hoertest.sh status"
echo "Ergebnis: $OUT"
