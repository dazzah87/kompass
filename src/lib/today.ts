// „Heute“ (rein): Tageszeit, um welchen Tag es geht, wo jede Person gerade ist und die Schlagzeile des Tages.
import type { CalendarEvent } from '../../shared/types';
import { addDays, startOfDay } from 'date-fns';
import { longTimed } from './date';

type Ev = Pick<CalendarEvent, 'start' | 'end' | 'allDay' | 'memberIds' | 'ride'>;

/** Morgens (bis 10 Uhr), tagsüber (bis 17 Uhr), abends */
export type Phase = 'morning' | 'day' | 'evening';
export const phaseOf = (now: Date): Phase => (now.getHours() < 10 ? 'morning' : now.getHours() < 17 ? 'day' : 'evening');

/** Abends geht es schon um morgen */
export function focusDay(now: Date): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (phaseOf(now) === 'evening') d.setDate(d.getDate() + 1);
  return d;
}

/** Termin betrifft die Person (Termine ohne Person gelten für alle) */
const concerns = (e: Ev, id: string) => e.memberIds.length === 0 || e.memberIds.includes(id);
const timed = (e: Ev) => !e.allDay && !longTimed(e);
/** Termin liegt (teilweise) an diesem Tag */
const onDay = (e: Ev, day: Date) => Date.parse(e.start) < +addDays(startOfDay(day), 1) && Date.parse(e.end) > +startOfDay(day);

export type Whereabouts<T> = { kind: 'busy'; e: T } | { kind: 'next'; e: T } | { kind: 'free' };

/** Wo ist die Person gerade: im laufenden Termin, als Nächstes (heute noch), sonst frei */
export function whereabouts<T extends Ev>(id: string, events: T[], now: Date): Whereabouts<T> {
  const t = now.getTime();
  const mine = events.filter((e) => timed(e) && concerns(e, id)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const busy = mine.find((e) => Date.parse(e.start) <= t && Date.parse(e.end) > t);
  if (busy) return { kind: 'busy', e: busy };
  const midnight = new Date(now).setHours(24, 0, 0, 0);
  const next = mine.find((e) => Date.parse(e.start) > t && Date.parse(e.start) < midnight);
  return next ? { kind: 'next', e: next } : { kind: 'free' };
}

/** Termine mit Uhrzeit an diesem Tag, nach Beginn */
export const timedOn = <T extends Ev>(events: T[], day: Date): T[] =>
  events.filter((e) => timed(e) && onDay(e, day)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

/** Was als Nächstes beginnt – mit allem, was bis 15 Min. danach ebenfalls beginnt (gleichzeitige Termine).
 *  `from`: ab wann (abends: Mitternacht des Tages, um den es geht) */
export function nextGroup<T extends Ev>(events: T[], day: Date, from: Date): T[] {
  const list = timedOn(events, day).filter((e) => Date.parse(e.start) >= +from);
  const first = list[0];
  if (!first) return [];
  const until = Date.parse(first.start) + 15 * 60_000;
  return list.filter((e) => Date.parse(e.start) <= until);
}

/** Tag einer Person: was gerade läuft, was als Nächstes kommt, was danach noch kommt */
export function personDay<T extends Ev>(id: string, events: T[], day: Date, now: Date): { running: T[]; next?: T; later: T[] } {
  const mine = timedOn(events, day).filter((e) => concerns(e, id));
  const running = mine.filter((e) => Date.parse(e.start) <= +now && Date.parse(e.end) > +now);
  const coming = mine.filter((e) => Date.parse(e.start) > +now);
  return { running, next: coming[0], later: coming.slice(1) };
}

/** Überlappende Termine einer Bahn auf Zeilen verteilen (erste freie Zeile): Zeile je Termin und Anzahl der Zeilen */
export function laneRows<T extends Pick<CalendarEvent, 'id' | 'start' | 'end'>>(list: T[]): { row: Map<string, number>; rows: number } {
  const ends: number[] = [];
  const row = new Map<string, number>();
  for (const e of [...list].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))) {
    const free = ends.findIndex((end) => end <= Date.parse(e.start));
    const r = free === -1 ? ends.length : free;
    ends[r] = Date.parse(e.end);
    row.set(e.id, r);
  }
  return { row, rows: Math.max(1, ends.length) };
}
