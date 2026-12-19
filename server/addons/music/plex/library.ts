// Plex-Musik für Kompass: Alben, Interpreten, Suche und Cover – alles über den Kompass-Rechner,
// damit der Schlüssel nie die Geräte erreicht. Bild- und Dateipfade kommen nur aus vorherigen Plex-Antworten (Merklisten).
import {
  isPlexId,
  type PlexFound,
  type PlexItem,
  type PlexKind,
  type PlexOpen,
  type PlexSort,
} from '../../../../shared/addons/music/plex.ts';
import { musicSection, parseItems, parseSearch, parseTracks, type Parsed } from '../../../../shared/addons/music/plexParse.ts';
import type { PlexLink } from '../../../schema.ts';
import { getDb } from '../../../store.ts';
import { PlexError, plexFetch, plexJson, readCapped } from './client.ts';
import { clearCovers, readCover, writeCover } from './coverStore.ts';

const MAX_IMAGE = 512 * 1024;
const COVER_MS = 30 * 60_000;
/** Merklisten begrenzen (eine große Bibliothek hat Tausende Alben) */
const KEEP = 5000;
/** Im Arbeitsspeicher nur die zuletzt gezeigten; der Rest liegt auf der Platte (coverStore.ts) */
const COVER_KEEP = 100;

const thumbs = new Map<string, string>();
const parts = new Map<string, string>();
const covers = new Map<string, { at: number; data: Buffer; type: string }>();
/** Gleiches Cover gleichzeitig von mehreren Geräten ⇒ ein Abruf */
const loading = new Map<string, Promise<{ data: Buffer; type: string } | null>>();
let section: { link: PlexLink; key: string } | null = null;

const remember = <V>(m: Map<string, V>, k: string, v: V, max: number) => {
  m.delete(k);
  m.set(k, v);
  while (m.size > max) m.delete(m.keys().next().value!);
};
/** Pfade merken – nur, wenn die Antwort vom gerade verbundenen Server stammt (nicht nach Trennen/Neuverbinden) */
const keep = (p: Parsed, link: PlexLink) => {
  if (getDb().plex !== link) return;
  for (const [k, v] of p.thumbs) remember(thumbs, k, v, KEEP);
  for (const [k, v] of p.parts) remember(parts, k, v, KEEP);
};

export function plexLink(): PlexLink {
  const link = getDb().plex;
  if (!link) throw new PlexError('Plex ist nicht verbunden');
  return link;
}

/** Musikbibliothek suchen (auch zum Prüfen beim Verbinden) */
export async function findSection(link: PlexLink): Promise<string> {
  if (section?.link === link) return section.key;
  const key = musicSection(await plexJson(link, '/library/sections'));
  if (!key) throw new PlexError('Keine Musikbibliothek auf dem Plex-Server gefunden');
  section = { link, key };
  return key;
}

/** Regal: höchstens so viele Alben bzw. Interpreten (Rest über die Suche) – hält Liste, Vorwärmen und iPad schlank */
export const SHELF_MAX = 200;
const PAGE = `X-Plex-Container-Start=0&X-Plex-Container-Size=${SHELF_MAX}`;

/** Kacheln eines Reiters; Alben wahlweise zuletzt hinzugefügt zuerst (Interpreten immer nach Titel) */
export async function browse(kind: PlexKind, sort: PlexSort = 'title'): Promise<PlexItem[]> {
  const link = plexLink();
  const order = kind === 'album' && sort === 'new' ? 'addedAt:desc' : 'titleSort';
  const path = `/library/sections/${await findSection(link)}/all?type=${kind === 'album' ? 9 : 8}&sort=${order}&${PAGE}`;
  const r = parseItems(await plexJson(link, path), SHELF_MAX);
  keep(r, link);
  return r.items;
}

export async function open(kind: PlexKind, id: string): Promise<PlexOpen> {
  if (!isPlexId(id)) throw new PlexError('Bei Plex nicht gefunden');
  const link = plexLink();
  const base = `/library/metadata/${id}`;
  const head = parseItems(await plexJson(link, base));
  const item = head.items.find((i) => i.kind === kind && i.id === id);
  if (!item) throw new PlexError('Bei Plex nicht gefunden');
  keep(head, link);
  const body = await plexJson(link, `${base}/children`);
  if (kind === 'artist') {
    const r = parseItems(body);
    keep(r, link);
    return { item, albums: r.items, tracks: [] };
  }
  const r = parseTracks(body);
  keep(r, link);
  return { item, albums: [], tracks: r.tracks };
}

export async function search(q: string): Promise<PlexFound> {
  const link = plexLink();
  const qs = new URLSearchParams({ query: q, limit: '12', sectionId: await findSection(link) });
  const r = parseSearch(await plexJson(link, `/hubs/search?${qs}`));
  keep(r, link);
  return { items: r.items, tracks: r.tracks };
}

/** Dateipfad eines Titels: aus einer früheren Liste, sonst einmal bei Plex nachsehen */
export async function partOf(link: PlexLink, id: string): Promise<string | null> {
  if (!isPlexId(id)) return null;
  const known = parts.get(id);
  if (known) return known;
  const r = parseTracks(await plexJson(link, `/library/metadata/${id}`));
  keep(r, link);
  return parts.get(id) ?? null;
}

/** Cover: aus dem Arbeitsspeicher, sonst von der Platte (coverStore.ts), sonst über Plex verkleinert – Letzteres nur für Bilder aus vorherigen Antworten */
export function cover(key: string): Promise<{ data: Buffer; type: string } | null> {
  const hit = covers.get(key);
  if (hit && Date.now() - hit.at < COVER_MS) return Promise.resolve(hit);
  const disk = getDb().plex ? readCover(key) : null;
  if (disk) {
    remember(covers, key, { at: Date.now(), ...disk }, COVER_KEEP);
    return Promise.resolve(disk);
  }
  let p = loading.get(key);
  if (!p) {
    p = loadCover(key).finally(() => loading.delete(key));
    loading.set(key, p);
  }
  return p;
}

async function loadCover(key: string): Promise<{ data: Buffer; type: string } | null> {
  const link = getDb().plex;
  const thumb = thumbs.get(key);
  if (!link || !thumb) return null;
  try {
    const q = new URLSearchParams({ width: '300', height: '300', minSize: '1', upscale: '1', url: thumb });
    const res = await plexFetch(link, `/photo/:/transcode?${q}`, { accept: 'image/*' });
    const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim();
    if (!/^image\/(jpeg|png|webp)$/.test(type)) {
      void res.body?.cancel();
      return null;
    }
    const data = await readCapped(res, MAX_IMAGE);
    if (!data.length || getDb().plex !== link) return null;
    const img = { at: Date.now(), data, type };
    remember(covers, key, img, COVER_KEEP);
    writeCover(key, img);
    return img;
  } catch (e) {
    if (!(e instanceof PlexError)) console.warn('[plex] Cover', (e as Error).message);
    return null;
  }
}

/** Nach Verbinden/Trennen: nichts vom alten Server weiterverwenden. `keepDisk`: derselbe Server (nur neuer Schlüssel) ⇒
 *  Cover auf der Platte bleiben (ihr Schlüssel enthält Plex' Änderungszeit, ein geändertes Cover hat also einen neuen) */
export function resetPlex(keepDisk = false) {
  thumbs.clear();
  parts.clear();
  covers.clear();
  if (!keepDisk) clearCovers();
  section = null;
}
