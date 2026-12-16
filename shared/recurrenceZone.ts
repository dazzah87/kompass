// Serien in einer festen Zeitzone (Server: TZ aus server/config.ts) statt in der des Prozesses.
// Eigene Datei, damit das Startpaket der App (nutzt nur shared/recurrence.ts) nicht wächst.
import { MAX_OCCURRENCES, occurrences } from './recurrence.ts';
import type { EventRepeat, LocalEvent } from './types.ts';
import { addDay, addMonth, localDay, msOfLocalDay, zonedMs } from './zone.ts';

type Ev = Pick<LocalEvent, 'start' | 'end' | 'allDay' | 'repeat' | 'repeatUntil' | 'skip'>;

/** Liegt der Beginn (Ortsdatum in tz) in einem der Zeitraeume? Zeitraeume: YYYY-MM-DD, Ende inklusive. */
export function inRangesIn(start: string, ranges: { start: string; end: string }[], tz: string): boolean {
  const day = start.length === 10 ? start : localDay(Date.parse(start), tz);
  return ranges.some((r) => r.start <= day && day <= r.end);
}

/** Ortsdatum + Schritt der Serie (Tage/Wochen/Monate/Jahre) */
function stepDay(day: string, repeat: EventRepeat, n: number): string {
  switch (repeat) {
    case 'daily':
      return addDay(day, n);
    case 'weekly':
      return addDay(day, 7 * n);
    case 'biweekly':
      return addDay(day, 14 * n);
    case 'monthly':
      return addMonth(day, n);
    case 'yearly':
      return addMonth(day, 12 * n); // 29.02. -> 28.02.
    default:
      return day;
  }
}

/** Alle Vorkommen im Zeitraum [from, to] in der Zone tz. Ganztägiges hängt an keiner Zone (reine Daten). */
export function occurrencesIn(ev: Ev, from: Date, to: Date, tz: string): { start: string; end: string }[] {
  return ev.allDay ? occurrences(ev, from, to) : zonedOccurrences(ev, +from, +to, tz);
}

/** Termin mit Uhrzeit in einer festen Zone: gleiche Ortszeit an jedem Serientag, auch über die Zeitumstellung */
function zonedOccurrences(ev: Pick<LocalEvent, 'start' | 'end' | 'repeat' | 'repeatUntil' | 'skip'>, from: number, to: number, tz: string) {
  const s0 = Date.parse(ev.start);
  const ms = Date.parse(ev.end) - s0;
  const day0 = localDay(s0, tz);
  const tod = msOfLocalDay(s0, tz);
  const until = ev.repeatUntil ? addDay(ev.repeatUntil.slice(0, 10), 1) : null; // inklusive bis Tagesende
  const skip = new Set(ev.skip);
  const out: { start: string; end: string }[] = [];
  const max = ev.repeat === 'none' ? 1 : MAX_OCCURRENCES;
  for (let i = 0; i < max; i++) {
    const day = stepDay(day0, ev.repeat, i);
    const s = i === 0 ? s0 : zonedMs(day, tod, tz);
    if (s > to || (until && day >= until)) break;
    const e = s + ms;
    if (!(e > from || (e === s && s >= from)) || skip.has(day)) continue; // Termine ohne Dauer zaehlen auch
    out.push({ start: new Date(s).toISOString(), end: new Date(e).toISOString() });
  }
  return out;
}
