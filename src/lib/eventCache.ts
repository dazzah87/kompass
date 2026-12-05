// Termine aus schon geladenen Zeiträumen zusammensetzen (rein): Ist eine Woche Teil eines geladenen Monats
// (oder des Vorrats für den Ausfall), steht sie sofort da – auch ohne Verbindung zum Kompass-Rechner.
import type { CalendarEvent } from '../../shared/types';

export interface Range { from: number; to: number; at: number; events: CalendarEvent[] }

/** Zeitpunkt (ms) – ganztägig: 'YYYY-MM-DD' als Ortszeit-Mitternacht, sonst ISO */
const ms = (v: string, allDay: boolean) => {
  if (!allDay) return Date.parse(v);
  const [y, m, d] = v.split('-').map(Number);
  return new Date(y!, m! - 1, d!).getTime();
};

/**
 * Termine für [from, to) aus geladenen Bereichen – nur wenn diese den Zeitraum lückenlos abdecken (sonst undefined,
 * damit nie eine unvollständige Woche wie vollständig aussieht). Doppelte (in mehreren Bereichen) zählen einmal,
 * der zuletzt geladene Stand gewinnt.
 */
export function coveredEvents(ranges: Range[], from: number, to: number): CalendarEvent[] | undefined {
  const over = ranges.filter((r) => r.from < to && r.to > from);
  let reach = from;
  for (const r of [...over].sort((a, b) => a.from - b.from)) {
    if (r.from > reach) break;
    reach = Math.max(reach, r.to);
  }
  if (reach < to) return undefined;
  const seen = new Set<string>();
  const out: CalendarEvent[] = [];
  for (const r of [...over].sort((a, b) => b.at - a.at)) {
    for (const e of r.events) {
      const k = `${e.id}|${e.start}`;
      if (seen.has(k)) continue;
      seen.add(k);
      if (ms(e.start, e.allDay) < to && ms(e.end, e.allDay) > from) out.push(e);
    }
  }
  return out.sort((a, b) => ms(a.start, a.allDay) - ms(b.start, b.allDay));
}
