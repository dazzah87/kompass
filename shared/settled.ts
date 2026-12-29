// „Sitzt schon“ (rein): Wann ist eine Aufgabe Gewohnheit, und wie steht sie dann in der Liste von „Mein Tag“?
// Gewohnheiten entstehen im Mittel nach etwa zwei Monaten (Singh u. a. 2024, 10.3390/healthcare12232488; Erwachsene, sehr
// verschieden) – darum acht Wochen und nur ein Vorschlag an die Eltern, nie von selbst.
import { routineOf, type Routine } from './routines.ts';
import { isSchoolDay } from './todos.ts';
import type { Todo } from './types.ts';
import { addDay } from './zone.ts';

/** Acht volle Wochen bis gestern. Das Sterne-Protokoll reicht weiter zurück (KEEP_LOG_DAYS, server/todoMaintenance.ts) */
export const SETTLE_DAYS = 56;
/** „Fast immer“: so viel davon muss geschafft sein – ein paar Ausfälle (krank, verreist) gehören dazu */
export const SETTLE_SHARE = 0.85;

export interface Settled {
  todoId: string;
  memberId: string;
  /** an so vielen von `due` Tagen (bzw. Wochen) geschafft */
  done: number;
  due: number;
}

/** Sitzt die Aufgabe? doneDays = Tage mit Stern; since = Tag, ab dem geübt wird (angelegt oder zuletzt „Weiter üben“);
 *  free = Feiertag/Ferien/schulfrei. Nur tägliche, schultägliche und wöchentliche Aufgaben eines Kindes, die noch Sterne geben. */
export function settledState(
  t: Pick<Todo, 'id' | 'list' | 'memberId' | 'repeat' | 'noStar'>,
  doneDays: Iterable<string>,
  since: string,
  today: string,
  free: (day: string) => boolean,
): Settled | null {
  if (t.list !== 'chores' || !t.memberId || t.noStar) return null;
  if (t.repeat !== 'daily' && t.repeat !== 'school' && t.repeat !== 'weekly') return null;
  const from = addDay(today, -SETTLE_DAYS);
  if (since > from) return null;
  const days = Array.from({ length: SETTLE_DAYS }, (_, i) => addDay(from, i));
  const wanted = new Set(t.repeat === 'school' ? days.filter((d) => isSchoolDay(d, free)) : days);
  const due = t.repeat === 'weekly' ? SETTLE_DAYS / 7 : wanted.size;
  // Fast nur Ferien im Zeitraum: zu wenig gesehen, um von Gewohnheit zu sprechen
  if (t.repeat === 'school' && due < SETTLE_DAYS / 4) return null;
  const done = Math.min(due, [...new Set(doneDays)].filter((d) => wanted.has(d)).length);
  return done >= due * SETTLE_SHARE ? { todoId: t.id, memberId: t.memberId, done, due } : null;
}

/** „an 52 von 56 Tagen“ / „in 8 von 8 Wochen“ */
export const settledText = (s: Pick<Settled, 'done' | 'due'>, repeat: Todo['repeat']) =>
  repeat === 'weekly'
    ? `in ${s.done} von ${s.due} Wochen geschafft`
    : `an ${s.done} von ${s.due} ${repeat === 'school' ? 'Schultagen' : 'Tagen'} geschafft`;

/** Tipp auf eine ganze Routine: alle offenen abhaken. Sind alle erledigt, die von heute wieder öffnen – die Wochenaufgabe
 *  von Montag bleibt erledigt (ist nichts von heute, wie bei einer einzelnen Zeile alles). */
export function routineTap<T extends Pick<Todo, 'done' | 'doneAt'>>(todos: T[], isToday: (doneAt: string) => boolean): T[] {
  const open = todos.filter((t) => !t.done);
  if (open.length) return open;
  const fresh = todos.filter((t) => t.doneAt && isToday(t.doneAt));
  return fresh.length ? fresh : todos;
}

type RowTodo = Pick<Todo, 'id' | 'memberId' | 'routine' | 'noStar'>;
export interface SettledRow<T> {
  /** Ganze Routine als eine Zeile; null = einzelne Aufgabe */
  routine: Routine | null;
  todos: T[];
}

/** Zeilen unter „Sitzt schon“: Sitzen alle eigenen Aufgaben einer Routine (mindestens zwei), wird daraus eine Zeile.
 *  Aufgaben „für alle“ bleiben einzeln – sie gehören nicht nur diesem Kind. */
export function settledRows<T extends RowTodo>(todos: T[], routines: Routine[]): SettledRow<T>[] {
  const own = (r: Routine) => todos.filter((t) => t.memberId !== null && routineOf(t, routines)?.id === r.id);
  const whole = routines.filter((r) => own(r).length > 1 && own(r).every((t) => t.noStar));
  const rows: SettledRow<T>[] = [];
  for (const t of todos) {
    if (!t.noStar) continue;
    const routine = t.memberId === null ? undefined : whole.find((r) => r.id === t.routine);
    if (!routine) rows.push({ routine: null, todos: [t] });
    else if (!rows.some((x) => x.routine?.id === routine.id)) rows.push({ routine, todos: own(routine) });
  }
  return rows;
}
