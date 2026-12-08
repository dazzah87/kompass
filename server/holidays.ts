// Feiertage + Schulferien aus der OpenHolidays API (openholidaysapi.org, Open Data, ohne Schluessel).
// Zwischenspeicher in der Datenbank: taeglich erneuert, bei Netzausfall bleiben die letzten Daten.
// Ohne jede Verbindung rechnet shared/holidays.ts die gesetzlichen Feiertage selbst aus.
import { PUBLIC_HOLIDAY, SCHOOL_HOLIDAYS, plausibleSpan, publicHolidays, segmentSchool, type HolidayItem, type Region } from '../shared/holidays.ts';
import { isDateKey } from '../shared/dates.ts';
import { addDay } from '../shared/zone.ts';
import type { CalendarEvent } from '../shared/types.ts';
import type { HolidayHealth } from '../shared/health.ts';
import { today } from './config.ts';
import { request } from './net.ts';
import { getDb, nowIso, save } from './store.ts';
import { cleanText } from '../shared/text.ts';

const API = 'https://openholidaysapi.org';
const DAY = 86_400_000;

interface ApiHoliday {
  startDate?: string; endDate?: string; name?: { language?: string; text?: string }[] | string;
  nationwide?: boolean; regionalScope?: string; subdivisions?: { code?: string }[];
}

/** Antwort von /PublicHolidays bzw. /SchoolHolidays -> eigene Eintraege (Ende inklusive). */
export function parseOpenHolidays(json: unknown, kind: HolidayItem['kind'], region: Region): HolidayItem[] {
  if (!Array.isArray(json)) throw new Error('OpenHolidays: unerwartete Antwort');
  return (json as ApiHoliday[]).flatMap((h) => {
    if (!isDateKey(h.startDate) || !isDateKey(h.endDate) || !plausibleSpan(h.startDate, h.endDate)) return [];
    // Nur was im ganzen Bundesland gilt (nicht z. B. ein Feiertag einzelner Gemeinden)
    const here = h.nationwide || (h.subdivisions ?? []).some((s) => s.code === `DE-${region}`);
    if (!here || h.regionalScope === 'Local') return [];
    const text = Array.isArray(h.name) ? (h.name.find((n) => n.language === 'DE') ?? h.name[0])?.text : h.name;
    const name = cleanText(text, 80) || (kind === 'school' ? 'Schulferien' : 'Feiertag');
    return [{ start: h.startDate, end: h.endDate, name, kind }];
  });
}

async function fetchJson(path: string, params: Record<string, string>): Promise<unknown> {
  let u = new URL(`${API}/${path}?${new URLSearchParams({ countryIsoCode: 'DE', languageIsoCode: 'DE', ...params })}`);
  for (let hop = 0; hop < 2; hop++) {
    const r = await request(u, { headers: { Accept: 'application/json' } });
    if (r.status === 200) return JSON.parse(r.body);
    const next = r.location ? new URL(r.location, u) : null;
    // Weiterleitung nur innerhalb von openholidaysapi.org folgen
    if (!next || !/(^|\.)openholidaysapi\.org$/.test(next.hostname) || next.protocol !== 'https:') throw new Error(`OpenHolidays: HTTP ${r.status}`);
    u = next;
  }
  throw new Error('OpenHolidays: zu viele Weiterleitungen');
}

let running: Promise<boolean> | null = null;
/** Nach einem Fehler (z. B. kein Internet) eine Stunde warten statt bei jedem Kalenderabruf neu zu fragen */
const RETRY_AFTER = 60 * 60_000;
let failedAt = 0;
let failedKey = '', lastError: string | null = null;
export const resetHolidayBackoff = () => { failedAt = 0; lastError = null; };

/** Was gebraucht wird: nur eingeschaltete Teile (Feiertags-Land, Schulferien-Laender) */
type Want = { publicRegion: Region | null; schoolRegions: Region[] };
const keyOf = (w: Want) => `${w.publicRegion ?? '-'}|${w.schoolRegions.join(',')}`;
const wanted = (): Want => {
  const h = getDb().settings.holidays;
  return { publicRegion: h.public ? h.region : null, schoolRegions: h.school ? h.schoolRegions : [] };
};

/** Gleiche Ferien in mehreren Laendern (z. B. Berlin + Brandenburg) nur einmal, mit allen Laendern. */
export function mergeSchool(perRegion: [Region, HolidayItem[]][]): HolidayItem[] {
  const byKey = new Map<string, HolidayItem>();
  for (const [r, items] of perRegion) {
    for (const i of items) {
      const k = `${i.start}|${i.end}|${i.name}`;
      const hit = byKey.get(k);
      if (hit) hit.regions = [...(hit.regions ?? []), r];
      else byKey.set(k, { ...i, regions: [r] });
    }
  }
  return [...byKey.values()].sort((a, b) => a.start.localeCompare(b.start));
}

/** Holt die Daten neu, wenn sie aelter als ein Tag sind oder sich die Auswahl geaendert hat. true = etwas hat sich geaendert. */
export function refreshHolidays(force = false): Promise<boolean> {
  const w = wanted();
  const key = keyOf(w);
  if (!w.publicRegion && !w.schoolRegions.length) return Promise.resolve(false); // alles aus -> nichts abrufen
  const c = getDb().holidayCache;
  if (!force && c && keyOf(c) === key && Date.now() - Date.parse(c.fetchedAt) < DAY) return Promise.resolve(false);
  if (!force && failedKey === key && Date.now() - failedAt < RETRY_AFTER) return Promise.resolve(false);
  running ??= (async () => {
    const y = new Date().getFullYear();
    const from = `${y - 1}-07-01`, to = `${y + 1}-12-31`; // die API erlaubt hoechstens 3 Jahre
    const [pub, ...schools] = await Promise.all([
      w.publicRegion ? fetchJson('PublicHolidays', { validFrom: from, validTo: to }) : Promise.resolve([]),
      ...w.schoolRegions.map((r) => fetchJson('SchoolHolidays', { validFrom: from, validTo: to, subdivisionCode: `DE-${r}` })),
    ]);
    const school = mergeSchool(w.schoolRegions.map((r, i) => [r, parseOpenHolidays(schools[i], 'school', r)]));
    const items = [...(w.publicRegion ? parseOpenHolidays(pub, 'public', w.publicRegion) : []), ...school];
    const changed = !c || keyOf(c) !== key || JSON.stringify(c.items) !== JSON.stringify(items);
    getDb().holidayCache = { ...w, fetchedAt: nowIso(), from, to, items };
    save(...(changed ? (['events'] as const) : []));
    lastError = null;
    return changed;
  })().catch((e: unknown) => { failedAt = Date.now(); failedKey = key; lastError = (e as Error).message; throw e; }).finally(() => { running = null; });
  return running;
}

/**
 * Eintraege fuer einen Zeitraum. Feiertage: aus dem Speicher, sonst selbst berechnet.
 * Schulferien: alles Gespeicherte fuer noch gewaehlte Laender – auch wenn neue Laender
 * (z. B. ohne Internet) noch fehlen.
 */
export function holidayItems(from: Date, to: Date): HolidayItem[] {
  const s = getDb().settings.holidays;
  const c = getDb().holidayCache;
  // Ortsdatum im Haushalt: UTC-Tag wäre z. B. für Mitternacht in Berlin noch der Vortag
  const f = today(from), t = today(to);
  const pub = c && c.publicRegion === s.region && f >= c.from && t <= c.to
    ? c.items.filter((i) => i.kind === 'public')
    : [...new Set([Number(f.slice(0, 4)), Number(t.slice(0, 4))])].flatMap((y) => publicHolidays(y, s.region));
  const school = (c?.items ?? []).filter((i) => i.kind === 'school').flatMap((i) => {
    const regions = (i.regions ?? []).filter((r) => s.schoolRegions.includes(r));
    return regions.length ? [{ ...i, regions }] : [];
  });
  return [...pub, ...school].filter((i) => (i.kind === 'public' ? s.public : s.school) && i.end >= f && i.start <= t);
}

export function holidayEvents(from: Date, to: Date): CalendarEvent[] {
  const h = getDb().settings.holidays;
  // Im Hintergrund aktualisieren; geaenderte Daten erscheinen per Live-Meldung
  if (h.public || h.school) refreshHolidays().catch((e: Error) => console.warn('Feiertage:', e.message));
  // Laender nur nennen, wenn NICHT alle gewaehlten Laender an dem Tag frei haben
  const all = h.schoolRegions.length;
  return segmentSchool(holidayItems(from, to)).map((i) => {
    const where = i.kind === 'school' && all > 1 && i.regions && i.regions.length < all ? ` (${i.regions.join(', ')})` : '';
    return {
      id: `hol-${i.kind}-${i.start}-${(i.regions ?? []).join('')}-${i.name}`, title: `${i.kind === 'school' ? '🎒' : '🎉'} ${i.name}${where}`,
      start: i.start, end: addDay(i.end, 1), allDay: true, memberIds: [], origin: 'holiday', calendarId: null,
      calendarName: i.kind === 'school' ? SCHOOL_HOLIDAYS : PUBLIC_HOLIDAY,
    };
  });
}

/** Ist der Tag (YYYY-MM-DD) frei – Feiertag oder Schulferien (nur, was in den Einstellungen an ist)? Für „an Schultagen“. */
export function isFreeDay(day: string): boolean {
  const d = new Date(`${day}T12:00:00Z`);
  return holidayItems(d, d).some((i) => i.start <= day && day <= i.end);
}

/** Für den Hinweis am Zahnrad: Fehlen Schulferien eines gewählten Landes (für heute)? Wann zuletzt geladen, woran gescheitert? */
export function holidayHealth(): HolidayHealth {
  const s = getDb().settings.holidays, c = getDb().holidayCache, day = today();
  const covered = !!c && day >= c.from && day <= c.to && s.schoolRegions.every((r) => c.schoolRegions.includes(r));
  return { schoolMissing: s.school && s.schoolRegions.length > 0 && !covered, error: lastError, fetchedAt: c?.fetchedAt ?? null };
}
