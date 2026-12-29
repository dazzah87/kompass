# Sinn-Vergleich für „Kurz gemeldet“ (server/addons/news/sense.ts startet das hier, solange jemand Inforadio mit der Karte hört):
# macht aus Texten „Sinn-Fingerabdrücke“ (Vektoren) mit dem kleinen Sprachmodell multilingual-e5-small (MIT, eingerichtet
# von scripts/whisper.sh in .whisper/sense). Der Server vergleicht damit das Gehörte mit den Meldungen – ähnlicher Sinn,
# auch wenn kaum ein Wort gleich ist. Je Zeile auf stdin {"id": 1, "texts": ["query: …", "passage: …"]}, je Zeile auf
# stdout {"id": 1, "vecs": [[…], …]} (Länge 1) oder {"id": 1, "error": "…"}. Läuft nur auf diesem Rechner.
import json
import os
import sys

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

THREADS = 2  # die Spracherkennung braucht die meiste Rechenzeit; mit os.nice(10) gehen andere Dienste vor
MAX_TOKENS = 256  # längere Texte werden abgeschnitten (eine Meldung mit Kurztext passt meist ganz)
MAX_TEXTS = 64


def last_in_line() -> None:
    """Hinter allem anderen anstellen: wenig Rechenzeit, und wird der Speicher knapp, beendet Linux zuerst dieses Programm
    (nicht den Kompass-Server). Der Server startet es später neu."""
    os.nice(10)
    try:
        with open("/proc/self/oom_score_adj", "w") as f:
            f.write("800")
    except OSError:  # nicht Linux
        pass


def load(folder: str):
    tok = Tokenizer.from_file(os.path.join(folder, "tokenizer.json"))
    tok.enable_truncation(MAX_TOKENS)
    tok.enable_padding()
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = THREADS
    opts.inter_op_num_threads = 1
    sess = ort.InferenceSession(os.path.join(folder, "model.onnx"), opts, providers=["CPUExecutionProvider"])
    names = {i.name for i in sess.get_inputs()}

    def embed(texts: list[str]) -> np.ndarray:
        enc = tok.encode_batch(texts)
        ids = np.array([e.ids for e in enc], dtype=np.int64)
        mask = np.array([e.attention_mask for e in enc], dtype=np.int64)
        feed = {"input_ids": ids, "attention_mask": mask}
        if "token_type_ids" in names:
            feed["token_type_ids"] = np.zeros_like(ids)
        hidden = sess.run(None, feed)[0]
        # Mittelwert über die echten Wortteile, dann auf Länge 1 (Vergleich per Skalarprodukt)
        vec = (hidden * mask[..., None]).sum(1) / np.maximum(mask.sum(1, keepdims=True), 1)
        return vec / np.maximum(np.linalg.norm(vec, axis=1, keepdims=True), 1e-9)

    return embed


def main() -> int:
    if len(sys.argv) != 2:
        print("Aufruf: sense.py <Modell-Ordner>", file=sys.stderr)
        return 2
    last_in_line()
    embed = load(sys.argv[1])
    for raw in sys.stdin.buffer:
        ask = None
        try:
            req = json.loads(raw.decode("utf-8", "replace"))
            ask = req.get("id")
            texts = [str(t)[:4000] for t in req["texts"]][:MAX_TEXTS]
            vecs = embed(texts) if texts else np.zeros((0, 0))
            out = {"id": ask, "vecs": [[round(float(x), 5) for x in v] for v in vecs]}
        except Exception as e:  # kaputte Zeile: Antwort mit Fehler, der nächste Auftrag kommt trotzdem dran
            out = {"id": ask, "error": str(e)[:200]}
        print(json.dumps(out), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
