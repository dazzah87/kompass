// Zeitraster (Tag/Woche): wo das Raster beim Öffnen beginnt.
// Etwa 2 Stunden vor „jetzt“ – aber nie mitten in einem Termin: läuft dort einer, beginnt das Raster mit ihm
// (nur so weit früher, dass die Jetzt-Linie noch auf den Bildschirm passt).
import { addDays, startOfDay } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';
import { longTimed } from './date';

/** Startstunde (ganze Stunde) für das Raster. spans = [Beginn, Ende] der sichtbaren Termine in Stunden (z. B. 9.5 = 9:30);
 *  shown = wie viele Stunden auf den Bildschirm passen. */
export function gridStartHour(nowHour: number, from: number, spans: readonly (readonly [number, number])[], shown = 5): number {
  const aim = Math.max(from, nowHour - 2);
  const floor = Math.min(aim, nowHour - shown + 1);
  let t = aim;
  for (let changed = true; changed;) {
    changed = false;
    for (const [s, e] of spans) {
      if (s < t && e > t && s >= floor) {
        t = s;
        changed = true;
      }
    }
  }
  return Math.max(from, Math.floor(t));
}

/** Uhrzeit auf der Wanduhr in Stunden (wie das Raster sie zeichnet) – nicht die seit Mitternacht vergangene Zeit,
 *  die an den Tagen der Zeitumstellung eine Stunde abweicht */
const wallHour = (d: Date) => d.getHours() + d.getMinutes() / 60;

/** Beginn/Ende (Stunden) aller Termine mit Uhrzeit an den gezeigten Tagen */
export function timedSpans(events: Pick<CalendarEvent, 'start' | 'end' | 'allDay'>[], days: Date[]): [number, number][] {
  const out: [number, number][] = [];
  for (const e of events) {
    if (e.allDay || longTimed(e)) continue; // stehen oben als Balken
    const s = new Date(e.start),
      t = new Date(e.end);
    for (const d of days) {
      const d0 = startOfDay(d).getTime(),
        d1 = addDays(startOfDay(d), 1).getTime();
      if (s.getTime() >= d1 || t.getTime() <= d0) continue;
      out.push([s.getTime() <= d0 ? 0 : wallHour(s), t.getTime() >= d1 ? 24 : wallHour(t)]);
    }
  }
  return out;
}

/** Platz über der ersten Stunde: ihre Zahl steht mittig auf der Linie und wäre sonst unter der Ganztags-Zeile halb verdeckt */
export const LABEL_ROOM_PX = 14;
/** Scroll-Position für Beginn `startHour` (ganze Stunde) – knapp darüber, damit die Stundenzahl ganz zu sehen ist */
export const gridScrollTop = (startHour: number, from: number, hourPx: number) => Math.max(0, (startHour - from) * hourPx - LABEL_ROOM_PX);

/** Wie viele Termine oben verborgen beginnen (ganz oder angeschnitten), wenn das Raster bei `scrollTop` steht */
export function hiddenAbove(spans: readonly (readonly [number, number])[], from: number, scrollTop: number, hourPx: number): number {
  const top = from + scrollTop / hourPx;
  return spans.filter(([s]) => s < top - 0.01).length;
}
