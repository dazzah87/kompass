// Kalender: iCal-Feeds lesen (mit Cache), eigene Termine/Serien aufloesen, alles zusammenfuehren.
import { safeLink } from '../shared/eventLink.ts';
import ical, { type VEvent } from 'node-ical';
import { calendarMembers } from '../shared/calendarMembers.ts';
import { mergeDuplicates } from '../shared/mergeEvents.ts';
import { inRanges, occurrences } from '../shared/recurrence.ts';
import type { CalendarEvent, CalendarSourcePrivate, FeedTestResult, LocalEvent } from '../shared/types.ts';
import { birthdayEvents } from './birthdays.ts';
import { demoEvents } from './demo.ts';
import { holidayEvents, holidayItems } from './holidays.ts';
import { remoteEvents } from './sync/service.ts';
import { fetchIcs } from './net.ts';
import { getDb, nowIso, save } from './store.ts';

const TTL_MS = 5 * 60 * 1000;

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

const pad = (n: number) => String(n).padStart(2, '0');
const localKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const text = (v: unknown): string => (typeof v === 'string' ? v : (v as { val?: string } | undefined)?.val ?? '');

// ---------- Oeffentliche API ----------

type SrcInfo = Pick<CalendarSourcePrivate, 'id' | 'name' | 'memberIds'> & Partial<Pick<CalendarSourcePrivate, 'memberId'>>;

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
        link: safeLink(text((src2 as { url?: unknown }).url)),
        memberIds: calendarMembers(src),
        origin: 'feed',
        calendarId: src.id,
        calendarName: src.name,
      });
    }
  }
  return events;
}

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
    const data = ical.parseICS(await fetchIcs(url));
    return { ok: true, events: Object.values(data).filter((c) => c?.type === 'VEVENT').length };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
