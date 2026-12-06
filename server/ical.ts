// iCal lesen: Feed-Text → Termine im Zeitraum (Serien aufgeloest). Rein, ohne Speicher und Netz –
// genutzt von Kalender-Links (calendar.ts) und CalDAV (sync/caldav.ts).
import ical, { type VEvent } from 'node-ical';
import { calendarMembers } from '../shared/calendarMembers.ts';
import { safeLink } from '../shared/eventLink.ts';
import type { CalendarEvent, CalendarSourcePrivate } from '../shared/types.ts';

export type ParsedIcs = ReturnType<typeof ical.parseICS>;
export const parseIcs = (text: string): ParsedIcs => ical.parseICS(text);

const pad = (n: number) => String(n).padStart(2, '0');
const localKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const text = (v: unknown): string => (typeof v === 'string' ? v : (v as { val?: string } | undefined)?.val ?? '');

export type SrcInfo = Pick<CalendarSourcePrivate, 'id' | 'name' | 'memberIds'> & Partial<Pick<CalendarSourcePrivate, 'memberId'>>;

/** Rein: iCal-Text -> Termine im Zeitraum (Wiederholungen aufgeloest). Gut testbar. */
export function eventsFromIcs(ics: string, src: SrcInfo, from: Date, to: Date): CalendarEvent[] {
  return feedEvents(src, { data: parseIcs(ics) }, from, to);
}

/** Termine eines schon gelesenen Feeds im Zeitraum (Serien aufgeloest) */
export function feedEvents(src: SrcInfo, entry: { data: ParsedIcs }, from: Date, to: Date): CalendarEvent[] {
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
