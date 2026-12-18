// Aufgaben-Pflege: wiederkehrende Aufgaben zurücksetzen, alte erledigte entfernen, Sterne-Protokoll kürzen.
// maintainTodoData ist rein (Datenstand + Zeitpunkt rein, „geändert?“ raus); maintainTodos wendet es auf den
// geladenen Stand an und speichert bei Änderung.
import { routineDayOffset, shiftedDay } from '../shared/routines.ts';
import { reopens } from '../shared/todos.ts';
import { localDay, mondayKey } from '../shared/zone.ts';
import { TZ } from './config.ts';
import type { Db } from './schema.ts';
import { getDb, save } from './store.ts';

const DAY_MS = 86400_000;
/** Sterne-Protokoll: Wochen-Sterne brauchen 5 Wochen, Stufen rechnen mit starTotals. Aber länger als erledigte
 *  Einmal-Aufgaben stehen bleiben (keepDoneDays bis 60): sonst nimmt Öffnen den Stern nicht zurück und
 *  erneutes Abhaken gibt einen zweiten. */
export const KEEP_LOG_DAYS = 61;

export function maintainTodoData(db: Pick<Db, 'todos' | 'todoLog' | 'settings'>, now: Date, tz = TZ): boolean {
  const day = (ms: number) => localDay(ms, tz);
  const today = day(+now);
  const weekStart = mondayKey(today);
  let changed = false;
  const routines = db.settings.todos.routines ?? [];
  for (const t of db.todos) {
    if (!t.done || !t.doneAt) continue;
    // Routine mit Uhrzeit: ihr Tag beginnt zu dieser Uhrzeit (Abendroutine 18:00) – sonst um Mitternacht
    const shift = routineDayOffset(t, routines);
    const rToday = shift ? shiftedDay(+now, shift, tz) : today;
    if (reopens(t.repeat, shiftedDay(Date.parse(t.doneAt), shift, tz), rToday, shift ? mondayKey(rToday) : weekStart)) {
      t.done = false;
      t.doneAt = null;
      changed = true;
    }
  }
  const cutoff = day(+now - db.settings.todos.keepDoneDays * DAY_MS);
  const before = db.todos.length;
  db.todos = db.todos.filter((t) => !(t.done && t.repeat === 'none' && t.doneAt && day(Date.parse(t.doneAt)) < cutoff));
  if (db.todos.length !== before) changed = true;
  const keepFrom = day(+now - KEEP_LOG_DAYS * DAY_MS);
  const logBefore = db.todoLog.length;
  db.todoLog = db.todoLog.filter((l) => l.day >= keepFrom);
  if (db.todoLog.length !== logBefore) changed = true;
  return changed;
}

/** Aufgaben im geladenen Datenstand pflegen und bei Änderung speichern. */
export function maintainTodos(now = new Date()) {
  if (maintainTodoData(getDb(), now)) save('todos');
}
