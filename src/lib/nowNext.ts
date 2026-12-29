// „Jetzt & gleich“ (rein): was gerade läuft und was heute noch kommt – neben der Tagesansicht am iPad/Rechner.
import type { CalendarEvent } from '../../shared/types';
import { longTimed } from './date';

type Ev = Pick<CalendarEvent, 'start' | 'end' | 'allDay'>;

const MIN = 60_000;

/** Läuft gerade (nur Termine mit Uhrzeit): Beginn erreicht, Ende noch nicht */
export const isRunning = (e: Ev, now: Date) => !e.allDay && Date.parse(e.start) <= +now && Date.parse(e.end) > +now;

/** Schon vorbei (nur Termine mit Uhrzeit): Ende erreicht – zum Abblenden in der iPhone-Liste wie im Raster */
export const isOver = (e: Ev, now: Date) => !e.allDay && Date.parse(e.end) <= +now;

/** Reihenfolge fürs Kürzen: Vorbeies ans Ende, sonst wie gehabt (heute zählt, was noch kommt) */
export const pastLast = <T extends Ev>(events: T[], now: Date): T[] => [
  ...events.filter((e) => !isOver(e, now)),
  ...events.filter((e) => isOver(e, now)),
];

/** Laufende Termine (mit Uhrzeit) und die nächsten bis Mitternacht, nach Beginn sortiert.
 *  Ganztägiges und Mehrtägiges ab 24 Std. stehen in der Leiste darüber (`allDayOn`), nicht hier. */
export function nowAndNext<T extends Ev>(events: T[], now: Date, max = 5): { running: T[]; next: T[] } {
  const t = now.getTime();
  const midnight = new Date(now).setHours(24, 0, 0, 0);
  const timed = events.filter((e) => !e.allDay && !longTimed(e)).sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const running = timed.filter((e) => isRunning(e, now));
  const next = timed.filter((e) => Date.parse(e.start) > t && Date.parse(e.start) < midnight).slice(0, max);
  return { running, next };
}

const span = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h === 0 ? `${m} Min.` : m === 0 ? `${h} Std.` : `${h} Std. ${m} Min.`;
};

/** „noch 25 Min.“ / „noch 1 Std. 20 Min.“ */
export const leftText = (e: Ev, now: Date) => `noch ${span(Math.max(1, Math.ceil((Date.parse(e.end) - now.getTime()) / MIN)))}`;

/** „in 5 Min.“ / „in 1 Std. 10 Min.“ – ab 3 Stunden auf halbe Stunden: „in 5½ Std.“ */
export function soonText(e: Ev, now: Date): string {
  const min = Math.max(1, Math.ceil((Date.parse(e.start) - now.getTime()) / MIN));
  if (min < 180) return `in ${span(min)}`;
  const halves = Math.floor(min / 30);
  return `in ${Math.floor(halves / 2)}${halves % 2 ? '½' : ''} Std.`;
}

/** Wie weit ein laufender Termin ist (0…1) – für den Balken */
export function progress(e: Ev, now: Date): number {
  const s = Date.parse(e.start);
  const len = Date.parse(e.end) - s;
  return len > 0 ? Math.min(1, Math.max(0, (now.getTime() - s) / len)) : 1;
}
