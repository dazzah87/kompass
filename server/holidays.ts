// Feiertage + Schulferien aus der OpenHolidays API (openholidaysapi.org, Open Data, ohne Schluessel).
// Zwischenspeicher in der Datenbank: taeglich erneuert, bei Netzausfall bleiben die letzten Daten.
// Ohne jede Verbindung rechnet shared/holidays.ts die gesetzlichen Feiertage selbst aus.
import { publicHolidays, type HolidayItem, type Region } from '../shared/holidays.js';
import { isDateKey } from '../shared/dates.js';
import type { CalendarEvent } from '../shared/types.js';
import { request } from './net.js';
import { getDb, nowIso, save } from './store.js';

const API = 'https://openholidaysapi.org';
const DAY = 86_400_000;
const nextDay = (k: string) => new Date(Date.parse(`${k}T00:00:00Z`) + DAY).toISOString().slice(0, 10);

interface ApiHoliday {
  startDate?: string; endDate?: string; name?: { language?: string; text?: string }[] | string;
  nationwide?: boolean; regionalScope?: string; subdivisions?: { code?: string }[];
}

/** Antwort von /PublicHolidays bzw. /SchoolHolidays -> eigene Eintraege (Ende inklusive). */
export function parseOpenHolidays(json: unknown, kind: HolidayItem['kind'], region: Region): HolidayItem[] {
  if (!Array.isArray(json)) throw new Error('OpenHolidays: unerwartete Antwort');
  return (json as ApiHoliday[]).flatMap((h) => {
    if (!isDateKey(h.startDate) || !isDateKey(h.endDate) || h.endDate < h.startDate) return [];
    // Nur was im ganzen Bundesland gilt (nicht z. B. ein Feiertag einzelner Gemeinden)
    const here = h.nationwide || (h.subdivisions ?? []).some((s) => s.code === `DE-${region}`);
    if (!here || h.regionalScope === 'Local') return [];
    const text = Array.isArray(h.name) ? (h.name.find((n) => n.language === 'DE') ?? h.name[0])?.text : h.name;
    const name = (typeof text === 'string' && text.trim().slice(0, 80)) || (kind === 'school' ? 'Schulferien' : 'Feiertag');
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
let failedRegion = '';
export const resetHolidayBackoff = () => { failedAt = 0; };

/** Holt die Daten neu, wenn sie aelter als ein Tag sind oder das Bundesland gewechselt hat. true = etwas hat sich geaendert. */
export function refreshHolidays(force = false): Promise<boolean> {
  const { region } = getDb().settings.holidays;
  const c = getDb().holidayCache;
  if (!force && c && c.region === region && Date.now() - Date.parse(c.fetchedAt) < DAY) return Promise.resolve(false);
  if (!force && failedRegion === region && Date.now() - failedAt < RETRY_AFTER) return Promise.resolve(false);
  running ??= (async () => {
    const y = new Date().getFullYear();
    const from = `${y - 1}-07-01`, to = `${y + 1}-12-31`; // die API erlaubt hoechstens 3 Jahre
    const [pub, school] = await Promise.all([
      fetchJson('PublicHolidays', { validFrom: from, validTo: to }),
      fetchJson('SchoolHolidays', { validFrom: from, validTo: to, subdivisionCode: `DE-${region}` }),
    ]);
    const items = [...parseOpenHolidays(pub, 'public', region), ...parseOpenHolidays(school, 'school', region)];
    const changed = c?.region !== region || JSON.stringify(c?.items) !== JSON.stringify(items);
    getDb().holidayCache = { region, fetchedAt: nowIso(), from, to, items };
    save(...(changed ? (['events'] as const) : []));
    return changed;
  })().catch((e: unknown) => { failedAt = Date.now(); failedRegion = region; throw e; }).finally(() => { running = null; });
  return running;
}

/** Eintraege fuer den Zeitraum: aus dem Zwischenspeicher, sonst selbst berechnete Feiertage. */
export function holidayItems(from: Date, to: Date): HolidayItem[] {
  const s = getDb().settings.holidays;
  const c = getDb().holidayCache;
  const f = from.toISOString().slice(0, 10), t = to.toISOString().slice(0, 10);
  let items: HolidayItem[];
  if (c && c.region === s.region && f >= c.from && t <= c.to) items = c.items;
  else {
    const years = [...new Set([from.getUTCFullYear(), to.getUTCFullYear()])];
    items = [...years.flatMap((y) => publicHolidays(y, s.region)), ...(c?.region === s.region ? c.items.filter((i) => i.kind === 'school') : [])];
  }
  return items.filter((i) => (i.kind === 'public' ? s.public : s.school) && i.end >= f && i.start <= t);
}

export function holidayEvents(from: Date, to: Date): CalendarEvent[] {
  // Im Hintergrund aktualisieren; geaenderte Daten erscheinen per Live-Meldung
  if (getDb().settings.holidays.public || getDb().settings.holidays.school) {
    refreshHolidays().catch((e: Error) => console.warn('Feiertage:', e.message));
  }
  return holidayItems(from, to).map((i) => ({
    id: `hol-${i.kind}-${i.start}`, title: i.kind === 'school' ? `🎒 ${i.name}` : `🎉 ${i.name}`,
    start: i.start, end: nextDay(i.end), allDay: true, memberIds: [], origin: 'holiday', calendarId: null,
    calendarName: i.kind === 'school' ? 'Schulferien' : 'Gesetzlicher Feiertag',
  }));
}
