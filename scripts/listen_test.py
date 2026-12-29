# Test fürs Mithören (scripts/listen.py) mit den echten Paketen aus scripts/whisper-requirements.txt, ohne Sprachmodell:
# ein nachgemachter Radiosender auf diesem Rechner liefert MP3. Läuft in GitHub (.github/workflows/python.yml).
# Von Hand: .whisper/venv/bin/python scripts/listen_test.py
import http.server
import io
import queue
import threading
import unittest

import av
import numpy as np
from faster_whisper.audio import decode_audio

import listen

SECONDS = 25
PLAYLIST = b"#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\n/geheim.ts\n#EXT-X-ENDLIST\n"


def tone() -> bytes:
    """Ein Ton als MP3"""
    out = io.BytesIO()
    t = np.arange(44100 * SECONDS) / 44100
    pcm = (np.sin(t * 2 * np.pi * 440) * 9000).astype(np.int16)
    with av.open(out, "w", format="mp3") as box:
        stream = box.add_stream("libmp3lame", rate=44100)
        for i in range(0, len(pcm) - 1152, 1152):
            frame = av.AudioFrame.from_ndarray(pcm[None, i : i + 1152], format="s16", layout="mono")
            frame.sample_rate = 44100
            box.mux(stream.encode(frame))
        box.mux(stream.encode(None))
    return out.getvalue()


MP3 = tone()


class Radio(http.server.BaseHTTPRequestHandler):
    seen: list[str] = []

    def do_GET(self) -> None:
        Radio.seen.append(self.path)
        if self.path == "/umleitung":
            self.send_response(302)
            self.send_header("Location", "/sender")
            self.end_headers()
            return
        self.send_response(200)
        if self.path == "/sender":
            self.send_header("Content-Type", "audio/mpeg")
            body = MP3[700:]  # mitten im Ton einsteigen, wie bei einem echten Sender
        else:
            self.send_header("Content-Type", "application/vnd.apple.mpegurl")
            self.send_header("Content-Length", str(len(PLAYLIST)))
            body = PLAYLIST
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_: object) -> None:
        pass


class ListenTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Radio)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.server.shutdown()
        cls.server.server_close()

    def pieces(self, path: str) -> list[np.ndarray]:
        """Alles, was `read` bis zum Ende des Streams liefert"""
        Radio.seen.clear()
        out: "queue.Queue" = queue.Queue(maxsize=0)  # nichts verwerfen
        out.get_nowait = lambda: None  # sonst nähme `read` das vorige Stück wieder weg
        thread = threading.Thread(target=listen.read, args=(f"http://127.0.0.1:{self.server.server_port}{path}", out), daemon=True)
        thread.start()
        got = []
        while (item := queue.Queue.get(out, timeout=30)) is not None:
            got.append(item[1])
        return got

    def test_stream_in_pieces(self) -> None:
        got = self.pieces("/umleitung")
        self.assertEqual(len(got), 2)  # 25 Sekunden: zwei volle Stücke zu 10 Sekunden
        for piece in got:
            self.assertEqual(piece.dtype, np.float32)
            self.assertGreaterEqual(piece.size, listen.CHUNK * listen.RATE)
            self.assertGreater(float(np.abs(piece).max()), 0.1)  # wirklich Ton, keine Stille

    def test_playlist_loads_nothing_else(self) -> None:
        """Antwortet der „Sender“ mit einer Liste weiterer Adressen, wird keine davon abgerufen"""
        self.assertEqual(self.pieces("/liste"), [])
        self.assertNotIn("/geheim.ts", Radio.seen)

    def test_faster_whisper_reads_audio(self) -> None:
        """Mit av 19 brach faster-whisper genau hier ab"""
        audio = decode_audio(io.BytesIO(MP3), sampling_rate=listen.RATE)
        self.assertAlmostEqual(audio.size / listen.RATE, SECONDS, delta=1)


if __name__ == "__main__":
    unittest.main()
