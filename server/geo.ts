// Karte im Termin: Ort nachschlagen (Nominatim) und Kartenbilder holen (OpenStreetMap-Kacheln).
// Regeln der Spendendienste (operations.osmfoundation.org/policies/nominatim + /tiles) eingehalten:
//  - nur wenn jemand einen Termin öffnet (keine Serienabfragen), höchstens 1 Anfrage pro Sekunde
//  - eigene Kennung (User-Agent aus net.ts), jede Adresse dauerhaft gespeichert, Kacheln mind. 7 Tage
//  - Namensnennung „© OpenStreetMap“ auf der Karte (EventMap.tsx)
import { geoKey, MAP_ZOOM, validTile, type GeoPoint } from '../shared/geo.ts';
import { request } from './net.ts';
import { getDb, nowIso, save } from './store.ts';

const SEARCH = 'https://nominatim.openstreetmap.org/search';
const TILES = 'https://tile.openstreetmap.org';
const DAY = 86_400_000;
/** Nicht gefunden: nach einer Woche noch einmal versuchen (z. B. neue Straße in der Karte) */
const MISS_RETRY = 7 * DAY;
/** Kacheln: Mindest-Haltezeit laut Regeln */
const TILE_TTL = 7 * DAY;
const MAX_TILES = 400;
const MAX_PLACES = 1000;
/** Mehr wartende Ortsanfragen als das = Missbrauch oder Störung: ablehnen statt endlos anstellen */
const MAX_WAITING = 20;

// ---------- höchstens 1 Anfrage pro Sekunde an Nominatim (Warteschlange) ----------
let queue: Promise<unknown> = Promise.resolve();
let lastAt = 0;
export let GAP_MS = 1100;
export const setGap = (ms: number) => { GAP_MS = ms; lastAt = 0; };
let waiting = 0;
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  if (waiting >= MAX_WAITING) return Promise.reject(new Error('Zu viele Ortsanfragen'));
  waiting++;
  const run = queue.finally(() => { waiting--; }).then(async () => {
    const wait = lastAt + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastAt = Date.now();
    return job();
  });
  queue = run.catch(() => undefined);
  return run;
}

const pending = new Map<string, Promise<GeoPoint | null>>();

/** Ort → Koordinaten. Gespeichertes zuerst; Netzfehler werden nicht gespeichert (nächstes Öffnen versucht es neu). */
export function geocode(text: string): Promise<GeoPoint | null> {
  const key = geoKey(text);
  const db = getDb();
  const hit = db.geoCache[key];
  if (hit && hit.lat !== null && hit.lon !== null) return Promise.resolve({ lat: hit.lat, lon: hit.lon });
  if (hit && Date.now() - Date.parse(hit.at) < MISS_RETRY) return Promise.resolve(null);
  const running = pending.get(key);
  if (running) return running;
  const job = inTurn(async () => {
    const u = new URL(`${SEARCH}?${new URLSearchParams({ q: text, format: 'jsonv2', limit: '1', 'accept-language': 'de' })}`);
    const r = await request(u, { headers: { Accept: 'application/json' } });
    if (r.status !== 200) throw new Error(`Nominatim: HTTP ${r.status}`);
    const first = (JSON.parse(r.body) as { lat?: string; lon?: string }[])[0];
    const lat = Number(first?.lat), lon = Number(first?.lon);
    const found = first && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
    remember(key, found);
    return found;
  }).finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

function remember(key: string, p: GeoPoint | null) {
  const cache = getDb().geoCache;
  cache[key] = { lat: p?.lat ?? null, lon: p?.lon ?? null, at: nowIso() };
  // Begrenzen: älteste Einträge zuerst weg
  const keys = Object.keys(cache);
  if (keys.length > MAX_PLACES) keys.sort((a, b) => cache[a].at.localeCompare(cache[b].at)).slice(0, keys.length - MAX_PLACES).forEach((k) => delete cache[k]);
  save();
}

// ---------- Kartenbilder: über den Server (eigene Kennung, Zwischenspeicher, Browser bleibt ohne fremde Quellen) ----------
const tiles = new Map<string, { data: Buffer; type: string; at: number }>();

export async function tile(z: number, x: number, y: number): Promise<{ data: Buffer; type: string } | null> {
  // nur die Zoomstufe, die die Karte im Termin braucht – der Server ist kein allgemeiner Kartendienst
  if (z !== MAP_ZOOM || !validTile(z, x, y)) return null;
  const key = `${z}/${x}/${y}`;
  const have = tiles.get(key);
  if (have && Date.now() - have.at < TILE_TTL) return have;
  const r = await request(new URL(`${TILES}/${key}.png`), { headers: { Accept: 'image/png' } });
  if (r.status !== 200 || !r.data || !(r.type ?? '').startsWith('image/')) {
    if (have) return have; // lieber alt als gar nicht
    throw new Error(`Kartenbild: HTTP ${r.status}`);
  }
  tiles.delete(key);
  tiles.set(key, { data: r.data, type: r.type!, at: Date.now() });
  if (tiles.size > MAX_TILES) tiles.delete(tiles.keys().next().value!);
  return { data: r.data, type: r.type! };
}

export const clearTiles = () => tiles.clear();
