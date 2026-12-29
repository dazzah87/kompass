// Startseite als „Tafel“ (iPad): reine Logik für Gruß und die Tage der Vorschau.
import { addDays, startOfDay } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';
import { asBar, fmt } from './date';
import { dayRows, nextBusyDay, isSoon, startsIn, type DayRow } from './start';

/** Gruß nach Tageszeit (Stunde 0–23) */
export const greeting = (hour: number) => (hour < 5 ? 'Gute Nacht' : hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend');

export interface BoardDay {
  day: Date;
  rows: DayRow[];
  /** passen nicht mehr auf die Seite: stehen als „+2 18:00 Yoga · 19:00 Babysitter“ in einer Zeile */
  hidden: DayRow[];
  /** Ganztägiges und Mehrtägiges: kleine Schilder neben der Überschrift statt eigener Zeilen */
  bars: CalendarEvent[];
  /** so viele Termine sind heute schon vorbei – sie stehen nicht mehr einzeln da */
  past: number;
}

/** Schon vorbei (nur Termine mit Uhrzeit)? Dann steht er nicht mehr in der Liste */
export const isPast = (e: CalendarEvent, now: Date) => !asBar(e) && Date.parse(e.end) <= now.getTime();

/** Heute: läuft noch von gestern (Nachtdienst 22:00–06:00)? Steht nach Ganztägigem vor den Terminen, die heute beginnen */
function todayRows(events: CalendarEvent[], now: Date): DayRow[] {
  const from = startOfDay(now).getTime();
  const rows = dayRows(events, now);
  const night = events
    .filter((e) => !asBar(e) && Date.parse(e.start) < from && Date.parse(e.end) > now.getTime())
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map((e) => ({ label: fmt(new Date(e.start), 'HH:mm'), e }));
  const bars = rows.filter((r) => asBar(r.e));
  return [...bars, ...night, ...rows.slice(bars.length)];
}

/** So viele Termin-Zeilen passen bei dieser Fensterhöhe: 6 am Wand-iPad (748 px), je 56 px eine mehr oder weniger */
export const boardBudget = (height: number) => Math.min(10, Math.max(3, 6 + Math.floor((height - 724) / 56)));

/** Rechte Seite der Tafel ohne Scrollen: Heute (ohne Vergangenes) und Morgen mit zusammen höchstens `budget` Zeilen,
 *  danach nur noch „Danach“ als Text. Morgen behält bis zu zwei Zeilen. */
export function boardPlan(
  events: CalendarEvent[],
  now: Date,
  budget = 6,
): { today: BoardDay; tomorrow: BoardDay; later: ReturnType<typeof nextBusyDay> } {
  const [d0, d1] = [startOfDay(now), addDays(startOfDay(now), 1)];
  const [row0, row1] = [todayRows(events, now), dayRows(events, d1)];
  const bars = (rows: DayRow[]) => rows.filter((r) => asBar(r.e)).map((r) => r.e);
  const timed = (rows: DayRow[]) => rows.filter((r) => !asBar(r.e));
  const [day0, all1] = [timed(row0), timed(row1)];
  const all0 = day0.filter((r) => !isPast(r.e, now));
  const n0 = Math.min(all0.length, Math.max(1, budget - Math.min(all1.length, 2)));
  // zwei Zeilen „+2 …“ kosten selbst Platz: dann bekommt Morgen eine Zeile weniger
  const tight = all0.length > n0 && all1.length > budget - n0 ? 1 : 0;
  const n1 = Math.max(tight, budget - n0 - tight);
  const bars0 = bars(row0);
  // „Danach“ ist etwas Neues: was heute oder morgen schon läuft, zählt nicht noch einmal
  const shown = new Set([...row0, ...row1].map((r) => r.e));
  return {
    today: { day: d0, rows: all0.slice(0, n0), hidden: all0.slice(n0), bars: bars0, past: day0.length - all0.length },
    // Mehrtägiges steht schon neben „Heute“
    tomorrow: { day: d1, rows: all1.slice(0, n1), hidden: all1.slice(n1), bars: bars(row1).filter((e) => !bars0.includes(e)), past: 0 },
    later: nextBusyDay(
      events.filter((e) => !shown.has(e)),
      d1,
    ),
  };
}

/** Ab so vielen Zeichen wird ein Schild neben der Überschrift abgeschnitten */
const CHIP_CHARS = 22;
type Days = Pick<ReturnType<typeof boardPlan>, 'today' | 'tomorrow'>;
/** Ganztägiges in eigenen Zeilen statt als Schilder neben der Überschrift: wenn es dort nicht ganz lesbar wäre
 *  und genug Zeilen frei sind. Heute zuerst, was übrig bleibt, bekommt Morgen. */
export function barRows(p: Days, budget: number): { today: boolean; tomorrow: boolean } {
  const used = (d: BoardDay) => Math.max(1, d.rows.length) + (d.hidden.length ? 1 : 0);
  let free = budget - used(p.today) - used(p.tomorrow);
  const own = ({ bars }: BoardDay) => {
    const cut = bars.length > 1 || bars.some((e) => e.title.length > CHIP_CHARS);
    if (!cut || bars.length > free) return false;
    free -= bars.length;
    return true;
  };
  return { today: own(p.today), tomorrow: own(p.tomorrow) };
}

/** Wenig los: Termine größer setzen statt Fläche frei zu lassen – nur, wenn alles dasteht („+2 …“ kostet selbst Platz)
 *  und das Fenster nicht niedrig ist (iPad in Safari mit Leisten), sonst wird unten etwas abgeschnitten */
export const boardRoomy = (p: Days, height: number, barLines = 0) =>
  height >= 724 && !p.today.hidden.length && !p.tomorrow.hidden.length && p.today.rows.length + p.tomorrow.rows.length + barLines <= 4;

/** Hinweis an einem Termin: „läuft“ oder „in 40 Min“. soon: beginnt in der nächsten Stunde (Rot), sonst Petrol */
export interface Mark {
  id: string;
  text: string;
  soon: boolean;
}
export function markOf(e: CalendarEvent, now: Date): Mark {
  const wait = Date.parse(e.start) - now.getTime();
  return { id: e.id, text: wait <= 0 ? 'läuft' : startsIn(e.start, now), soon: isSoon(e.start, now) };
}
/** up: der laufende oder nächste Termin, steht groß da. then: läuft er schon, der nächste danach (Hinweis in seiner Zeile) */
export function nextUp(rows: DayRow[], now: Date): { up: Mark | null; then: Mark | null } {
  const up = rows[0] ? markOf(rows[0].e, now) : null;
  const next = up?.text === 'läuft' ? rows.find((r) => Date.parse(r.e.start) > now.getTime()) : undefined;
  return { up, then: next ? markOf(next.e, now) : null };
}
