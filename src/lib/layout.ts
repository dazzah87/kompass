import { addDays, parseISO, startOfDay } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';
import { asBar, dayKey, dayRange } from './date';

/** `left`/`width`: Anteil der Tagesspalte (0–1); `over`: liegt ueber einem frueher beginnenden Termin. */
export interface Placed {
  e: CalendarEvent;
  top: number;
  height: number;
  lane: number;
  lanes: number;
  left: number;
  width: number;
  over: boolean;
  startMs: number;
  endMs: number;
}

/** Beginnt ein Termin mind. so viel spaeter, liegt er in voller Breite darueber statt daneben (Titel oben bleibt sichtbar). */
export const NEAR_MS = 45 * 60_000;

/**
 * Ordnet die Termine eines Tages im Zeitraster an – wie gaengige Kalender-Apps:
 *  - fast gleichzeitig beginnende Termine stehen nebeneinander (Spuren),
 *  - ein spaeter beginnender Termin legt sich in voller Breite ueber den laufenden (Rand trennt), statt ihn zu halbieren.
 * Nur der Bereich `fromHour`–`toHour` wird gezeigt; Termine ausserhalb werden an den Rand geklemmt.
 */
export function layoutDay(events: CalendarEvent[], day: Date, hourH: number, fromHour = 0, toHour = 24): Placed[] {
  const d0 = startOfDay(day);
  const ds = d0.getTime();
  const de = addDays(d0, 1).getTime();
  // Uhrzeit-Stunden seit Mitternacht (nicht vergangene Stunden): am Tag der Zeitumstellung stimmt sonst die Lage um 1 Std. nicht
  const wallH = (ms: number) => (ms - ds) / 3600_000 + (d0.getTimezoneOffset() - new Date(ms).getTimezoneOffset()) / 60;
  const items = events
    .filter((e) => !asBar(e))
    .map((e) => ({ e, s: Math.max(Date.parse(e.start), ds), en: Math.min(Date.parse(e.end), de) }))
    .filter((x) => x.s < de && (x.en > ds || x.s === x.en))
    .sort((a, b) => a.s - b.s || b.en - a.en)
    // kurze Termine brauchen Platz fuer Text
    .map((x) => ({ ...x, ve: Math.max(x.en, x.s + 30 * 60_000) }));

  // 1. Ebene: 1 + hoechste Stufe der frueher (≥ NEAR_MS) begonnenen, noch laufenden Termine
  const depth: number[] = [];
  items.forEach((x, i) => {
    let d = 0;
    items.slice(0, i).forEach((y, j) => {
      if (y.ve > x.s && x.s - y.s >= NEAR_MS) d = Math.max(d, (depth[j] ?? 0) + 1);
    });
    depth.push(d);
  });

  // 2. Spuren je Stufe: ueberlappende Termine derselben Stufe teilen sich die Breite
  const out: Placed[] = [];
  const state = new Map<number, { lanesEnd: number[]; cluster: Placed[]; end: number }>();
  const finish = (st: { lanesEnd: number[]; cluster: Placed[] }) => {
    st.cluster.forEach((p) => {
      p.lanes = st.lanesEnd.length;
    });
    st.cluster = [];
    st.lanesEnd = [];
  };
  items.forEach((x, i) => {
    const level = depth[i] ?? 0;
    const st = state.get(level) ?? { lanesEnd: [], cluster: [], end: -Infinity };
    state.set(level, st);
    if (x.s >= st.end) {
      finish(st);
      st.end = -Infinity;
    }
    let lane = st.lanesEnd.findIndex((end) => end <= x.s);
    if (lane < 0) {
      lane = st.lanesEnd.length;
      st.lanesEnd.push(x.ve);
    } else st.lanesEnd[lane] = x.ve;
    st.end = Math.max(st.end, x.ve);
    // In den sichtbaren Bereich klemmen (mind. 30 Min. hoch)
    const top = Math.min(Math.max(wallH(x.s), fromHour), toHour - 0.5);
    const bottom = Math.max(Math.min(wallH(x.en), toHour), top + 0.5);
    const p: Placed = {
      e: x.e,
      lane,
      lanes: 1,
      left: 0,
      width: 1,
      over: level > 0,
      startMs: x.s,
      endMs: x.en,
      top: (top - fromHour) * hourH,
      height: Math.max((bottom - top) * hourH, 24),
    };
    st.cluster.push(p);
    out.push(p);
  });
  state.forEach(finish);

  // 3. Lage in der Spalte; rechts freie Spuren derselben Stufe mitbenutzen (nicht unnoetig schmal)
  out.forEach((p, i) => {
    const laneW = 1 / p.lanes;
    const pe = Math.max(p.endMs, p.startMs + 30 * 60_000);
    const busy = (lane: number) =>
      out.some(
        (q, j) =>
          depth[j] === depth[i] &&
          q.lanes === p.lanes &&
          q.lane === lane &&
          q.startMs < pe &&
          Math.max(q.endMs, q.startMs + 30 * 60_000) > p.startMs,
      );
    let span = 1;
    while (p.lane + span < p.lanes && !busy(p.lane + span)) span++;
    p.left = p.lane * laneW;
    p.width = laneW * span;
  });
  return out;
}

/** Ganztaegige (und mind. 24 Std. lange) Termine als Balken ueber mehrere Spalten (Spalte 1-basiert). */
export function allDayBars(events: CalendarEvent[], days: Date[]) {
  const keys = days.map(dayKey);
  return events
    .filter(asBar)
    .map((e) => {
      const [from, to] = dayRange(e);
      const first = keys.findIndex((k) => k >= from && k < to);
      let last = -1;
      keys.forEach((k, i) => {
        if (k >= from && k < to) last = i;
      });
      return first < 0 ? null : { e, col: first + 1, span: last - first + 1 };
    })
    .filter((x): x is { e: CalendarEvent; col: number; span: number } => x !== null)
    .sort((a, b) => a.col - b.col || b.span - a.span);
}

export interface WeekBar {
  e: CalendarEvent;
  col: number;
  span: number;
  lane: number;
  cutStart: boolean;
  cutEnd: boolean;
}

/**
 * Monat/2 Wochen: mehrtaegige Ganztags-Termine (Ferien, Urlaub) und Termine mit Uhrzeit ab 24 Std. als durchgehender Balken pro Wochenzeile.
 * Spuren werden von oben vergeben; was nicht in `maxLanes` passt, bleibt als Eintrag in den Kacheln.
 * `cutStart`/`cutEnd`: der Termin geht vor bzw. nach dieser Woche weiter (Balken dort ohne Rundung).
 */
export function weekBars(events: CalendarEvent[], week: Date[], maxLanes = 3): { bars: WeekBar[]; lanes: number } {
  const keys = week.map(dayKey);
  const multi = events.filter((e) => {
    if (!asBar(e)) return false;
    const [from, to] = dayRange(e);
    return to > dayKey(addDays(parseISO(from), 1)) && keys.some((k) => k >= from && k < to);
  });
  const laneEnd: number[] = []; // letzte belegte Spalte je Spur
  const bars: WeekBar[] = [];
  for (const { e, col, span } of allDayBars(multi, week)) {
    let lane = laneEnd.findIndex((end) => end < col);
    if (lane < 0) lane = laneEnd.length;
    if (lane >= maxLanes) continue;
    laneEnd[lane] = col + span - 1;
    const [from, to] = dayRange(e);
    bars.push({ e, col, span, lane, cutStart: from < (keys[0] ?? ''), cutEnd: to > dayKey(addDays(week.at(-1) ?? new Date(), 1)) });
  }
  return { bars, lanes: laneEnd.length };
}

/**
 * Wie viele Eintraege passen in eine Monats-Kachel? `bottoms` = Unterkante jedes Eintrags (px, von oben),
 * `limit` = Hoehe der Kachel, `reserve` = Platz fuer den „+N“-Hinweis, falls nicht alle passen.
 */
export function fitCount(bottoms: number[], limit: number, reserve: number): number {
  const lastBottom = bottoms.at(-1);
  if (lastBottom === undefined || lastBottom <= limit) return bottoms.length;
  return bottoms.filter((b) => b <= limit - reserve).length;
}

/** Wie ein Termin im Zeitraster beschriftet wird: einzeilig mit Beginn und „…“ („short“) oder, sobald Uhrzeit und eine
 *  Titelzeile untereinander passen, einheitlich „von – bis“ in eigener Zeile ueber dem Titel („tall“).
 *  „snug“: dasselbe wie „tall“, nur enger gesetzt – so hat auch 1 Std. bei „Kompakt“ (36 px) die Uhrzeit über dem Titel. */
export function blockMode(height: number): 'short' | 'snug' | 'tall' {
  if (height < 35) return 'short';
  return height < 44 ? 'snug' : 'tall';
}
