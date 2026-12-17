import type { CalendarEvent } from '../../shared/types';
import { asBar, onDay } from './date';
import { allDayBars } from './layout';

export interface DayBar {
  e: CalendarEvent;
  col: number;
  span: number;
  lane: number;
}

/** Bis zu so vielen Zeilen stehen Ganztags-Termine (Woche/Tag) offen da; mehr ⇒ zugeklappt mit „+N“ je Tag. */
export const ALLDAY_LANES = 3;

/**
 * Ganztags-Zeile im Zeitraster: Balken in Zeilen (Spuren) packen – wie im Monat.
 * Passen nicht alle in `maxLanes`, bleiben die ersten `maxLanes - 1` Zeilen sichtbar und die letzte Zeile
 * zeigt je Tag „+N“ (wie viele dort verborgen sind) – nie ein halb abgeschnittener Balken.
 * `open`: alles zeigen (aufgeklappt). `more` = 1-basierte Spalte ⇒ Anzahl verborgener Termine.
 */
export function allDayRows(events: CalendarEvent[], days: Date[], maxLanes = ALLDAY_LANES, open = false) {
  const laneEnd: number[] = [];
  const all: DayBar[] = allDayBars(events, days).map(({ e, col, span }) => {
    let lane = laneEnd.findIndex((end) => end < col);
    if (lane < 0) lane = laneEnd.length;
    laneEnd[lane] = col + span - 1;
    return { e, col, span, lane };
  });
  const lanes = laneEnd.length;
  const overflow = lanes > maxLanes;
  if (!overflow || open) return { bars: all, more: [] as { col: number; count: number }[], lanes, overflow };
  const keep = maxLanes - 1;
  const more = days
    .map((_, i) => ({ col: i + 1, count: all.filter((b) => b.lane >= keep && b.col <= i + 1 && b.col + b.span > i + 1).length }))
    .filter((m) => m.count > 0);
  return { bars: all.filter((b) => b.lane < keep), more, lanes: maxLanes, overflow };
}

/** Tagesansicht: Ganztägiges und Mehrtägiges ab 24 Std. an diesem Tag – für die Leiste über „Jetzt & gleich“ */
export const allDayOn = (events: CalendarEvent[], day: Date) => events.filter((e) => asBar(e) && onDay(e, day));
