import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import ical, { type VEvent } from 'node-ical';
import { APP_NAME, APP_VERSION, REPO_URL } from '../shared/app.js';
import type { CalendarEvent, CalendarSourcePrivate, FeedTestResult } from '../shared/types.js';
import { TZ, getDb, nowIso, save } from './store.js';

const ALLOW_PRIVATE = () => process.env.ALLOW_PRIVATE_FEEDS === '1';
const MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const TTL_MS = 5 * 60 * 1000;
const PRIVATE_MSG = 'Feed-Adresse zeigt auf ein privates Netz';

// ---------- SSRF-Schutz: Feeds duerfen nicht ins Heimnetz oder auf localhost zeigen ----------

export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7));
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
}

/**
 * DNS-Aufloesung MIT Pruefung, direkt beim Verbindungsaufbau. Dadurch kann ein Angreifer die Adresse nicht
 * zwischen Pruefung und Abruf austauschen (DNS-Rebinding). Wird von node:http(s) als `lookup` genutzt.
 */
export function guardedLookup(
  hostname: string,
  options: { all?: boolean; family?: number },
  callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
) {
  dnsLookup(hostname, { family: options.family ?? 0, all: true }, (err, addresses) => {
    if (err) return callback(err, '');
    if (!addresses.length) return callback(Object.assign(new Error(`Keine Adresse für ${hostname}`), { code: 'ENOTFOUND' }), '');
    if (!ALLOW_PRIVATE() && addresses.some((a) => isPrivateIp(a.address))) {
      return callback(Object.assign(new Error(PRIVATE_MSG), { code: 'EPRIVATE' }), '');
    }
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
}

export function normalizeFeedUrl(raw: string): URL {
  const u = new URL(raw.trim().replace(/^webcal:/i, 'https:'));
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ALLOW_PRIVATE())) {
    throw new Error('Nur https:// (oder webcal://) Adressen sind erlaubt');
  }
  return u;
}

interface RawResponse { status: number; location?: string; body: string }

/** Ein einzelner GET mit Zeit- und Groessenlimit; IP-Pruefung beim Verbinden (guardedLookup). */
function get(u: URL): Promise<RawResponse> {
  // IP-Adressen direkt in der URL loest Node nicht auf -> hier pruefen
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && isPrivateIp(host) && !ALLOW_PRIVATE()) return Promise.reject(new Error(PRIVATE_MSG));
  const mod = u.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = mod.get(u, {
      lookup: guardedLookup as never,
      timeout: TIMEOUT_MS,
      headers: { Accept: 'text/calendar, text/plain, */*', 'User-Agent': `${APP_NAME}/${APP_VERSION} (+${REPO_URL})` },
    }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        return resolve({ status, location: res.headers.location, body: '' });
      }
      const chunks: Buffer[] = [];
      let size = 0;
      res.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) req.destroy(new Error('Kalenderdatei ist zu groß'));
        else chunks.push(chunk);
      });
      res.on('end', () => resolve({ status, body: Buffer.concat(chunks).toString('utf8') }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung beim Kalender-Abruf')));
    req.on('error', reject);
  });
}

export async function fetchIcs(raw: string): Promise<string> {
  let u = normalizeFeedUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await get(u);
    if (res.location) { u = normalizeFeedUrl(new URL(res.location, u).toString()); continue; }
    if (res.status < 200 || res.status >= 300) throw new Error(`Kalender-Server antwortet mit HTTP ${res.status}`);
    if (!res.body.includes('BEGIN:VCALENDAR')) throw new Error('Das ist kein gültiger iCal-Feed');
    return res.body;
  }
  throw new Error('Zu viele Weiterleitungen');
}

// ---------- Cache pro Quelle, "stale-if-error" ----------

interface CacheEntry { at: number; url: string; data: ReturnType<typeof ical.parseICS> }
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<CacheEntry | undefined>>();

function setStatus(src: CalendarSourcePrivate, error: string | null) {
  const changed = src.lastError !== error;
  src.lastError = error;
  if (!error) src.lastSync = nowIso();
  save(...(changed ? (['calendars'] as const) : []));
}

async function load(src: CalendarSourcePrivate): Promise<CacheEntry | undefined> {
  const hit = cache.get(src.id);
  if (hit && hit.url === src.url && Date.now() - hit.at < TTL_MS) return hit;
  const running = inflight.get(src.id);
  if (running) return running;
  const p = (async () => {
    try {
      const data = ical.parseICS(await fetchIcs(src.url));
      const entry: CacheEntry = { at: Date.now(), url: src.url, data };
      cache.set(src.id, entry);
      setStatus(src, null);
      return entry;
    } catch (e) {
      const msg = (e as Error).message;
      console.warn(`[calendar] ${src.name}: ${msg}`);
      setStatus(src, msg);
      if (hit && hit.url === src.url) { hit.at = Date.now() - TTL_MS + 60_000; return hit; }
      return undefined;
    } finally {
      inflight.delete(src.id);
    }
  })();
  inflight.set(src.id, p);
  return p;
}

export const invalidate = (id: string) => cache.delete(id);

// ---------- Datums-Helfer ----------

const pad = (n: number) => String(n).padStart(2, '0');
const localKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function tzOffsetMinutes(utcMs: number): number {
  const part = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' })
    .formatToParts(new Date(utcMs)).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-]\d+)(?::(\d+))?/.exec(part);
  return m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] ?? 0) : 0;
}

function zonedDate(y: number, m: number, d: number, h: number, min: number): Date {
  const guess = Date.UTC(y, m, d, h, min);
  return new Date(guess - tzOffsetMinutes(guess) * 60_000);
}

const text = (v: unknown): string => (typeof v === 'string' ? v : (v as { val?: string } | undefined)?.val ?? '');

// ---------- Demo-Daten (bis echte Kalender verbunden sind) ----------

function demoEvents(from: Date, to: Date): CalendarEvent[] {
  const m = getDb().members.map((x) => x.id);
  const out: CalendarEvent[] = [];
  const [ty, tm, td] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date()).split('-').map(Number);
  // Montag dieser Woche als Bezug
  const dow = (new Date(Date.UTC(ty, tm - 1, td)).getUTCDay() + 6) % 7;
  const base = td - dow;
  const add = (day: number, h: number, min: number, dur: number, title: string, who: number | null, location?: string) => {
    const start = zonedDate(ty, tm - 1, base + day, h, min);
    const end = new Date(start.getTime() + dur * 60_000);
    if (end < from || start > to) return;
    out.push({ id: `demo-${day}-${h}${min}-${title}`, title, start: start.toISOString(), end: end.toISOString(), allDay: false,
      location, memberId: who === null ? null : m[who] ?? null, origin: 'demo', calendarId: 'cal-demo', calendarName: 'Demo' });
  };
  const allDay = (day: number, days: number, title: string, who: number | null) => {
    const s = new Date(Date.UTC(ty, tm - 1, base + day));
    const e = new Date(Date.UTC(ty, tm - 1, base + day + days));
    if (e < from || s > to) return;
    out.push({ id: `demo-ad-${day}-${title}`, title, start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10),
      allDay: true, memberId: who === null ? null : m[who] ?? null, origin: 'demo', calendarId: 'cal-demo', calendarName: 'Demo' });
  };
  for (let w = -14; w <= 21; w += 7) {
    add(w + 0, 6, 30, 150, '🩰 Ballett', 2, 'Tanzschule');
    add(w + 0, 10, 30, 105, '🦷 Zahnarzt', 1, 'Praxis Dr. Meyer');
    add(w + 0, 13, 0, 100, '✏️ Hausaufgaben', 2);
    add(w + 0, 17, 15, 105, 'Englisch-Nachhilfe', 2);
    add(w + 1, 7, 0, 240, '🧘 Yoga-Kurs', 1);
    add(w + 1, 14, 0, 150, '🥨 Bäckerei', 0);
    add(w + 2, 8, 0, 90, '⚽ Fußball', 2, 'Sportplatz');
    add(w + 2, 11, 0, 240, 'Projekt-Workshop', 0);
    add(w + 2, 17, 10, 110, '☕ Kaffee mit Anna', 1);
    add(w + 3, 5, 45, 75, '🏃 Joggen', 0);
    add(w + 3, 9, 0, 405, '👵 Oma besuchen', null);
    add(w + 4, 5, 30, 210, '📖 Lesen', 2);
    add(w + 4, 11, 0, 90, '🧹 Putzen', 0);
    add(w + 4, 15, 30, 150, 'Englisch-Nachhilfe', 2);
    add(w + 5, 10, 0, 120, '🛒 Wocheneinkauf', null);
    add(w + 6, 11, 0, 120, '🥐 Brunch mit Freunden', null, 'Café Sonne');
  }
  allDay(0, 1, '🎂 Geburtstag Lena', null);
  allDay(2, 1, 'Dienstreise', 1);
  allDay(4, 1, 'IKEA 🛋️', 2);
  allDay(9, 2, 'Kindergeburtstag', 2);
  return out;
}

// ---------- Oeffentliche API ----------

type SrcInfo = Pick<CalendarSourcePrivate, 'id' | 'name' | 'memberId'>;

/** Rein: iCal-Text -> Termine im Zeitraum (Wiederholungen aufgeloest). Gut testbar. */
export function eventsFromIcs(ics: string, src: SrcInfo, from: Date, to: Date): CalendarEvent[] {
  return feedEvents(src, { data: ical.parseICS(ics) }, from, to);
}

function feedEvents(src: SrcInfo, entry: Pick<CacheEntry, 'data'>, from: Date, to: Date): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const comp of Object.values(entry.data)) {
    if (!comp || comp.type !== 'VEVENT') continue;
    const ev = comp as VEvent;
    if (ev.status === 'CANCELLED') continue;
    const instances = ev.rrule
      ? ical.expandRecurringEvent(ev, { from, to, expandOngoing: true })
      : [{ start: ev.start, end: ev.end ?? ev.start, summary: ev.summary, event: ev, isFullDay: ev.datetype === 'date' }];
    for (const inst of instances) {
      const start = inst.start as Date;
      const isAllDay = Boolean(inst.isFullDay);
      let end = (inst.end as Date | undefined) ?? start;
      if (isAllDay && end <= start) end = new Date(start.getTime() + 86400_000);
      if (end < from || start > to) continue;
      const src2 = (inst.event ?? ev) as VEvent;
      events.push({
        id: `${src.id}:${ev.uid}:${start.getTime()}`,
        title: text(inst.summary ?? src2.summary) || '(ohne Titel)',
        start: isAllDay ? localKey(start) : start.toISOString(),
        end: isAllDay ? localKey(end) : end.toISOString(),
        allDay: isAllDay,
        location: text(src2.location) || undefined,
        memberId: src.memberId,
        origin: 'feed',
        calendarId: src.id,
        calendarName: src.name,
      });
    }
  }
  return events;
}

export async function getEvents(from: Date, to: Date): Promise<CalendarEvent[]> {
  const db = getDb();
  const sources = db.calendars.filter((c) => c.enabled);
  const feeds = await Promise.all(sources.map(async (src): Promise<CalendarEvent[]> => {
    if (src.provider === 'demo') return demoEvents(from, to).map((e) => (src.memberId ? { ...e, memberId: src.memberId } : e));
    const entry = await load(src);
    return entry ? feedEvents(src, entry, from, to) : [];
  }));
  const fromKey = localKey(from);
  const toKey = localKey(to);
  const local: CalendarEvent[] = db.events
    .filter((e) => (e.allDay ? e.end > fromKey && e.start <= toKey : Date.parse(e.end) >= +from && Date.parse(e.start) <= +to))
    .map((e) => ({
      id: e.id, title: e.title, start: e.start, end: e.end, allDay: e.allDay, location: e.location, notes: e.notes,
      memberId: e.memberId, origin: 'local', calendarId: null, calendarName: 'Familie',
    }));
  return [...feeds.flat(), ...local].sort((a, b) => a.start.localeCompare(b.start));
}

export async function testFeed(url: string): Promise<FeedTestResult> {
  try {
    const data = ical.parseICS(await fetchIcs(url));
    return { ok: true, events: Object.values(data).filter((c) => c?.type === 'VEVENT').length };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
