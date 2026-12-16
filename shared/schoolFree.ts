// „Schulfrei“ am eigenen Ganztags-Termin (krank, beweglicher Ferientag, Brückentag): Stundenplan und
// Aufgaben „an Schultagen“ setzen an diesen Tagen aus – nur für die Personen des Termins (keine Person = alle).
import { parseISO } from 'date-fns';
import { occurrences } from './recurrence.ts';
import type { CalendarEvent, LocalEvent } from './types.ts';

export type SchoolFreeLike = Pick<CalendarEvent, 'start' | 'end' | 'allDay' | 'memberIds'> & { local?: Pick<LocalEvent, 'schoolFree'> };

/** Betrifft der Termin die Person? memberId null = etwas „für alle“: dann nur Termine für die ganze Familie. */
const concerns = (memberIds: string[], memberId: string | null) =>
  memberIds.length === 0 || (memberId !== null && memberIds.includes(memberId));

/** Schulfrei-Termine an einem Tag (YYYY-MM-DD; Ganztags-Einträge, Ende ausschließlich) für die Person */
export const schoolFreeOn = <T extends SchoolFreeLike>(events: T[], day: string, memberId: string | null): T[] =>
  events.filter((e) => e.local?.schoolFree && e.allDay && concerns(e.memberIds, memberId) && e.start <= day && day < e.end);

/** Server: ist der Tag laut eigenen Terminen (inkl. Serien) für die Person schulfrei? */
export function schoolFreeLocal(events: LocalEvent[], day: string, memberId: string | null): boolean {
  const d = parseISO(day);
  return events.some(
    (e) => e.schoolFree && e.allDay && concerns(e.memberIds, memberId) && occurrences(e, d, d).some((o) => o.start <= day && day < o.end),
  );
}
