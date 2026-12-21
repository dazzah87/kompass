// Startseite als „Tafel“ (iPad): reine Logik für Gruß, Tage der Vorschau, heutige Aufgaben und den Stand je Person.
import { addDays, startOfDay } from 'date-fns';
import { showsToday } from '../../shared/kidday';
import type { CalendarEvent, Todo } from '../../shared/types';
import { asBar } from './date';
import { dayRows, nextBusyDay, startsIn, type DayRow } from './start';

/** Gruß nach Tageszeit (Stunde 0–23) */
export const greeting = (hour: number) => (hour < 5 ? 'Gute Nacht' : hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend');

export interface BoardDay {
  day: Date;
  rows: DayRow[];
  /** so viele Termine passen nicht mehr auf die Seite („und 2 weitere“) */
  more: number;
  /** so viele Termine sind heute schon vorbei – sie stehen nicht mehr einzeln da */
  past: number;
}

/** Schon vorbei (nur Termine mit Uhrzeit)? Dann steht er nicht mehr in der Liste */
export const isPast = (e: CalendarEvent, now: Date) => !asBar(e) && Date.parse(e.end) <= now.getTime();

/** Mitte der Tafel ohne Scrollen: Heute (ohne Vergangenes) und Morgen mit zusammen höchstens `budget` Zeilen,
 *  danach nur noch „Als Nächstes“ als Text. Morgen behält bis zu zwei Zeilen. */
export function boardPlan(
  events: CalendarEvent[],
  now: Date,
  budget = 6,
): { today: BoardDay; tomorrow: BoardDay; later: ReturnType<typeof nextBusyDay> } {
  const [d0, d1] = [startOfDay(now), addDays(startOfDay(now), 1)];
  const [day0, all1] = [dayRows(events, d0), dayRows(events, d1)];
  const all0 = day0.filter((r) => !isPast(r.e, now));
  const rows0 = all0.slice(0, Math.max(1, budget - Math.min(all1.length, 2)));
  // zwei Zeilen „und … weitere“ kosten selbst Platz: dann bekommt Morgen eine Zeile weniger
  const tight = all0.length > rows0.length && all1.length > budget - rows0.length ? 1 : 0;
  const rows1 = all1.slice(0, Math.max(tight, budget - rows0.length - tight));
  return {
    today: { day: d0, rows: rows0, more: all0.length - rows0.length, past: day0.length - all0.length },
    tomorrow: { day: d1, rows: rows1, more: all1.length - rows1.length, past: 0 },
    later: nextBusyDay(events, d1),
  };
}

/** Der Termin, auf den es jetzt ankommt: der erste mit Uhrzeit in der Liste von heute – „läuft“ oder „in 40 Min“ */
export function nextUp(rows: DayRow[], now: Date): { id: string; text: string } | null {
  const r = rows.find((x) => !asBar(x.e));
  if (!r) return null;
  return { id: r.e.id, text: Date.parse(r.e.start) <= now.getTime() ? 'läuft' : startsIn(r.e.start, now) };
}

type Chore = Pick<Todo, 'list' | 'memberId' | 'repeat' | 'remind' | 'done' | 'doneAt' | 'createdAt' | 'routine'>;

/** Was heute dran ist (wie „Mein Tag“ und die Aufgaben-Spalten, für alle Personen): Offenes zuerst, Erledigtes von heute darunter.
 *  schoolDay: ist heute für diese Person Schule? due: Routine gerade in ihrem Zeitfenster (`routineDue`) – sonst ließe sich
 *  die Abendroutine schon morgens abhaken. family: Spalte „Alle“ an – sonst stehen Aufgaben ohne Person nirgends sonst. */
export function todayChores<T extends Chore>(
  todos: T[],
  today: string,
  dayOf: (iso: string) => string,
  o: { schoolDay: (memberId: string | null) => boolean; due: (t: T) => boolean; family: boolean },
): T[] {
  return todos
    .filter((t) => t.list === 'chores' && (o.family || t.memberId !== null) && o.due(t))
    .filter((t) => showsToday(t, today, t.doneAt ? dayOf(t.doneAt) : null, o.schoolDay(t.memberId)))
    .filter((t) => !t.done || (t.doneAt !== null && dayOf(t.doneAt) === today))
    .sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt));
}

/** Nächster Termin der Person heute, der noch nicht vorbei ist (mit Uhrzeit) */
export function nextFor(events: CalendarEvent[], memberId: string, now: Date): CalendarEvent | undefined {
  const end = addDays(startOfDay(now), 1).getTime();
  return events
    .filter((e) => !asBar(e) && e.memberIds.includes(memberId) && Date.parse(e.end) > now.getTime() && Date.parse(e.start) < end)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
}

/** Karte „Familie“ ohne Scrollen: je Person (Reihenfolge `ids`, `null` = Spalte „Alle“) ihre offenen Aufgaben von heute.
 *  `slots` Aufgaben-Zeilen passen hin (höchstens `max`); sie werden reihum verteilt, damit jede Person mit Offenem
 *  mindestens eine Zeile bekommt, bevor eine zweite zwei hat. Der Rest steht als Zahl darunter. */
export function familyPlan<T extends Pick<Todo, 'done' | 'memberId'>>(ids: (string | null)[], chores: T[], slots: number, max = 6) {
  const groups = ids.map((id) => {
    const mine = chores.filter((t) => t.memberId === id);
    const open = mine.filter((t) => !t.done);
    return { id, open, rows: [] as T[], done: mine.length - open.length, total: mine.length };
  });
  let free = Math.max(0, Math.min(max, slots));
  for (let round = 0; free > 0; round++) {
    const takers = groups.filter((g) => g.open.length > round);
    if (!takers.length) break;
    for (const g of takers.slice(0, free)) g.rows.push(g.open[round]!);
    free -= Math.min(free, takers.length);
  }
  const shown = groups.reduce((n, g) => n + g.rows.length, 0);
  const open = groups.reduce((n, g) => n + g.open.length, 0);
  return { groups, more: open - shown, done: groups.reduce((n, g) => n + g.done, 0) };
}
