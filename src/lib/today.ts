// Startseite (rein): nächster Feiertag, Einträge eines Tages in der Wochenübersicht, Stelle der „Jetzt“-Linie.
import { addDays, startOfDay } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';
import { longTimed } from './date';

type Ev = Pick<CalendarEvent, 'id' | 'start' | 'end' | 'allDay'>;

/** Liegt der Termin (teilweise) an diesem Tag? Ganztägig: Ende exklusiv ('YYYY-MM-DD'). */
const touches = (e: Ev, day: Date) => {
  const s = startOfDay(day);
  const next = addDays(s, 1);
  if (e.allDay) return Date.parse(`${e.start}T00:00`) < +next && Date.parse(`${e.end}T00:00`) > +s;
  return Date.parse(e.start) < +next && Date.parse(e.end) > +s;
};

/** Nächster gesetzlicher Feiertag ab heute (ohne Schulferien), Titel ohne Symbol davor */
export function nextHoliday<T extends Ev & Pick<CalendarEvent, 'title' | 'origin'>>(
  events: T[],
  now: Date,
): (T & { title: string }) | undefined {
  const today = startOfDay(now);
  const h = events
    .filter((e) => e.origin === 'holiday' && e.id.startsWith('hol-public-') && Date.parse(`${e.start}T00:00`) >= +today)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  return h && { ...h, title: h.title.replace(/^[^\p{L}\p{N}]+/u, '') };
}

/** Einträge eines Tages: oben Ganztägiges (auch lange Termine mit Uhrzeit), darunter die Termine nach Beginn */
export function dayItems<T extends Ev>(events: T[], day: Date): { banners: T[]; timed: T[] } {
  const on = events.filter((e) => touches(e, day));
  const bar = (e: T) => e.allDay || longTimed(e);
  return {
    banners: on.filter(bar),
    timed: on.filter((e) => !bar(e)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || Date.parse(a.end) - Date.parse(b.end)),
  };
}

/** Wo steht die „Jetzt“-Linie zwischen den Terminen des Tages: vor dem ersten, der noch nicht begonnen hat (-1 = keine, weil nicht heute) */
export function nowIndex(timed: Ev[], day: Date, now: Date): number {
  if (+startOfDay(day) !== +startOfDay(now)) return -1;
  const i = timed.findIndex((e) => Date.parse(e.start) > +now);
  return i === -1 ? timed.length : i;
}

/** Montag bis Sonntag der Woche von `d` */
export const weekOf = (d: Date): Date[] => {
  const mon = addDays(startOfDay(d), -((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
};
