// Sanfte Übergänge im Kalender (rein): welche Bewegung passt zum Wechsel?
// Blättern ⇒ der neue Zeitraum gleitet aus der Richtung herein; Tag/Woche/Monat ⇒ hinein- bzw. herauszoomen.
import type { CalView } from '../../shared/types';

export type CalMotion = '' | 'from-right' | 'from-left' | 'zoom-in' | 'zoom-out';
/** Vom Feinen zum Groben */
const SCALE: CalView[] = ['day', 'week', '2week', 'month'];

/** start = erster Tag des angezeigten Zeitraums (YYYY-MM-DD) – gleicher Zeitraum ⇒ keine Bewegung (z. B. „Heute“ in dieser Woche) */
export function calMotion(prev: { mode: CalView; start: string }, next: { mode: CalView; start: string }): CalMotion {
  if (prev.mode !== next.mode) return SCALE.indexOf(next.mode) < SCALE.indexOf(prev.mode) ? 'zoom-in' : 'zoom-out';
  if (next.start === prev.start) return '';
  return next.start > prev.start ? 'from-right' : 'from-left';
}
