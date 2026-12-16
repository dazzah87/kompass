// Wiederkehrende Aufgaben: erlaubte Rhythmen, Beschriftung und wann ein erledigter Eintrag wieder offen wird.
import { cyclic, type NonEmpty } from './arrays.ts';
import type { Repeat, Todo } from './types.ts';
import { weekday } from './zone.ts';

export const TODO_REPEATS: NonEmpty<Repeat> = ['none', 'daily', 'school', 'weekly', 'monthly'];
export const TODO_REPEAT_LABEL: Record<Repeat, string> = {
  none: 'einmalig',
  daily: 'täglich',
  school: 'an Schultagen',
  weekly: 'wöchentlich',
  monthly: 'monatlich',
};
/** Kurzform fuer den Knopf beim Anlegen */
export const TODO_REPEAT_SHORT: Record<Repeat, string> = { none: '', daily: 'T', school: 'S', weekly: 'W', monthly: 'M' };

/** Knopf beim Anlegen: einmalig → täglich → an Schultagen → wöchentlich → monatlich → einmalig */
export const nextTodoRepeat = (r: Repeat): Repeat => cyclic(TODO_REPEATS, TODO_REPEATS.indexOf(r) + 1);

/**
 * Wird eine erledigte Aufgabe wieder offen? (alle Angaben YYYY-MM-DD)
 * täglich / an Schultagen: ab dem naechsten Tag · wöchentlich: ab Montag · monatlich: ab dem 1.
 */
export function reopens(repeat: Repeat, doneDay: string, today: string, weekStart: string): boolean {
  if (repeat === 'daily' || repeat === 'school') return doneDay < today;
  if (repeat === 'weekly') return doneDay < weekStart;
  if (repeat === 'monthly') return doneDay < `${today.slice(0, 7)}-01`;
  return false;
}

/** Ist der Tag (YYYY-MM-DD) ein Schultag? Mo–Fr und nicht frei (Feiertag/Schulferien – `free` prüft das).
 *  Ohne Ferien-Angaben (Feiertage/Schulferien in den Einstellungen aus) zählen nur die Wochenenden. */
export const isSchoolDay = (day: string, free: (day: string) => boolean = () => false) => weekday(day) <= 5 && !free(day);

type People = Pick<Todo, 'memberId' | 'alsoIds'>;

/** Für wen ist ein Eintrag? Leer = alle. memberId zuerst, danach die weiteren Personen (To-Do-Liste) */
export const todoPeople = (t: People): string[] => (t.memberId ? [t.memberId, ...(t.alsoIds ?? [])] : []);

/** Auswahl mehrerer Personen speichern: erste gültige als memberId, die übrigen (ohne Doppelte) als alsoIds */
export function peopleFields(ids: string[], known: (id: string) => boolean): People {
  const [first = null, ...rest] = [...new Set(ids.filter(known))];
  return rest.length ? { memberId: first, alsoIds: rest } : { memberId: first };
}

/** Person gelöscht: aus dem Eintrag nehmen; war sie die erste, rückt die nächste nach (sonst alle) */
export function withoutPerson(t: People, id: string): void {
  const next = peopleFields(
    todoPeople(t).filter((m) => m !== id),
    () => true,
  );
  t.memberId = next.memberId;
  if (next.alsoIds) t.alsoIds = next.alsoIds;
  else delete t.alsoIds;
}
