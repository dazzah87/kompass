# Mithören für „Kurz gemeldet“ (server/addons/news/listen.ts startet das hier, solange jemand Inforadio mit der Karte hört):
# liest den Radiostream, schneidet ihn in Stücke von CHUNK Sekunden und schreibt je Stück den erkannten Text als eine
# JSON-Zeile auf stdout: {"at": "<ISO-Zeit>", "text": "…"}. Spracherkennung mit faster-whisper auf diesem Rechner
# (Modell „small“ von scripts/whisper.sh in .whisper/model) – kein Ton und kein Text verlässt den Rechner.
# Kommt die Erkennung nicht hinterher, fallen alte Stücke weg (immer das Neueste zählt). Fehler ⇒ Meldung auf stderr,
# Ende mit Code 1; der Server startet dann später neu.
import json
import os
import queue
import sys
import threading
import zlib
from datetime import datetime, timezone

import av
import numpy as np
from faster_whisper import WhisperModel

RATE = 16000
CHUNK = 10  # Sekunden je Stück: kurz für „was gerade läuft“; der Server nimmt die letzten ~20 s zusammen (ganze Sätze)
THREADS = 4  # Seedbox hat 8 Kerne; mit os.nice(10) gehen andere Dienste vor


def read(url: str, out: "queue.Queue[tuple[str, np.ndarray] | None]") -> None:
    try:
        # nur Netz-Adressen (kein file:, concat:, … – auch nicht nach einer Weiterleitung des Senders)
        opts = {"reconnect": "1", "reconnect_streamed": "1", "protocol_whitelist": "https,http,tls,tcp"}
        # Format fest: sonst errät FFmpeg es am Inhalt, auch seltene Formate, die weitere Adressen nachladen können
        with av.open(url, format="mp3", timeout=(15, 30), options=opts) as box:
            stream = box.streams.audio[0]
            resample = av.AudioResampler(format="flt", layout="mono", rate=RATE)
            parts: list[np.ndarray] = []
            size = 0
            for frame in box.decode(stream):
                for f in resample.resample(frame):
                    a = f.to_ndarray().reshape(-1)
                    parts.append(a)
                    size += a.size
                if size >= CHUNK * RATE:
                    at = datetime.now(timezone.utc).isoformat()
                    try:
                        out.get_nowait()  # Erkennung zu langsam: altes Stück weg
                    except queue.Empty:
                        pass
                    out.put((at, np.concatenate(parts).astype(np.float32)))
                    parts, size = [], 0
    except Exception as e:  # Stream weg, Netz, kaputte Daten
        print(f"Stream: {e}", file=sys.stderr, flush=True)
    out.put(None)


def last_in_line() -> None:
    """Hinter allem anderen anstellen: wenig Rechenzeit, und wird der Speicher knapp, beendet Linux zuerst dieses Programm
    (nicht den Kompass-Server). Der Server startet es später neu."""
    os.nice(10)
    try:
        with open("/proc/self/oom_score_adj", "w") as f:
            f.write("800")
    except OSError:  # nicht Linux
        pass


HINT = {"text": ""}


def hints() -> None:
    """Spickzettel vom Server: je Zeile Namen und Begriffe aus den aktuellen Schlagzeilen (die Erkennung bevorzugt sie)."""
    # als Bytes lesen: kaputte Zeichen werden ersetzt, statt den Leser zu beenden (sonst liefe die Leitung voll)
    for raw in sys.stdin.buffer:
        try:
            HINT["text"] = raw.decode("utf-8", "replace").strip()[:600]
        except Exception as e:  # nur melden, die nächste Zeile kommt trotzdem an
            print(f"Spickzettel: {e}", file=sys.stderr, flush=True)


LOOP = 2.4  # ab diesem Wert wiederholt sich der Text nur noch („Kodem, Kodem, …“; Grenze wie in faster-whisper)


def speech(segments) -> str:
    """Text ohne die Abschnitte, die sich nur wiederholen. s.compression_ratio gilt für das ganze Stück (alle Abschnitte
    haben denselben Wert), darum zählt der eigene Text: sonst fiele ein echter Satz vor einer Wiederholung mit weg."""
    kept: list[str] = []
    for s in segments:
        text = s.text.strip()
        raw = text.encode()
        if len(raw) / len(zlib.compress(raw)) > LOOP:
            continue
        if s.compression_ratio > LOOP and text in kept:  # Wiederholung, auf viele kurze Abschnitte verteilt
            continue
        kept.append(text)
    return " ".join(kept).strip()


def recognize(model, audio, hint: str) -> str:
    """Ein Stück erkennen. Unklare Stellen (Lärm, zwei Stimmen) versucht faster-whisper sonst bis zu sechsmal: auf der
    Seedbox bis zu 38 s je Stück, dann fallen die nächsten weg. Darum nur ein zweiter Versuch und eine Höchstlänge
    (nach einem abgeschnittenen Text setzt faster-whisper für den Rest noch einmal an)."""
    segments, _ = model.transcribe(
        audio,
        language="de",
        beam_size=1,
        temperature=[0.0, 0.2],
        best_of=2,
        max_new_tokens=128,  # 10 s schnelles Sprechen sind höchstens etwa 100 Wortteile
        vad_filter=True,
        condition_on_previous_text=False,
        hotwords=hint or None,
    )
    return speech(segments)


def main() -> int:
    if len(sys.argv) != 3:
        print("Aufruf: listen.py <Modell-Ordner> <Stream-Adresse>", file=sys.stderr)
        return 2
    last_in_line()
    model = WhisperModel(sys.argv[1], device="cpu", compute_type="int8", cpu_threads=THREADS)
    chunks: "queue.Queue[tuple[str, np.ndarray] | None]" = queue.Queue(maxsize=1)
    threading.Thread(target=read, args=(sys.argv[2], chunks), daemon=True).start()
    threading.Thread(target=hints, daemon=True).start()
    while (item := chunks.get()) is not None:
        at, audio = item
        text = recognize(model, audio, HINT["text"])
        print(json.dumps({"at": at, "text": text[:2000]}, ensure_ascii=False), flush=True)
    return 1


if __name__ == "__main__":
    sys.exit(main())
