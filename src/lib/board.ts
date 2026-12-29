// Startseite als „Tafel“ (iPad): reine Logik für Gruß und die Tage der Vorschau.
import { addDays, startOfDay } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';
import { asBar, fmt } from './date';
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

/** Kürzen, wenn nicht alles passt: zuerst weicht, was schon unter Heute steht (`known`), dann Ganztägiges – ein Termin mit
 *  Uhrzeit darf nicht unbemerkt fehlen. Die Reihenfolge bleibt. */
function cut(all: DayRow[], n: number, known: DayRow[] = []): DayRow[] {
  const seen = new Set(known.map((r) => r.e));
  const rank = (r: DayRow) => (seen.has(r.e) ? 2 : asBar(r.e) ? 1 : 0);
  const keep = new Set([...all].sort((a, b) => rank(a) - rank(b)).slice(0, n));
  return all.filter((r) => keep.has(r));
}

/** So viele Termin-Zeilen passen bei dieser Fensterhöhe: 6 am Wand-iPad (748 px), je 56 px (Zeile mit Abstand) eine mehr oder weniger */
export const boardBudget = (height: number) => Math.min(10, Math.max(3, 6 + Math.floor((height - 724) / 56)));

/** Mitte der Tafel ohne Scrollen: Heute (ohne Vergangenes) und Morgen mit zusammen höchstens `budget` Zeilen,
 *  danach nur noch „Als Nächstes“ als Text. Morgen behält bis zu zwei Zeilen. */
export function boardPlan(
  events: CalendarEvent[],
  now: Date,
  budget = 6,
): { today: BoardDay; tomorrow: BoardDay; later: ReturnType<typeof nextBusyDay> } {
  const [d0, d1] = [startOfDay(now), addDays(startOfDay(now), 1)];
  const [day0, all1] = [todayRows(events, now), dayRows(events, d1)];
  const all0 = day0.filter((r) => !isPast(r.e, now));
  const rows0 = cut(all0, Math.max(1, budget - Math.min(all1.length, 2)));
  // zwei Zeilen „und … weitere“ kosten selbst Platz: dann bekommt Morgen eine Zeile weniger
  const tight = all0.length > rows0.length && all1.length > budget - rows0.length ? 1 : 0;
  const rows1 = cut(all1, Math.max(tight, budget - rows0.length - tight), rows0);
  // „Als Nächstes“ ist etwas Neues: was heute oder morgen schon läuft, zählt nicht noch einmal
  const shown = new Set([...day0, ...all1].map((r) => r.e));
  return {
    today: { day: d0, rows: rows0, more: all0.length - rows0.length, past: day0.length - all0.length },
    tomorrow: { day: d1, rows: rows1, more: all1.length - rows1.length, past: 0 },
    later: nextBusyDay(
      events.filter((e) => !shown.has(e)),
      d1,
    ),
  };
}

/** Wenig los: Termine größer setzen statt Fläche frei zu lassen – nur, wenn alles dasteht („und … weitere“ kostet selbst Platz)
 *  und das Fenster nicht niedrig ist (iPad in Safari mit Leisten), sonst wird unten etwas abgeschnitten */
export const boardRoomy = (p: Pick<ReturnType<typeof boardPlan>, 'today' | 'tomorrow'>, height: number) =>
  height >= 724 && !p.today.more && !p.tomorrow.more && p.today.rows.length + p.tomorrow.rows.length <= 4;

/** Der Termin, auf den es jetzt ankommt: der erste mit Uhrzeit in der Liste von heute – „läuft“ oder „in 40 Min“ */
export function nextUp(rows: DayRow[], now: Date): { id: string; text: string } | null {
  const r = rows.find((x) => !asBar(x.e));
  if (!r) return null;
  return { id: r.e.id, text: Date.parse(r.e.start) <= now.getTime() ? 'läuft' : startsIn(r.e.start, now) };
}
