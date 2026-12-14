// Bereich „Musik“, Plex-Musik: Kompass spielt die Musik vom eigenen Plex-Server selbst (im Browser, per AirPlay auf Boxen).
// Typen und reine Logik für App und Server; Auslesen der Plex-Antworten in shared/plexParse.ts.

export type PlexKind = 'album' | 'artist';
/** Reihenfolge im Reiter Alben: zuletzt hinzugefügt zuerst oder nach Titel */
export type PlexSort = 'new' | 'title';
export const isPlexSort = (v: unknown): v is PlexSort => v === 'new' || v === 'title';
/** Eine Kachel: Album, Interpret oder Wiedergabeliste. `cover`: Schlüssel für GET /home/plex/cover/:key (oder null). */
export interface PlexItem {
  kind: PlexKind;
  id: string;
  title: string;
  sub: string | null;
  cover: string | null;
}
/** Ein Titel. `playable`: Format spielt in Safari/Chrome (sonst ausgegraut). */
export interface PlexTrack {
  id: string;
  title: string;
  artist: string | null;
  album: string | null;
  duration: number | null;
  cover: string | null;
  playable: boolean;
}
/** Geöffnete Kachel: Interpret ⇒ seine Alben, Album/Wiedergabeliste ⇒ Titel */
export interface PlexOpen {
  item: PlexItem;
  albums: PlexItem[];
  tracks: PlexTrack[];
}
/** Suche: passende Interpreten, Alben, Wiedergabelisten und Titel */
export interface PlexFound {
  items: PlexItem[];
  tracks: PlexTrack[];
}
/** Antwort von GET /home/plex: `configured` = Plex in den Einstellungen verbunden */
export interface PlexHome {
  configured: boolean;
}
/** Antwort von GET /plex (Eltern): Adresse des Plex-Servers, nie der Schlüssel */
export interface PlexStatus {
  connected: boolean;
  url: string | null;
}

export const PLEX_KINDS: { kind: PlexKind; label: string }[] = [
  { kind: 'album', label: 'Alben' },
  { kind: 'artist', label: 'Interpreten' },
];
export const isPlexKind = (v: unknown): v is PlexKind => v === 'album' || v === 'artist';
/** Vorschlag für die Adresse: Plex läuft meist auf demselben Rechner wie Kompass */
export const PLEX_DEFAULT_URL = 'http://127.0.0.1:32400';
/** Id von Plex (ratingKey): nur Ziffern – so landet nie fremder Text in einer Adresse beim Plex-Server */
export const isPlexId = (v: unknown): v is string => typeof v === 'string' && /^\d{1,12}$/.test(v);

/** Adresse des Plex-Servers prüfen: nur http(s), ohne Anmeldedaten, Pfad und Suche ⇒ „http://host:port“; sonst null */
export function normalizePlexUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password || u.search || u.hash || (u.pathname !== '/' && u.pathname !== '')) return null;
  return u.origin;
}

/** Spieldauer „3:07“ bzw. „1:02:03“ */
export function formatDuration(ms: number | null): string {
  if (!ms || ms < 0) return '';
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}
