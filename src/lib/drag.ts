// Termin ziehen (rein): aus Fingerweg neue Zeiten berechnen, auf 15 Min. gerastert; Wischen erkennen.
import { addDays, addMinutes } from 'date-fns';
import type { CalendarEvent } from '../../shared/types';

export const SNAP_MIN = 15;
export const LONG_PRESS_MS = 450;

export type DragMode = 'move' | 'resize';

/** Minuten aus senkrechtem Weg, gerastert */
export const snapMinutes = (dy: number, hourPx: number, snap = SNAP_MIN) => {
  const m = Math.round(((dy / hourPx) * 60) / snap) * snap;
  return m === 0 ? 0 : m; // -0 vermeiden
};

/** Neue Zeiten: verschieben (Tage + Minuten) oder Dauer aendern (nur Ende, mind. eine Rasterstufe) */
export function dragResult(
  start: Date,
  end: Date,
  mode: DragMode,
  dy: number,
  dayDelta: number,
  hourPx: number,
): { start: Date; end: Date } {
  const m = snapMinutes(dy, hourPx);
  if (mode === 'resize') {
    const e = addMinutes(end, m);
    return { start, end: e > addMinutes(start, SNAP_MIN) ? e : addMinutes(start, SNAP_MIN) };
  }
  return { start: addMinutes(addDays(start, dayDelta), m), end: addMinutes(addDays(end, dayDelta), m) };
}

/** Wurde ueberhaupt etwas veraendert? */
export const changed = (a: { start: Date; end: Date }, b: { start: Date; end: Date }) => +a.start !== +b.start || +a.end !== +b.end;

/** Tagesspalte aus seitlichem Weg (nur innerhalb der sichtbaren Tage) */
export const dayDeltaFor = (dx: number, colWidth: number, col: number, cols: number) =>
  Math.max(-col, Math.min(cols - 1 - col, Math.round(dx / Math.max(colWidth, 1))));

/** Wischen: deutlich waagerecht, weit genug, nicht zu langsam. -1 = zurueck, 1 = weiter, 0 = nichts */
export function swipeDirection(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  if (Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy) || ms > 800) return 0;
  return dx < 0 ? 1 : -1;
}

/** Darf dieser Termin gezogen werden? Nur Eltern (am Wand-iPad verschieben Kinder sonst leicht aus Versehen –
 *  ändern geht dort weiter bewusst über das Formular). Einzeltermine; Online-Termine nicht aus Serien. */
export function canDrag(e: Pick<CalendarEvent, 'allDay' | 'local' | 'remote'>, canManage: boolean): boolean {
  if (!canManage || e.allDay) return false;
  if (e.local) return e.local.repeat === 'none';
  return Boolean(e.remote && !e.remote.recurring);
}
