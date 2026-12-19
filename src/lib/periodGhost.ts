import type { CalView } from '../../shared/types';
import { headerLabel } from './date';

/** Unsichtbarer Platzhalter für ‹ Zeitraum › (Breite der breitesten möglichen Beschriftung dieser Ansicht):
 *  „Weiter“ bleibt beim Blättern an seinem Platz, ohne pauschal Luft neben den Pfeilen.
 *  Breiteste Form: alle Zahlen zweistellig aus „8“ (breiteste Ziffer), dazu der breiteste Monatsname –
 *  abgekürzt „März“, ausgeschrieben „September“ (gemessen in Nunito und in der Ersatzschrift).
 *  Tag: keiner (Wochentag × Monat, die Pfeile rücken dort mit). */
export function periodGhost(view: CalView, short: boolean, weekNo: boolean): string {
  if (view === 'day') return '';
  // kurz (Woche/2 Wochen): über den Monatswechsel ist die Form am längsten („30.3.–5.4.“ statt „16.–22.3.“)
  const widest =
    view === 'month' ? (short ? new Date(2026, 2, 16) : new Date(2026, 8, 14)) : short ? new Date(2026, 2, 30) : new Date(2026, 2, 16);
  return headerLabel(view, widest, short, weekNo).replace(/\d{4}/g, '####').replace(/\d+/g, '88').replace(/####/g, '8888');
}
