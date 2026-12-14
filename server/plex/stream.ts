// Musik abspielen: der Kompass-Rechner reicht die Datei vom Plex-Server durch (mit „Range“, damit Safari spulen und
// AirPlay puffern kann). Schlüssel und Dateipfad bleiben auf dem Server; Abbruch des Geräts bricht auch den Abruf bei Plex ab.
import type { PlexLink } from '../schema.ts';
import { plexFetch } from './client.ts';
import { partOf } from './library.ts';

const CONNECT_MS = 10_000;
const AUDIO = /^audio\/[\w.+-]+$/;
/** Endung ⇒ Art, falls Plex keine passende Angabe schickt */
const BY_EXT: Record<string, string> = { mp3: 'audio/mpeg', flac: 'audio/flac', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', alac: 'audio/mp4', wav: 'audio/wav', aif: 'audio/aiff', aiff: 'audio/aiff' };

/** null ⇒ Titel unbekannt oder Format nicht abspielbar */
export async function streamTrack(link: PlexLink, id: string, range: string | undefined, signal: AbortSignal): Promise<Response | null> {
  const part = await partOf(link, id);
  if (!part) return null;
  const connect = new AbortController();
  const timer = setTimeout(() => connect.abort(), CONNECT_MS);
  let res: Response;
  try {
    res = await plexFetch(link, part, { accept: 'audio/*', range: range && /^bytes=\d*-\d*$/.test(range) ? range : undefined, signal: AbortSignal.any([signal, connect.signal]), timeout: false });
  } finally { clearTimeout(timer); }
  const ext = part.split('.').pop()!.toLowerCase();
  const upstream = (res.headers.get('content-type') ?? '').split(';')[0]!.trim();
  const headers = new Headers({
    'Content-Type': AUDIO.test(upstream) ? upstream : BY_EXT[ext] ?? 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  });
  for (const h of ['content-length', 'content-range']) { const v = res.headers.get(h); if (v) headers.set(h, v); }
  return new Response(res.body, { status: res.status === 206 ? 206 : 200, headers });
}
