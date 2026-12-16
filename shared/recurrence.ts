// Wiederholte Termine (Serien) – reine Funktionen, gut testbar.
import { addDays, addMonths, addWeeks, addYears, differenceInCalendarDays, format, parseISO } from 'date-fns';
import type { EventRepeat, LocalEvent } from './types.ts';

export const REPEAT_LABEL: Record<EventRepeat, string> = {
  none: 'Nie',
  daily: 'Täglich',
  weekly: 'Wöchentlich',
  biweekly: 'Alle 2 Wochen',
  monthly: 'Monatlich',
  yearly: 'Jährlich',
};
export const REPEATS = Object.keys(REPEAT_LABEL) as EventRepeat[];

/** Liegt der Beginn (lokales Datum) in einem der Zeitraeume? Zeitraeume: YYYY-MM-DD, Ende inklusive.
 *  In fester Zone (Server): inRangesIn in shared/recurrenceZone.ts */
export function inRanges(start: string, ranges: { start: string; end: string }[]): boolean {
  const day = start.length === 10 ? start : format(parseISO(start), 'yyyy-MM-dd');
  return ranges.some((r) => r.start <= day && day <= r.end);
}

export const MAX_OCCURRENCES = 5000; // Schutz vor Endlosschleifen

function step(d: Date, repeat: EventRepeat, n: number): Date {
  switch (repeat) {
    case 'daily':
      return addDays(d, n);
    case 'weekly':
      return addWeeks(d, n);
    case 'biweekly':
      return addWeeks(d, 2 * n);
    case 'monthly':
      return addMonths(d, n); // 31. -> letzter Tag im kuerzeren Monat
    case 'yearly':
      return addYears(d, n);
    default:
      return d;
  }
}

const key = (d: Date) => format(d, 'yyyy-MM-dd');

/**
 * Alle Vorkommen eines Termins im Zeitraum [from, to]. Arbeitet in Ortszeit (Sommerzeit bleibt 18:00 = 18:00).
 * Ganztaegig: start/end als 'YYYY-MM-DD' (Ende exklusiv), sonst ISO-Zeitstempel.
 * Rechnet in der Zone des Prozesses bzw. Browsers; in fester Zone (Server): occurrencesIn in shared/recurrenceZone.ts.
 */
export function occurrences(
  ev: Pick<LocalEvent, 'start' | 'end' | 'allDay' | 'repeat' | 'repeatUntil' | 'skip'>,
  from: Date,
  to: Date,
): { start: string; end: string }[] {
  const s0 = parseISO(ev.start);
  const e0 = parseISO(ev.end);
  const days = differenceInCalendarDays(e0, s0);
  const ms = e0.getTime() - s0.getTime();
  const until = ev.repeatUntil ? addDays(parseISO(ev.repeatUntil), 1) : null; // inklusive bis Tagesende
  const skip = new Set(ev.skip);
  const out: { start: string; end: string }[] = [];
  const max = ev.repeat === 'none' ? 1 : MAX_OCCURRENCES;

  for (let i = 0; i < max; i++) {
    const s = step(s0, ev.repeat, i);
    if (s > to || (until && s >= until)) break;
    const e = ev.allDay ? addDays(s, days) : new Date(s.getTime() + ms);
    const overlaps = e > from || (e.getTime() === s.getTime() && s >= from); // Termine ohne Dauer zaehlen auch
    if (!overlaps) continue;
    if (skip.has(key(s))) continue;
    out.push(ev.allDay ? { start: key(s), end: key(e) } : { start: s.toISOString(), end: e.toISOString() });
  }
  return out;
}
