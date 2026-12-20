// Startseite als „Tafel“ (iPad): reine Logik für Gruß, Tage der Vorschau, heutige Aufgaben und den Stand je Person.
import { addDays, startOfDay } from 'date-fns';
import { showsToday } from '../../shared/kidday';
import type { CalendarEvent, Todo } from '../../shared/types';
import { asBar } from './date';
import { dayRows, nextBusyDay, type DayRow } from './start';

/** Gruß nach Tageszeit (Stunde 0–23) */
export const greeting = (hour: number) => (hour < 5 ? 'Gute Nacht' : hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend');

export interface BoardDay {
  day: Date;
  rows: DayRow[];
  /** so viele Termine passen nicht mehr auf die Seite („und 2 weitere“) */
  more: number;
}

/** Schon vorbei (nur Termine mit Uhrzeit)? Dann steht er blasser da – und weicht zuerst, wenn der Platz knapp ist */
export const isPast = (e: CalendarEvent, now: Date) => !asBar(e) && Date.parse(e.end) <= now.getTime();

/** Mitte der Tafel ohne Scrollen: Heute und Morgen mit zusammen höchstens `budget` Zeilen, danach nur noch
 *  „Als Nächstes“ als Text. Morgen behält bis zu zwei Zeilen; ist heute zu voll, weichen zuerst vergangene Termine. */
export function boardPlan(
  events: CalendarEvent[],
  now: Date,
  budget = 8,
): { today: BoardDay; tomorrow: BoardDay; later: ReturnType<typeof nextBusyDay> } {
  const [d0, d1] = [startOfDay(now), addDays(startOfDay(now), 1)];
  const [all0, all1] = [dayRows(events, d0), dayRows(events, d1)];
  const room0 = Math.max(1, budget - Math.min(all1.length, 2));
  const drop = Math.max(0, all0.length - room0);
  // vergangene Termine weichen zuerst (die ältesten zuerst), sie zählen nicht als „weitere“
  const gone = new Set(all0.filter((r) => isPast(r.e, now)).slice(0, drop));
  const rows0 = all0.filter((r) => !gone.has(r)).slice(0, room0);
  const rows1 = all1.slice(0, Math.max(0, budget - rows0.length));
  return {
    today: { day: d0, rows: rows0, more: all0.length - gone.size - rows0.length },
    tomorrow: { day: d1, rows: rows1, more: all1.length - rows1.length },
    later: nextBusyDay(events, d1),
  };
}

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

/** Liste „Heute zu tun“ ohne Scrollen: nur Offenes, höchstens `max` Zeilen – der Rest als Zahlen darunter */
export function taskPlan<T extends Pick<Todo, 'done'>>(chores: T[], max = 5) {
  const open = chores.filter((t) => !t.done);
  return { rows: open.slice(0, max), more: Math.max(0, open.length - max), done: chores.length - open.length };
}
