// Startseite als „Tafel“ (iPad): reine Logik für Gruß, Tage der Vorschau, heutige Aufgaben und den Stand je Person.
import { addDays, startOfDay } from 'date-fns';
import { showsToday } from '../../shared/kidday';
import type { CalendarEvent, Todo } from '../../shared/types';
import { asBar } from './date';
import { dayRows, type DayRow } from './start';

/** Gruß nach Tageszeit (Stunde 0–23) */
export const greeting = (hour: number) => (hour < 5 ? 'Gute Nacht' : hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend');

export interface BoardDay {
  day: Date;
  /** „Heute“, „Morgen“ oder leer */
  tag: string;
  rows: DayRow[];
}

/** Die nächsten Tage: Heute und Morgen immer (auch leer), spätere Tage nur, wenn etwas ansteht */
export function boardDays(events: CalendarEvent[], now: Date, days = 7): BoardDay[] {
  const out: BoardDay[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(startOfDay(now), i);
    const rows = dayRows(events, day);
    if (i < 2 || rows.length) out.push({ day, tag: i === 0 ? 'Heute' : i === 1 ? 'Morgen' : '', rows });
  }
  return out;
}

/** Schon vorbei (nur Termine mit Uhrzeit)? Dann steht er blasser da */
export const isPast = (e: CalendarEvent, now: Date) => !asBar(e) && Date.parse(e.end) <= now.getTime();

type Chore = Pick<Todo, 'list' | 'memberId' | 'repeat' | 'remind' | 'done' | 'doneAt' | 'createdAt'>;

/** Was heute dran ist (wie „Mein Tag“, für alle Personen): Offenes zuerst, Erledigtes von heute darunter.
 *  schoolDay: ist heute für diese Person Schule? */
export function todayChores<T extends Chore>(
  todos: T[],
  today: string,
  dayOf: (iso: string) => string,
  schoolDay: (memberId: string | null) => boolean,
): T[] {
  return todos
    .filter((t) => t.list === 'chores' && showsToday(t, today, t.doneAt ? dayOf(t.doneAt) : null, schoolDay(t.memberId)))
    .filter((t) => !t.done || (t.doneAt !== null && dayOf(t.doneAt) === today))
    .sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt));
}

/** Stand einer Person: erledigt von wie vielen heute (0 bis 1 als Anteil; ohne Aufgaben 0) */
export function progressOf(list: Pick<Todo, 'memberId' | 'done'>[], memberId: string) {
  const mine = list.filter((t) => t.memberId === memberId);
  const done = mine.filter((t) => t.done).length;
  return { done, total: mine.length, part: mine.length ? done / mine.length : 0 };
}

/** Nächster Termin der Person heute, der noch nicht vorbei ist (mit Uhrzeit) */
export function nextFor(events: CalendarEvent[], memberId: string, now: Date): CalendarEvent | undefined {
  const end = addDays(startOfDay(now), 1).getTime();
  return events
    .filter((e) => !asBar(e) && e.memberIds.includes(memberId) && Date.parse(e.end) > now.getTime() && Date.parse(e.start) < end)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
}
