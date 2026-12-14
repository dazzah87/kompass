// Abruf beim eigenen Plex-Server: was gerade läuft (/status/sessions) und Cover dazu. Der Schlüssel bleibt auf dem Server.
// Die Adresse legen Eltern fest (meist derselbe Rechner, darum auch localhost erlaubt); keine Weiterleitungen, Zeit- und Größenlimit.
import { parsePlexSessions, type PlexHome, type PlexNow } from '../../shared/plex.ts';
import type { PlexLink } from '../schema.ts';
import { getDb } from '../store.ts';

const TIMEOUT_MS = 8000;
const MAX_IMAGE = 2 * 1024 * 1024;
const MAX_JSON = 512 * 1024;
/** Cover halten: Plex rechnet jedes Bild neu (teuer), die Karte fragt alle 10 s */
const COVER_MS = 10 * 60_000;
const COVER_MAX = 6;
/** Mehrere Geräte schauen gleichzeitig: höchstens alle 5 s beim Plex-Server fragen */
const CACHE_MS = 5000;

export class PlexError extends Error {}

async function plexFetch(link: PlexLink, path: string, accept: string): Promise<Response> {
  const token = link.secret.accessToken;
  if (!token) throw new PlexError('Plex-Schlüssel nicht lesbar – bitte neu verbinden');
  let res: Response;
  try {
    res = await fetch(`${link.url}${path}`, { headers: { Accept: accept, 'X-Plex-Token': token }, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    console.warn('[plex]', (e as Error).name, (e as Error).message);
    throw new PlexError('Plex-Server nicht erreichbar');
  }
  if (res.status === 401 || res.status === 403) { void res.body?.cancel(); throw new PlexError('Plex-Schlüssel stimmt nicht'); }
  if (!res.ok) { void res.body?.cancel(); throw new PlexError(`Plex-Server antwortet nicht richtig (${res.status})`); }
  return res;
}

/** Antwort lesen, aber höchstens `max` Bytes – auch ohne oder mit falscher Längenangabe */
async function readCapped(res: Response, max: number): Promise<Buffer> {
  if (Number(res.headers.get('content-length') ?? 0) > max) { void res.body?.cancel(); throw new PlexError('Antwort vom Plex-Server zu groß'); }
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Abbruch per throw im Schleifenkörper: for-await bricht den Strom dabei selbst ab (cancel)
  for await (const chunk of (res.body ?? []) as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > max) throw new PlexError('Antwort vom Plex-Server zu groß');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Laufende Musik abfragen (auch zum Prüfen beim Verbinden) */
export async function fetchSessions(link: PlexLink): Promise<ReturnType<typeof parsePlexSessions>> {
  const res = await plexFetch(link, '/status/sessions', 'application/json');
  let body: unknown;
  const raw = await readCapped(res, MAX_JSON);
  try { body = JSON.parse(raw.toString('utf8')); } catch { throw new PlexError('Plex-Server antwortet nicht richtig'); }
  return parsePlexSessions(body);
}

let cache: { at: number; link: PlexLink; now: PlexNow[]; error: string | null } | null = null;
let thumbs = new Map<string, string>();
let pending: Promise<void> | null = null;
const covers = new Map<string, { at: number; data: Buffer; type: string }>();

async function refresh(link: PlexLink) {
  try {
    const r = await fetchSessions(link);
    if (getDb().plex !== link) return; // inzwischen getrennt oder neu verbunden
    thumbs = r.thumbs;
    cache = { at: Date.now(), link, now: r.now, error: null };
  } catch (e) {
    if (getDb().plex === link) cache = { at: Date.now(), link, now: [], error: e instanceof PlexError ? e.message : 'Plex-Server nicht erreichbar' };
  }
}

/** Für die Karte: zwischengespeichert, gleichzeitige Anfragen teilen sich einen Abruf; Fehler als Text (nie Adresse oder Schlüssel) */
export async function plexHome(): Promise<PlexHome> {
  const link = getDb().plex;
  if (!link) return { configured: false, now: [], error: null };
  if (!(cache && cache.link === link && Date.now() - cache.at < CACHE_MS)) {
    pending ??= refresh(link).finally(() => { pending = null; });
    await pending;
  }
  return cache?.link === link ? { configured: true, now: cache.now, error: cache.error } : { configured: true, now: [], error: null };
}

/** Cover zu einem Schlüssel aus der letzten Abfrage – nur Bilder, die gerade auf der Karte stehen */
export async function plexCover(key: string): Promise<{ data: Buffer; type: string } | null> {
  const link = getDb().plex;
  const thumb = thumbs.get(key);
  if (!link || !thumb) return null;
  const hit = covers.get(key);
  if (hit && Date.now() - hit.at < COVER_MS) return hit;
  try {
    const q = new URLSearchParams({ width: '240', height: '240', minSize: '1', upscale: '1', url: thumb });
    const res = await plexFetch(link, `/photo/:/transcode?${q}`, 'image/*');
    const type = res.headers.get('content-type') ?? '';
    const mime = type.split(';')[0]!.trim();
    if (!/^image\/(jpeg|png|webp)$/.test(mime)) { void res.body?.cancel(); return null; }
    const data = await readCapped(res, MAX_IMAGE);
    if (!data.length || getDb().plex !== link) return null;
    if (covers.size >= COVER_MAX) covers.delete(covers.keys().next().value!);
    const img = { at: Date.now(), data, type: mime };
    covers.set(key, img);
    return img;
  } catch (e) {
    if (!(e instanceof PlexError)) console.warn('[plex] Cover', (e as Error).message);
    return null;
  }
}

/** Nach Verbinden/Trennen: nichts Altes mehr zeigen */
export function resetPlex() { cache = null; thumbs = new Map(); covers.clear(); }
