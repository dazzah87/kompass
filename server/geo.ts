// Karte im Termin: Ort nachschlagen (Nominatim) und Kartenbilder holen (OpenStreetMap-Kacheln).
// Regeln der Spendendienste (operations.osmfoundation.org/policies/nominatim + /tiles) eingehalten:
//  - nur wenn jemand einen Termin öffnet (keine Serienabfragen), höchstens 1 Anfrage pro Sekunde
//  - eigene Kennung (User-Agent aus net.ts), jede Adresse dauerhaft gespeichert, Kacheln mind. 7 Tage (data/tiles)
//  - Namensnennung „© OpenStreetMap“ auf der Karte (EventMap.tsx)
import { geoKey, MAP_ZOOM, validTile, type GeoPoint } from '../shared/geo.ts';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { request } from './net.ts';
import { DATA_DIR, getDb, nowIso, save } from './store.ts';
import { writeAtomic } from './writeAtomic.ts';

const SEARCH = 'https://nominatim.openstreetmap.org/search';
const TILES = 'https://tile.openstreetmap.org';
const DAY = 86_400_000;
/** Nicht gefunden: nach einer Woche noch einmal versuchen (z. B. neue Straße in der Karte) */
const MISS_RETRY = 7 * DAY;
/** Kacheln: Mindest-Haltezeit laut Regeln */
const TILE_TTL = 7 * DAY;
const MAX_TILES = 2000; // ca. 30 MB
const MAX_PLACES = 1000;
/** Mehr wartende Ortsanfragen als das = Missbrauch oder Störung: ablehnen statt endlos anstellen */
const MAX_WAITING = 20;

// ---------- höchstens 1 Anfrage pro Sekunde an Nominatim (Warteschlange) ----------
let queue: Promise<unknown> = Promise.resolve();
let lastAt = 0;
export let GAP_MS = 1100;
export const setGap = (ms: number) => {
  GAP_MS = ms;
  lastAt = 0;
};
let waiting = 0;
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  waiting++;
  const run = queue
    .finally(() => {
      waiting--;
    })
    .then(async () => {
      const wait = lastAt + GAP_MS - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastAt = Date.now();
      return job();
    });
  queue = run.catch(() => undefined);
  return run;
}

const HOUR = 3600_000;
/** Höchstens `perUser` je Login und `total` insgesamt in einer Stunde: Einer allein (z. B. ein Gerät, das wild über die Karte
 *  wischt) verbraucht nicht das Kontingent der ganzen Familie */
function hourly(total: number, perUser: number) {
  let taken: { at: number; who: string }[] = [];
  const take = (who: string, now = Date.now()) => {
    taken = taken.filter((t) => now - t.at < HOUR);
    if (taken.length >= total || taken.filter((t) => t.who === who).length >= perUser) return false;
    taken.push({ at: now, who });
    return true;
  };
  return { take, reset: () => (taken = []) };
}
/** Neue Orte (gespeicherte zählen nicht): mehr schlägt eine Familie beim Öffnen von Terminen nicht nach */
export const GEO_USER_BUDGET = 60;
/** Neue Kacheln von OpenStreetMap: eine Karte im Termin braucht etwa 9, mehr wäre Massenabruf – den untersagt die
 *  Kachel-Regel von OSM, und eine Sperre der Server-Adresse träfe alle Karten */
export const TILE_BUDGET = 120;
export const TILE_USER_BUDGET = 40;
const { take: takeGeoBudget, reset: resetGeo } = hourly(200, GEO_USER_BUDGET);
const { take: takeTileBudget, reset: resetTiles } = hourly(TILE_BUDGET, TILE_USER_BUDGET);
export const resetBudgets = () => {
  resetGeo();
  resetTiles();
};

const pending = new Map<string, Promise<GeoPoint | null>>();

/** Ort → Koordinaten. Gespeichertes zuerst; Netzfehler werden nicht gespeichert (nächstes Öffnen versucht es neu). */
export function geocode(text: string, who = ''): Promise<GeoPoint | null> {
  const key = geoKey(text);
  const db = getDb();
  const hit = db.geoCache[key];
  if (hit && hit.lat !== null && hit.lon !== null) return Promise.resolve({ lat: hit.lat, lon: hit.lon });
  if (hit && Date.now() - Date.parse(hit.at) < MISS_RETRY) return Promise.resolve(null);
  const running = pending.get(key);
  if (running) return running;
  // Volle Warteschlange zuerst: was gar nicht gefragt wird, zählt nicht
  if (waiting >= MAX_WAITING) return Promise.reject(new Error('Zu viele Ortsanfragen'));
  if (!takeGeoBudget(who)) return Promise.reject(new Error('Zu viele neue Orte in der letzten Stunde'));
  const job = inTurn(async () => {
    const u = new URL(`${SEARCH}?${new URLSearchParams({ q: text, format: 'jsonv2', limit: '1', 'accept-language': 'de' })}`);
    const r = await request(u, { headers: { Accept: 'application/json' } });
    if (r.status !== 200) throw new Error(`Nominatim: HTTP ${r.status}`);
    const first = (JSON.parse(r.body) as { lat?: string; lon?: string }[])[0];
    const lat = Number(first?.lat),
      lon = Number(first?.lon);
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
  if (keys.length > MAX_PLACES)
    keys
      .sort((a, b) => (cache[a]?.at ?? '').localeCompare(cache[b]?.at ?? ''))
      .slice(0, keys.length - MAX_PLACES)
      .forEach((k) => delete cache[k]);
  save();
}

// ---------- Kartenbilder: über den Server, auf dem Mac abgelegt (data/tiles) – überstehen Neustarts ----------
// Browser bleibt ohne fremde Quellen; je Kachel mind. 7 Tage behalten (Regel), danach neu holen.
const tileDir = () => join(DATA_DIR, 'tiles');
const tileFile = (z: number, x: number, y: number) => join(tileDir(), `${z}-${x}-${y}.png`);
let writes = 0;

/** `who`: Login, der die Kachel braucht (eigener Anteil am Stundenkontingent) */
export async function tile(z: number, x: number, y: number, who = ''): Promise<{ data: Buffer; type: string } | null> {
  // nur die Zoomstufe, die die Karte im Termin braucht – der Server ist kein allgemeiner Kartendienst
  if (z !== MAP_ZOOM || !validTile(z, x, y)) return null;
  const file = tileFile(z, x, y);
  const age = existsSync(file) ? Date.now() - statSync(file).mtimeMs : Infinity;
  if (age < TILE_TTL) return { data: readFileSync(file), type: 'image/png' };
  const old = () => (age < Infinity ? { data: readFileSync(file), type: 'image/png' } : null);
  if (!takeTileBudget(who)) {
    const o = old();
    if (o) return o;
    throw new Error('Zu viele neue Kartenbilder in der letzten Stunde');
  }
  let r;
  try {
    r = await request(new URL(`${TILES}/${z}/${x}/${y}.png`), { headers: { Accept: 'image/png' } });
  } catch (e) {
    const o = old(); // lieber alt als gar nicht (z. B. kein Internet)
    if (o) return o;
    throw e;
  }
  if (r.status !== 200 || !r.data || r.type !== 'image/png') {
    const o = old();
    if (o) return o;
    throw new Error(`Kartenbild: HTTP ${r.status}`);
  }
  mkdirSync(tileDir(), { recursive: true, mode: 0o700 });
  writeAtomic(file, r.data); // halb geschrieben gälte es sonst TILE_TTL lang als gut
  if (++writes % 50 === 0) trimTiles();
  return { data: r.data, type: 'image/png' };
}

/** Ablage begrenzen: älteste Kacheln zuerst weg */
export function trimTiles(max = MAX_TILES) {
  if (!existsSync(tileDir())) return;
  const files = readdirSync(tileDir())
    .filter((f) => f.endsWith('.png'))
    .map((f) => ({ f, t: statSync(join(tileDir(), f)).mtimeMs }));
  if (files.length <= max) return;
  files
    .sort((a, b) => a.t - b.t)
    .slice(0, files.length - max)
    .forEach(({ f }) => rmSync(join(tileDir(), f), { force: true }));
}

export const clearTiles = () => rmSync(tileDir(), { recursive: true, force: true });
