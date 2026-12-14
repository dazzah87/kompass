// Bereich „HomeKit“, Karte „Plexamp“: was auf dem eigenen Plex-Server gerade läuft – Typen und reine Logik für App und Server.
// Gespielt wird in der Plexamp-App (iPhone, iPad, Mac), Kompass zeigt nur an und öffnet die App.

/** Ein Musikstück, das gerade auf einem Gerät läuft. `cover`: Schlüssel für GET /home/plex/cover/:key (oder null). */
export interface PlexNow { key: string; title: string; artist: string | null; album: string | null; player: string; playing: boolean; cover: string | null }
/** Antwort von GET /home/plex: `configured` = Plex in den Einstellungen verbunden; `error` = Server gerade nicht erreichbar */
export interface PlexHome { configured: boolean; now: PlexNow[]; error: string | null }
/** Antwort von GET /plex (Eltern): Adresse des Plex-Servers, nie der Schlüssel */
export interface PlexStatus { connected: boolean; url: string | null }

/** Höchstens so viele Stücke auf der Karte (mehrere Geräte gleichzeitig) */
export const PLEX_MAX = 3;
/** Vorschlag für die Adresse: Plex läuft meist auf demselben Rechner wie Kompass */
export const PLEX_DEFAULT_URL = 'http://127.0.0.1:32400';

/** Adresse des Plex-Servers prüfen: nur http(s), ohne Anmeldedaten, Pfad und Suche ⇒ „http://host:port“; sonst null */
export function normalizePlexUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password || u.search || u.hash || (u.pathname !== '/' && u.pathname !== '')) return null;
  return u.origin;
}

const text = (v: unknown, max = 120): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim().slice(0, max); // Angaben vom Plex-Server: Länge begrenzen
  return t || null;
};

/** Bildpfad vom Plex-Server: nur eigene Bibliothek (/library/…), keine fremden Adressen */
export const isPlexThumb = (v: unknown): v is string => typeof v === 'string' && v.length <= 200 && /^\/library\/metadata\/\d+\/(thumb|art)(\/\d+)?$/.test(v);

/** Antwort von /status/sessions (JSON) ⇒ laufende Musikstücke, spielende zuerst. Filme/Serien und Unvollständiges fallen weg.
 *  `thumbs`: Cover-Schlüssel ⇒ Bildpfad auf dem Plex-Server (nur so weiß der Server, welche Bilder er holen darf). */
export function parsePlexSessions(body: unknown): { now: PlexNow[]; thumbs: Map<string, string> } {
  const thumbs = new Map<string, string>();
  const list = (body as { MediaContainer?: { Metadata?: unknown } } | null)?.MediaContainer?.Metadata;
  if (!Array.isArray(list)) return { now: [], thumbs };
  const now: PlexNow[] = [];
  for (const m of list as Record<string, unknown>[]) {
    if (m?.type !== 'track') continue;
    const title = text(m.title);
    if (!title) continue;
    const p = (m.Player ?? {}) as Record<string, unknown>;
    const key = String(m.sessionKey ?? m.ratingKey ?? now.length).replace(/[^\w-]/g, '').slice(0, 40) || String(now.length);
    const thumb = [m.parentThumb, m.thumb, m.grandparentThumb].find(isPlexThumb) ?? null;
    const cover = thumb ? `c${String(m.ratingKey ?? key).replace(/\D/g, '').slice(0, 20) || key}` : null;
    if (cover && thumb) thumbs.set(cover, thumb);
    now.push({
      key, title, cover,
      artist: text(m.originalTitle) ?? text(m.grandparentTitle),
      album: text(m.parentTitle),
      player: text(p.title, 60) ?? text(p.product, 60) ?? 'Plexamp',
      playing: p.state !== 'paused',
    });
  }
  now.sort((a, b) => Number(b.playing) - Number(a.playing));
  return { now: now.slice(0, PLEX_MAX), thumbs };
}
