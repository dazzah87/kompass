// Termin eines Anbieters ⇒ Kompass-Termin (Kennung, Serie, „Für wen?“, Kalendername).
import type { CalendarEvent, SyncAccount, SyncAccountPrivate } from '../../shared/types.ts';
import { chosenPeople } from '../../shared/eventPeople.ts';
import { getDb } from '../store.ts';
import type { RemoteEvent } from './adapter.ts';

/** Für wen die Termine eines Kontos sind, solange nichts anderes gewählt ist */
export const accountPeople = (acc: Pick<SyncAccount, 'memberId'>): string[] => (acc.memberId ? [acc.memberId] : []);

export function toCalendarEvent(acc: SyncAccountPrivate, calId: string, e: RemoteEvent): CalendarEvent {
  const cal = acc.calendars.find((c) => c.id === calId);
  const id = `${acc.id}:${e.id}`;
  // Kennung der Serie für „Für wen?“ – „~“ trennt sie sicher von Termin-Kennungen
  const series = e.seriesId ? `${acc.id}:~${e.seriesId}` : undefined;
  return {
    id,
    title: e.title,
    start: e.start,
    end: e.end,
    allDay: e.allDay,
    location: e.location,
    notes: e.notes,
    ...(e.reminders?.length ? { reminders: e.reminders } : {}),
    // „Für wen?“ in Kompass gewählt (shared/eventPeople.ts), sonst die Person des Kontos
    ...chosenPeople(getDb().eventPeople, id, accountPeople(acc), series),
    ...(series ? { series } : {}),
    origin: 'remote',
    calendarId: calId,
    calendarName: cal && cal.name !== 'Hauptkalender' ? `${acc.email} · ${cal.name}` : acc.email,
    remote: {
      accountId: acc.id,
      calendarId: calId,
      eventId: e.id,
      seriesId: e.seriesId,
      href: e.href,
      etag: e.etag,
      recurring: e.recurring,
    },
  };
}
