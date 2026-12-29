// Plex-Antworten (JSON) auslesen: Kacheln, Titel, Suche. Angaben vom Plex-Server sind fremd: Länge begrenzen, Pfade streng prüfen.
// Jede Funktion liefert dazu `thumbs` (Cover-Schlüssel ⇒ Bildpfad) und bei Titeln `parts` (Titel-Id ⇒ Dateipfad) –
// nur was hier stand, darf der Kompass-Rechner später beim Plex-Server abholen.
import { isPlexId, type PlexItem, type PlexKind, type PlexTrack } from './plex.ts';

type Raw = Record<string, unknown>;
export interface Parsed {
  thumbs: Map<string, string>;
  parts: Map<string, string>;
}

const text = (v: unknown, max = 120): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\s+/g, ' ').trim().slice(0, max);
  return t || null;
};
/** Bildpfad aus der eigenen Bibliothek (Album/Interpret) – keine fremden Adressen, kein „..“ */
export const isPlexThumb = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 200 && /^\/library\/metadata\/\d+\/(thumb|art)(\/\d+)?$/.test(v);
/** Dateipfad eines Titels auf dem Plex-Server */
export const isPlexPart = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 200 && /^\/library\/parts\/\d+\/\d+\/file\.[a-z0-9]{1,5}$/i.test(v);
/** Formate, die Safari (ab iPadOS 16) und Chrome direkt spielen */
const PLAYABLE = new Set(['mp3', 'flac', 'mp4', 'm4a', 'aac', 'wav', 'aiff', 'aif', 'alac']);

const list = (body: unknown, key = 'Metadata'): Raw[] => {
  const l = (body as { MediaContainer?: Raw } | null)?.MediaContainer?.[key];
  return Array.isArray(l) ? (l.filter((x) => x && typeof x === 'object') as Raw[]) : [];
};
const newParsed = (): Parsed => ({ thumbs: new Map(), parts: new Map() });

function cover(out: Parsed, ...candidates: unknown[]): string | null {
  const path = candidates.find(isPlexThumb);
  if (!path) return null;
  const key = `c${path.replace(/\D+/g, '-').replace(/^-|-$/g, '')}`.slice(0, 40);
  out.thumbs.set(key, path);
  return key;
}

function item(m: Raw, out: Parsed): PlexItem | null {
  const kind = ({ album: 'album', artist: 'artist' } as Record<string, PlexKind>)[String(m.type)];
  const id = String(m.ratingKey ?? '');
  const title = text(m.title);
  if (!kind || !isPlexId(id) || !title) return null;
  const year = typeof m.year === 'number' ? String(m.year) : null;
  const sub = kind === 'album' ? [text(m.parentTitle), year].filter(Boolean).join(' · ') || null : null;
  return { kind, id, title, sub, cover: cover(out, m.thumb) };
}

const plexId = (v: unknown): string | null => (isPlexId(String(v ?? '')) ? String(v) : null);

function track(m: Raw, out: Parsed): PlexTrack | null {
  const id = String(m.ratingKey ?? '');
  const title = text(m.title);
  if (m.type !== 'track' || !isPlexId(id) || !title) return null;
  const media = (Array.isArray(m.Media) ? m.Media[0] : null) as Raw | null;
  const part = (Array.isArray(media?.Part) ? media.Part[0] : null) as Raw | null;
  const container = String(part?.container ?? media?.container ?? '').toLowerCase();
  const playable = isPlexPart(part?.key) && PLAYABLE.has(container);
  const band = text(m.grandparentTitle);
  const artist = text(m.originalTitle) ?? band;
  if (playable) out.parts.set(id, part!.key as string);
  return {
    id,
    title,
    playable,
    artist,
    artistId: band && artist?.toLowerCase().includes(band.toLowerCase()) ? plexId(m.grandparentRatingKey) : null,
    album: text(m.parentTitle),
    albumId: plexId(m.parentRatingKey),
    duration: typeof m.duration === 'number' && m.duration > 0 ? m.duration : null,
    cover: cover(out, m.parentThumb, m.thumb, m.grandparentThumb),
  };
}

/** Liste von Alben oder Interpreten */
export function parseItems(body: unknown, max = 500): Parsed & { items: PlexItem[] } {
  const out = newParsed();
  const items = list(body)
    .map((m) => item(m, out))
    .filter((x): x is PlexItem => !!x)
    .slice(0, max);
  return { ...out, items };
}

/** Titel eines Albums */
export function parseTracks(body: unknown, max = 500): Parsed & { tracks: PlexTrack[] } {
  const out = newParsed();
  const tracks = list(body)
    .map((m) => track(m, out))
    .filter((x): x is PlexTrack => !!x)
    .slice(0, max);
  return { ...out, tracks };
}

/** Suche (/hubs/search): je Art ein „Hub“ – Interpreten, Alben, Titel */
export function parseSearch(body: unknown, max = 12): Parsed & { items: PlexItem[]; tracks: PlexTrack[] } {
  const out = newParsed();
  const items: PlexItem[] = [];
  const tracks: PlexTrack[] = [];
  for (const hub of list(body, 'Hub')) {
    const ms = (Array.isArray(hub.Metadata) ? hub.Metadata : []).filter((x): x is Raw => !!x && typeof x === 'object').slice(0, max);
    for (const m of ms) {
      if (m.type === 'track') {
        const t = track(m, out);
        if (t) tracks.push(t);
      } else {
        const i = item(m, out);
        if (i) items.push(i);
      }
    }
  }
  const order: Record<PlexKind, number> = { artist: 0, album: 1 };
  items.sort((a, b) => order[a.kind] - order[b.kind]);
  return { ...out, items, tracks };
}

/** Musikbibliothek finden (/library/sections): erste Bibliothek der Art „artist“ */
export const musicSection = (body: unknown): string | null => {
  const d = list(body, 'Directory').find((x) => x.type === 'artist' && isPlexId(String(x.key ?? '')));
  return d ? String(d.key) : null;
};
