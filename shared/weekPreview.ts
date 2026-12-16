// Wochenvorschau am Sonntagabend (rein): wann sie faellig ist und was drinsteht.
import { concerns, MAX_CATCH_UP_MS, type PushMessage, type ReminderUser } from './reminders.ts';
import { WEEKDAYS } from './todoReminders.ts';
import type { CalendarEvent } from './types.ts';
import { addDay, localDay, weekday, zonedTime } from './zone.ts';

/** Liegt Sonntag `time` (HH:MM) in (from, to]? Dann der Montag der kommenden Woche, sonst null */
export function previewDue(from: number, to: number, tz: string, time = '18:00'): string | null {
  const start = Math.max(from, to - MAX_CATCH_UP_MS);
  for (const day of new Set([localDay(start, tz), localDay(to, tz)])) {
    if (weekday(day) !== 7) continue;
    const at = zonedTime(day, time, tz);
    if (at > start && at <= to) return addDay(day, 1);
  }
  return null;
}

/** Nachricht fuer eine Person: Anzahl + die ersten Termine der Woche ab `monday` */
export function weekPreview(
  events: CalendarEvent[],
  user: ReminderUser,
  monday: string,
  tz: string,
  kids?: ReadonlySet<string>,
): PushMessage {
  const from = zonedTime(monday, '00:00', tz);
  const to = zonedTime(addDay(monday, 7), '00:00', tz);
  const begin = (e: CalendarEvent) => (e.allDay ? zonedTime(e.start.slice(0, 10), '00:00', tz) : Date.parse(e.start));
  const list = events
    .filter((e) => e.origin !== 'holiday' && begin(e) >= from && begin(e) < to && concerns(e, user, kids))
    .sort((a, b) => begin(a) - begin(b));
  const time = (e: CalendarEvent) =>
    e.allDay
      ? ''
      : ` ${new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(Date.parse(e.start))}`;
  const line = (e: CalendarEvent) => `${WEEKDAYS[weekday(localDay(begin(e), tz)) - 1]}${time(e)} ${e.title}`;
  const shown = list.slice(0, 3).map(line);
  const body =
    list.length === 0
      ? 'Keine Termine – eine ruhige Woche.'
      : [`${list.length} ${list.length === 1 ? 'Termin' : 'Termine'}`, ...shown, list.length > 3 ? `+${list.length - 3} weitere` : '']
          .filter(Boolean)
          .join(' · ');
  return { title: `Deine Woche ab Mo, ${monday.slice(8)}.${monday.slice(5, 7)}.`, body, url: '/', tag: `woche-${monday}` };
}
