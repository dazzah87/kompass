import { addDays, parseISO, startOfDay } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';
import { dayKey } from './date';

export interface Placed { e: CalendarEvent; top: number; height: number; lane: number; lanes: number; startMs: number; endMs: number }

/**
 * Ordnet die Termine eines Tages im Zeitraster an: ueberlappende nebeneinander (wie Kalender-Apps).
 * Nur der Bereich `fromHour`–`toHour` wird gezeigt; Termine ausserhalb werden an den Rand geklemmt.
 */
export function layoutDay(events: CalendarEvent[], day: Date, hourH: number, fromHour = 0, toHour = 24): Placed[] {
  const d0 = startOfDay(day);
  const ds = d0.getTime();
  const de = addDays(d0, 1).getTime();
  const vs = ds + fromHour * 3600_000;
  const ve = ds + toHour * 3600_000;
  const items = events
    .filter((e) => !e.allDay)
    .map((e) => ({ e, s: Math.max(Date.parse(e.start), ds), en: Math.min(Date.parse(e.end), de) }))
    .filter((x) => x.s < de && (x.en > ds || x.s === x.en))
    .sort((a, b) => a.s - b.s || b.en - a.en);

  const out: Placed[] = [];
  let cluster: Placed[] = [];
  let lanesEnd: number[] = [];
  let clusterEnd = -Infinity;
  const finish = () => { cluster.forEach((p) => { p.lanes = lanesEnd.length; }); cluster = []; lanesEnd = []; };

  for (const x of items) {
    const visualEnd = Math.max(x.en, x.s + 30 * 60_000); // kurze Termine brauchen Platz fuer Text
    if (x.s >= clusterEnd) { finish(); clusterEnd = -Infinity; }
    let lane = lanesEnd.findIndex((end) => end <= x.s);
    if (lane < 0) { lane = lanesEnd.length; lanesEnd.push(visualEnd); } else lanesEnd[lane] = visualEnd;
    clusterEnd = Math.max(clusterEnd, visualEnd);
    // In den sichtbaren Bereich klemmen (mind. 30 Min. hoch)
    const top = Math.min(Math.max(x.s, vs), ve - 30 * 60_000);
    const bottom = Math.max(Math.min(x.en, ve), top + 30 * 60_000);
    const p: Placed = {
      e: x.e, lane, lanes: 1, startMs: x.s, endMs: x.en,
      top: ((top - vs) / 3600_000) * hourH,
      height: Math.max(((bottom - top) / 3600_000) * hourH, 24),
    };
    cluster.push(p);
    out.push(p);
  }
  finish();
  return out;
}

/** Ganztaegige Termine als Balken ueber mehrere Spalten (Spalte 1-basiert). */
export function allDayBars(events: CalendarEvent[], days: Date[]) {
  const keys = days.map(dayKey);
  return events
    .filter((e) => e.allDay)
    .map((e) => {
      const first = keys.findIndex((k) => k >= e.start && k < e.end);
      let last = -1;
      keys.forEach((k, i) => { if (k >= e.start && k < e.end) last = i; });
      return first < 0 ? null : { e, col: first + 1, span: last - first + 1 };
    })
    .filter((x): x is { e: CalendarEvent; col: number; span: number } => x !== null)
    .sort((a, b) => a.col - b.col || b.span - a.span);
}

export interface WeekBar { e: CalendarEvent; col: number; span: number; lane: number; cutStart: boolean; cutEnd: boolean }

/**
 * Monat/2 Wochen: mehrtaegige Ganztags-Termine (Ferien, Urlaub) als durchgehender Balken pro Wochenzeile.
 * Spuren werden von oben vergeben; was nicht in `maxLanes` passt, bleibt als Eintrag in den Kacheln.
 * `cutStart`/`cutEnd`: der Termin geht vor bzw. nach dieser Woche weiter (Balken dort ohne Rundung).
 */
export function weekBars(events: CalendarEvent[], week: Date[], maxLanes = 3): { bars: WeekBar[]; lanes: number } {
  const keys = week.map(dayKey);
  const multi = events.filter((e) => e.allDay && e.end > dayKey(addDays(parseISO(e.start), 1)) && keys.some((k) => k >= e.start && k < e.end));
  const laneEnd: number[] = []; // letzte belegte Spalte je Spur
  const bars: WeekBar[] = [];
  for (const { e, col, span } of allDayBars(multi, week)) {
    let lane = laneEnd.findIndex((end) => end < col);
    if (lane < 0) lane = laneEnd.length;
    if (lane >= maxLanes) continue;
    laneEnd[lane] = col + span - 1;
    bars.push({ e, col, span, lane, cutStart: e.start < keys[0], cutEnd: e.end > dayKey(addDays(week[week.length - 1], 1)) });
  }
  return { bars, lanes: laneEnd.length };
}

/**
 * Wie viele Eintraege passen in eine Monats-Kachel? `bottoms` = Unterkante jedes Eintrags (px, von oben),
 * `limit` = Hoehe der Kachel, `reserve` = Platz fuer den „+N“-Hinweis, falls nicht alle passen.
 */
export function fitCount(bottoms: number[], limit: number, reserve: number): number {
  if (bottoms.length === 0 || bottoms[bottoms.length - 1] <= limit) return bottoms.length;
  return bottoms.filter((b) => b <= limit - reserve).length;
}
