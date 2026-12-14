// Abruf beim eigenen Plex-Server: was gerade läuft (/status/sessions) und Cover dazu. Der Schlüssel bleibt auf dem Server.
// Die Adresse legen Eltern fest (meist derselbe Rechner, darum auch localhost erlaubt); keine Weiterleitungen, Zeit- und Größenlimit.
import { parsePlexSessions, type PlexHome, type PlexNow } from '../../shared/plex.ts';
import type { PlexLink } from '../schema.ts';
import { getDb } from '../store.ts';

const TIMEOUT_MS = 8000;
const MAX_IMAGE = 2 * 1024 * 1024;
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

/** Laufende Musik abfragen (auch zum Prüfen beim Verbinden) */
export async function fetchSessions(link: PlexLink): Promise<ReturnType<typeof parsePlexSessions>> {
  const res = await plexFetch(link, '/status/sessions', 'application/json');
  let body: unknown;
  try { body = await res.json(); } catch { throw new PlexError('Plex-Server antwortet nicht richtig'); }
  return parsePlexSessions(body);
}

let cache: { at: number; link: PlexLink; now: PlexNow[]; error: string | null } | null = null;
let thumbs = new Map<string, string>();

/** Für die Karte: zwischengespeichert, Fehler als Text (nie Adresse oder Schlüssel) */
export async function plexHome(): Promise<PlexHome> {
  const link = getDb().plex;
  if (!link) return { configured: false, now: [], error: null };
  if (cache && cache.link === link && Date.now() - cache.at < CACHE_MS) return { configured: true, now: cache.now, error: cache.error };
  try {
    const r = await fetchSessions(link);
    thumbs = r.thumbs;
    cache = { at: Date.now(), link, now: r.now, error: null };
  } catch (e) {
    cache = { at: Date.now(), link, now: [], error: e instanceof PlexError ? e.message : 'Plex-Server nicht erreichbar' };
  }
  return { configured: true, now: cache.now, error: cache.error };
}

/** Cover zu einem Schlüssel aus der letzten Abfrage – nur Bilder, die gerade auf der Karte stehen */
export async function plexCover(key: string): Promise<{ data: Buffer; type: string } | null> {
  const link = getDb().plex;
  const thumb = thumbs.get(key);
  if (!link || !thumb) return null;
  try {
    const q = new URLSearchParams({ width: '240', height: '240', minSize: '1', upscale: '1', url: thumb });
    const res = await plexFetch(link, `/photo/:/transcode?${q}`, 'image/*');
    const type = res.headers.get('content-type') ?? '';
    const size = Number(res.headers.get('content-length') ?? 0);
    if (!/^image\/(jpeg|png|webp)$/.test(type.split(';')[0]!.trim()) || size > MAX_IMAGE) { void res.body?.cancel(); return null; }
    const data = Buffer.from(await res.arrayBuffer());
    return data.length && data.length <= MAX_IMAGE ? { data, type: type.split(';')[0]!.trim() } : null;
  } catch (e) {
    if (!(e instanceof PlexError)) console.warn('[plex] Cover', (e as Error).message);
    return null;
  }
}

/** Nach Verbinden/Trennen: nichts Altes mehr zeigen */
export function resetPlex() { cache = null; thumbs = new Map(); }
