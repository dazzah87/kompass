// Musik abspielen: der Kompass-Rechner reicht die Datei vom Plex-Server durch (mit „Range“, damit Safari spulen und
// AirPlay puffern kann). Schlüssel und Dateipfad bleiben auf dem Server; Abbruch des Geräts bricht auch den Abruf bei Plex ab.
import type { PlexLink } from '../../../schema.ts';
import { plexFetch } from './client.ts';
import { partOf } from './library.ts';

const CONNECT_MS = 10_000;
/** Kommt so lange nichts mehr von Plex, wird abgebrochen (sonst hielte ein hängender Abruf die Verbindung offen) */
const IDLE_MS = 30_000;
const AUDIO = /^audio\/[\w.+-]+$/;
/** Endung ⇒ Art, falls Plex keine passende Angabe schickt */
const BY_EXT: Record<string, string> = {
  mp3: 'audio/mpeg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  alac: 'audio/mp4',
  wav: 'audio/wav',
  aif: 'audio/aiff',
  aiff: 'audio/aiff',
};

/** Körper weiterreichen, aber abbrechen, wenn Plex zu lange nichts schickt */
export function withIdleTimeout(body: ReadableStream<Uint8Array>, ms = IDLE_MS): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new ReadableStream<Uint8Array>({
    async pull(c) {
      let stalled = false;
      timer = setTimeout(() => {
        stalled = true;
        void reader.cancel(new Error('Plex schickt nichts mehr'));
      }, ms);
      try {
        const { done, value } = await reader.read();
        // abgebrochen ⇒ als Fehler weitergeben (sonst sähe das Gerät einen sauber beendeten, aber abgeschnittenen Titel)
        if (stalled) c.error(new Error('Plex schickt nichts mehr'));
        else if (done) c.close();
        else c.enqueue(value);
      } catch (e) {
        c.error(e);
      } finally {
        clearTimeout(timer);
      }
    },
    cancel(reason) {
      clearTimeout(timer);
      return reader.cancel(reason);
    },
  });
}

/** null ⇒ Titel unbekannt oder Format nicht abspielbar */
export async function streamTrack(link: PlexLink, id: string, range: string | undefined, signal: AbortSignal): Promise<Response | null> {
  const part = await partOf(link, id);
  if (!part) return null;
  const connect = new AbortController();
  const timer = setTimeout(() => connect.abort(), CONNECT_MS);
  let res: Response;
  try {
    res = await plexFetch(link, part, {
      accept: 'audio/*',
      range: range && /^bytes=\d*-\d*$/.test(range) ? range : undefined,
      signal: AbortSignal.any([signal, connect.signal]),
      timeout: false,
    });
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 416) {
    void res.body?.cancel();
    return new Response(null, { status: 416, headers: { 'Content-Range': res.headers.get('content-range') ?? 'bytes */*' } });
  }
  const ext = part.split('.').pop()!.toLowerCase();
  const upstream = (res.headers.get('content-type') ?? '').split(';')[0]!.trim();
  const headers = new Headers({
    'Content-Type': AUDIO.test(upstream) ? upstream : (BY_EXT[ext] ?? 'application/octet-stream'),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  });
  for (const h of ['content-length', 'content-range']) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(res.body ? withIdleTimeout(res.body) : null, { status: res.status === 206 ? 206 : 200, headers });
}
