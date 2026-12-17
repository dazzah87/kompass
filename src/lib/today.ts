// „Heute“ (rein): Tageszeit, um welchen Tag es geht, wo jede Person gerade ist und die Schlagzeile des Tages.
import type { CalendarEvent } from '../../shared/types';
import { addDays, startOfDay } from 'date-fns';
import { longTimed } from './date';

type Ev = Pick<CalendarEvent, 'start' | 'end' | 'allDay' | 'memberIds' | 'ride'>;

/** Morgens (bis 10 Uhr), tagsüber (bis 17 Uhr), abends */
export type Phase = 'morning' | 'day' | 'evening';
export const phaseOf = (now: Date): Phase => (now.getHours() < 10 ? 'morning' : now.getHours() < 17 ? 'day' : 'evening');

export const GREETING: Record<Phase, string> = { morning: 'Guten Morgen', day: 'Hallo', evening: 'Guten Abend' };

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

/** Bringen und Abholen an diesen Terminen (je eingetragene Fahrt eins) */
export const ridesIn = (events: Ev[]) => events.reduce((n, e) => n + (e.ride?.to ? 1 : 0) + (e.ride?.from ? 1 : 0), 0);

const WORDS = ['Kein', 'Ein', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'];
const word = (n: number) => WORDS[n] ?? String(n);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Schlagzeile: „Ein freier Tag“, „Ein Termin“, „Drei Termine, zwei Fahrten“ */
export function headline(events: Ev[], day: Date): string {
  const list = timedOn(events, day);
  if (list.length === 0) return 'Ein freier Tag';
  const head = list.length === 1 ? 'Ein Termin' : `${word(list.length)} Termine`;
  const rides = ridesIn(list);
  return rides === 0 ? head : `${head}, ${rides === 1 ? 'eine Fahrt' : `${lower(word(rides))} Fahrten`}`;
}

const clock = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Vorspann unter der Schlagzeile: erster und letzter Termin in einem Satz */
export function lead(list: Pick<CalendarEvent, 'start' | 'title'>[]): string {
  const first = list[0];
  const last = list[list.length - 1];
  if (!first || !last) return 'Im Kalender steht nichts mit Uhrzeit. Zeit für die Familie.';
  if (first === last) return `Um ${clock(first.start)} Uhr: ${first.title}. Sonst ist der Tag frei.`;
  return `Los geht es um ${clock(first.start)} Uhr mit ${first.title}, zuletzt steht um ${clock(last.start)} Uhr ${last.title} an.`;
}
