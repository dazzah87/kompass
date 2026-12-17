// Startseite (rein): nächster Feiertag, Einträge eines Tages, Fahrplan (wo ist wer, Bahnen, Stundenbereich).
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

type Busy = Ev & Pick<CalendarEvent, 'memberIds'>;
const isTimed = (e: Ev) => !e.allDay && !longTimed(e);

/** Termine mit Uhrzeit an diesem Tag (ohne lange), nach Beginn */
export const timedOn = <T extends Ev>(events: T[], day: Date): T[] =>
  events.filter((e) => isTimed(e) && touches(e, day)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));

export type Whereabouts<T> = { kind: 'busy'; e: T } | { kind: 'next'; e: T } | { kind: 'free' };

/** Wo ist die Person gerade: im laufenden Termin, als Nächstes (heute noch), sonst frei. Nur Termine mit dieser Person. */
export function whereabouts<T extends Busy>(id: string, events: T[], now: Date): Whereabouts<T> {
  const t = +now;
  const mine = timedOn(events, now).filter((e) => e.memberIds.includes(id));
  const busy = mine.find((e) => Date.parse(e.start) <= t && Date.parse(e.end) > t);
  if (busy) return { kind: 'busy', e: busy };
  const next = mine.find((e) => Date.parse(e.start) > t);
  return next ? { kind: 'next', e: next } : { kind: 'free' };
}

/** Überlappende Termine einer Bahn auf Zeilen verteilen (erste freie Zeile): Zeile je Termin und Anzahl der Zeilen */
export function laneRows<T extends Ev>(list: T[]): { row: Map<string, number>; rows: number } {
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

/** Stundenbereich des Fahrplans: 7–21 Uhr, früher/später, wenn ein Termin des Tages es braucht (volle Stunden).
 *  Was vom Vortag herüberreicht (Nachtschicht), wird vorn abgeschnitten statt den Tag zu dehnen. */
export function hourSpan(timed: Ev[], day: Date): { from: number; to: number } {
  const s = +startOfDay(day);
  const hours = (iso: string) => Math.min(24, Math.max(0, (Date.parse(iso) - s) / 3_600_000));
  const from = Math.min(7, ...timed.filter((e) => Date.parse(e.start) >= s).map((e) => Math.floor(hours(e.start))));
  const to = Math.max(21, ...timed.map((e) => Math.ceil(hours(e.end))));
  return { from, to };
}
