// Kalender: alle Quellen zusammenfuehren (Links mit Cache, Sync, eigene Termine/Serien, Feiertage, Geburtstage).
// Lesen von iCal-Text: server/ical.ts
import { calendarMembers } from '../shared/calendarMembers.ts';
import { mergeDuplicates } from '../shared/mergeEvents.ts';
import { inRanges, occurrences } from '../shared/recurrence.ts';
import type { CalendarEvent, CalendarSourcePrivate, FeedTestResult, LocalEvent } from '../shared/types.ts';
import { birthdayEvents } from './birthdays.ts';
import { demoEvents } from './demo.ts';
import { holidayEvents, holidayItems } from './holidays.ts';
import { remoteEvents } from './sync/service.ts';
import { feedEvents, parseIcs, type ParsedIcs } from './ical.ts';
import { fetchIcs } from './net.ts';
import { getDb, nowIso, save, saveLater } from './store.ts';

const TTL_MS = 5 * 60 * 1000;

// ---------- Cache pro Quelle, "stale-if-error" ----------

interface CacheEntry { at: number; url: string; data: ParsedIcs }
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<CacheEntry | undefined>>();

function setStatus(src: CalendarSourcePrivate, error: string | null) {
  const changed = src.lastError !== error;
  src.lastError = error;
  if (!error) src.lastSync = nowIso();
  // Nur ein Wechsel (Fehler ⇄ ok) wird sofort gespeichert und gemeldet; die reine Uhrzeit „zuletzt geladen“ später
  if (changed) save('calendars'); else saveLater();
}

async function load(src: CalendarSourcePrivate): Promise<CacheEntry | undefined> {
  const hit = cache.get(src.id);
  if (hit && hit.url === src.url && Date.now() - hit.at < TTL_MS) return hit;
  const running = inflight.get(src.id);
  if (running) return running;
  const p = (async () => {
    try {
      const data = parseIcs(await fetchIcs(src.url));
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

/** Eigene Termine (inkl. Serien) als Vorkommen im Zeitraum */
/** Eigene Termine im Zeitraum; Serien mit „in den Ferien pausieren“ entfallen in `pauses` (Schulferien). */
export function localEvents(events: LocalEvent[], from: Date, to: Date, pauses: { start: string; end: string }[] = []): CalendarEvent[] {
  return events.flatMap((e) => occurrences(e, from, to)
    .filter((o) => !(e.pauseInHolidays && e.repeat !== 'none' && inRanges(o.start, pauses)))
    .map((o) => ({
    id: e.repeat === 'none' ? e.id : `${e.id}:${o.start}`,
    title: e.title, start: o.start, end: o.end, allDay: e.allDay, location: e.location, notes: e.notes,
    memberIds: e.memberIds, origin: 'local' as const, calendarId: null, calendarName: 'Familie', local: e,
  })));
}

export async function getEvents(from: Date, to: Date): Promise<CalendarEvent[]> {
  const db = getDb();
  const feeds = await Promise.all(db.calendars.filter((c) => c.enabled).map(async (src): Promise<CalendarEvent[]> => {
    if (src.provider === 'demo') return demoEvents(from, to).map((e) => (calendarMembers(src).length ? { ...e, memberIds: calendarMembers(src) } : e));
    const entry = await load(src);
    return entry ? feedEvents(src, entry, from, to) : [];
  }));
  const remote = await remoteEvents(from, to);
  const schoolHolidays = holidayItems(from, to).filter((i) => i.kind === 'school');
  // Derselbe Termin aus mehreren Kalendern nur einmal (z. B. Vereinskalender als Link und im Google-Kalender abonniert)
  return mergeDuplicates([...holidayEvents(from, to), ...birthdayEvents(from, to), ...remote, ...feeds.flat(), ...localEvents(db.events, from, to, schoolHolidays)]).sort((a, b) => a.start.localeCompare(b.start));
}

export async function testFeed(url: string): Promise<FeedTestResult> {
  try {
    const data = parseIcs(await fetchIcs(url));
    return { ok: true, events: Object.values(data).filter((c) => c?.type === 'VEVENT').length };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
