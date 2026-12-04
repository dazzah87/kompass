// Wiederkehrende Aufgaben: erlaubte Rhythmen, Beschriftung und wann ein erledigter Eintrag wieder offen wird.
import { cyclic, type NonEmpty } from './arrays.ts';
import type { Repeat } from './types.ts';

export const TODO_REPEATS: NonEmpty<Repeat> = ['none', 'daily', 'weekly', 'monthly'];
export const TODO_REPEAT_LABEL: Record<Repeat, string> = { none: 'einmalig', daily: 'täglich', weekly: 'wöchentlich', monthly: 'monatlich' };
/** Kurzform fuer den Knopf beim Anlegen */
export const TODO_REPEAT_SHORT: Record<Repeat, string> = { none: '', daily: 'T', weekly: 'W', monthly: 'M' };

export const isTodoRepeat = (v: unknown): v is Repeat => TODO_REPEATS.includes(v as Repeat);
/** Knopf beim Anlegen: einmalig → täglich → wöchentlich → monatlich → einmalig */
export const nextTodoRepeat = (r: Repeat): Repeat => cyclic(TODO_REPEATS, TODO_REPEATS.indexOf(r) + 1);

/**
 * Wird eine erledigte Aufgabe wieder offen? (alle Angaben YYYY-MM-DD)
 * täglich: ab dem naechsten Tag · wöchentlich: ab Montag · monatlich: ab dem 1.
 */
export function reopens(repeat: Repeat, doneDay: string, today: string, weekStart: string): boolean {
  if (repeat === 'daily') return doneDay < today;
  if (repeat === 'weekly') return doneDay < weekStart;
  if (repeat === 'monthly') return doneDay < `${today.slice(0, 7)}-01`;
  return false;
}
