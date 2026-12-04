// „Mein Tag“ fürs Kind (rein): Bild zur Aufgabe, Tageszeit, Sterne der Woche.
import type { Todo } from './types.ts';
import { weekday } from './zone.ts';

/** Bekannte Alltagswoerter ⇒ Bild, falls der Titel nicht schon mit einem Emoji beginnt */
const ICONS: [RegExp, string][] = [
  [/wäsche/i, '🧺'], [/staubsaug|saugen|fegen/i, '🧹'], [/einkauf/i, '🛒'],
  [/zähne|zahn/i, '🦷'], [/schul|ranzen|tasche/i, '🎒'], [/bett/i, '🛏️'], [/anzieh|kleid|socken/i, '👕'],
  [/hausaufgab|lern|üben/i, '✏️'], [/aufräum|zimmer|spielzeug/i, '🧸'], [/händ|wasch/i, '🧼'], [/tisch|geschirr|spülmasch/i, '🍽️'],
  [/müll|abfall|tonne/i, '🗑️'], [/pflanz|blume|gieß/i, '🪴'], [/hund|katze|füttern|tier/i, '🐾'], [/lesen|buch/i, '📖'],
  [/dusch|bad|baden/i, '🛁'], [/frühstück|essen/i, '🥣'], [/schuh/i, '👟'], [/instrument|klavier|gitarre|üben/i, '🎵'],
];
const LEADING = /^(\p{Extended_Pictographic}(️|‍\p{Extended_Pictographic})*)\s*/u;

export function choreIcon(title: string): { icon: string; text: string } {
  const m = LEADING.exec(title);
  if (m?.[1]) return { icon: m[1], text: title.slice(m[0].length) || title };
  return { icon: ICONS.find(([re]) => re.test(title))?.[1] ?? '⭐', text: title };
}

export type Slot = 'Morgens' | 'Mittags' | 'Abends' | 'Heute';
export const SLOTS: Slot[] = ['Morgens', 'Mittags', 'Abends', 'Heute'];

/** Nach Erinnerungs-Uhrzeit sortieren; ohne Uhrzeit: „Heute“ */
export function slotOf(t: Pick<Todo, 'remind'>): Slot {
  const h = t.remind ? Number(t.remind.time.slice(0, 2)) : NaN;
  if (Number.isNaN(h)) return 'Heute';
  return h < 11 ? 'Morgens' : h < 16 ? 'Mittags' : 'Abends';
}

export interface DoneLog { todoId: string; memberId: string; day: string }

/** Sterne = erledigte Aufgaben seit Montag (je Aufgabe und Tag einer) */
export const weekStars = (log: DoneLog[], memberId: string, weekStart: string) =>
  log.filter((l) => l.memberId === memberId && l.day >= weekStart).length;

/** Gehoert die Aufgabe auf „Mein Tag“ (today = YYYY-MM-DD)? Heute erledigte bleiben sichtbar (Erfolg zeigen).
 *  woechentlich mit Wochentag: nur an dem Tag · monatlich mit Tag: nur an dem Tag · einmalig mit Datum: ab dem Datum ·
 *  ohne Erinnerungstag: wie bisher jeden Tag (bis erledigt). */
export function showsToday(t: Pick<Todo, 'repeat' | 'remind' | 'done' | 'doneAt'>, today: string, doneDay?: string | null): boolean {
  if (t.done && doneDay === today) return true;
  const r = t.remind;
  if (t.repeat === 'weekly' && r?.weekday) return weekday(today) === r.weekday;
  if (t.repeat === 'monthly' && r?.monthDay) return Number(today.slice(8)) === r.monthDay;
  if (t.repeat === 'none' && r?.date) return r.date <= today;
  return true;
}
