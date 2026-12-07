// Routinen (rein): Aufgaben-Gruppen wie „Morgenroutine“ und „Abendroutine“, optional erst ab einer Uhrzeit sichtbar.
import { cleanText } from './text.ts';
import type { Todo } from './todo-types.ts';

/** id = fest (Aufgaben verweisen darauf) · from = HH:MM, ab der die offenen Aufgaben des Tages erscheinen (null = immer) */
export interface Routine { id: string; name: string; from: string | null }

export const MAX_ROUTINES = 6;
export const DEFAULT_ROUTINES: Routine[] = [
  { id: 'morning', name: 'Morgenroutine', from: '05:00' },
  { id: 'evening', name: 'Abendroutine', from: '18:00' },
];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = /^[a-z0-9-]{1,40}$/;
export const isTime = (v: unknown): v is string => typeof v === 'string' && TIME.test(v);

/** Nur gültige Einträge übernehmen (Name Pflicht, id eindeutig, höchstens MAX_ROUTINES); kein Array ⇒ undefined */
export function normalizeRoutines(raw: unknown): Routine[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Routine[] = [];
  for (const r of raw as Partial<Routine>[]) {
    const name = cleanText(r?.name, 30);
    if (!r || typeof r.id !== 'string' || !ID.test(r.id) || !name || out.some((x) => x.id === r.id)) continue;
    out.push({ id: r.id, name, from: isTime(r.from) ? r.from : null });
    if (out.length === MAX_ROUTINES) break;
  }
  return out;
}

/** Routine einer Aufgabe – gelöschte oder unbekannte zählen als „keine“ */
export const routineOf = (t: Pick<Todo, 'routine'>, routines: Routine[]) =>
  t.routine ? routines.find((r) => r.id === t.routine) : undefined;

/** Schon dran? Offene Aufgaben einer Routine mit Uhrzeit erscheinen erst ab dieser Uhrzeit (time = HH:MM jetzt).
 *  Erledigte bleiben sichtbar (Erfolg zeigen); wiederkehrende werden um Mitternacht wieder offen und warten dann. */
export function routineDue(t: Pick<Todo, 'routine' | 'done'>, routines: Routine[], time: string): boolean {
  if (t.done) return true;
  const from = routineOf(t, routines)?.from;
  return !from || time >= from;
}

/** Noch nicht erschienene Aufgaben je Routine – für den Hinweis „Abendroutine ab 18:00 · 3“ */
export function routinesLater(todos: Pick<Todo, 'routine' | 'done'>[], routines: Routine[], time: string) {
  return routines
    .map((r) => ({ routine: r, count: todos.filter((t) => t.routine === r.id && !routineDue(t, routines, time)).length }))
    .filter((x) => x.count > 0);
}

/** Neue Routine: freie id, Name „Routine N“, ohne Uhrzeit */
export function newRoutine(routines: Routine[]): Routine {
  let n = routines.length + 1;
  while (routines.some((r) => r.id === `r${n}`)) n++;
  return { id: `r${n}`, name: `Routine ${n}`, from: null };
}

/** HH:MM aus einem Zeitpunkt (Ortszeit des Geräts) */
export const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
