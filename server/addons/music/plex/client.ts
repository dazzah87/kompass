// Anschluss an den eigenen Plex-Server: Anfragen mit Schlüssel (nur im Kopf, nie in der Adresse), ohne Weiterleitungen,
// mit Zeit- und Größenlimit. Die Adresse legen Eltern fest (meist derselbe Rechner, darum auch localhost erlaubt).
import type { PlexLink } from '../../../schema.ts';

const TIMEOUT_MS = 8000;
const MAX_JSON = 4 * 1024 * 1024;
const SLOW_MS = 1500;

export class PlexError extends Error {}

/** Anfrage beim Plex-Server; Fehler als kurzer deutscher Text (nie Adresse oder Schlüssel) */
export async function plexFetch(
  link: PlexLink,
  path: string,
  init: { accept?: string; range?: string; signal?: AbortSignal; timeout?: boolean } = {},
): Promise<Response> {
  const token = link.secret.accessToken;
  if (!token) throw new PlexError('Plex-Schlüssel nicht lesbar – bitte neu verbinden');
  const headers: Record<string, string> = { Accept: init.accept ?? 'application/json', 'X-Plex-Token': token };
  if (init.range) headers.Range = init.range;
  const signals = [init.signal, init.timeout === false ? undefined : AbortSignal.timeout(TIMEOUT_MS)].filter((s): s is AbortSignal => !!s);
  let res: Response;
  try {
    res = await fetch(`${link.url}${path}`, { headers, redirect: 'manual', signal: signals.length ? AbortSignal.any(signals) : undefined });
  } catch (e) {
    // Gerät hat abgebrochen (Spulen, Titelwechsel in Safari): keine Störung, nicht ins Protokoll
    if (!init.signal?.aborted) console.warn('[plex]', (e as Error).name, (e as Error).message);
    throw new PlexError('Plex-Server nicht erreichbar');
  }
  if (res.status === 401 || res.status === 403) {
    void res.body?.cancel();
    throw new PlexError('Plex-Schlüssel stimmt nicht');
  }
  if (res.status === 416 && init.range) return res; // Spulen hinter das Ende: der Player bekommt die echte Antwort
  if (!res.ok) {
    void res.body?.cancel();
    throw new PlexError(res.status === 404 ? 'Bei Plex nicht gefunden' : `Plex-Server antwortet nicht richtig (${res.status})`);
  }
  return res;
}

/** Antwort lesen, aber höchstens `max` Bytes – auch ohne oder mit falscher Längenangabe */
export async function readCapped(res: Response, max: number): Promise<Buffer> {
  if (Number(res.headers.get('content-length') ?? 0) > max) {
    void res.body?.cancel();
    throw new PlexError('Antwort vom Plex-Server zu groß');
  }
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

export async function plexJson(link: PlexLink, path: string): Promise<unknown> {
  const started = Date.now();
  const raw = await readCapped(await plexFetch(link, path), MAX_JSON);
  // Messpunkt für „Musik lädt langsam“: im Dienst-Protokoll (journalctl) sichtbar, ohne Schlüssel oder Suchbegriff
  const ms = Date.now() - started;
  if (ms > SLOW_MS) console.log(`[plex] langsam: ${path.split('?')[0]} ${ms} ms, ${Math.round(raw.length / 1024)} KB`);
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    throw new PlexError('Plex-Server antwortet nicht richtig');
  }
}
