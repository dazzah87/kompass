// Aufgaben-Pflege: wiederkehrende Aufgaben zurücksetzen, alte erledigte entfernen, Sterne-Protokoll kürzen.
// Rein (Datenstand + Zeitpunkt rein, „geändert?“ raus) – Speichern übernimmt der Aufrufer.
import { reopens } from '../shared/todos.ts';
import { localDay, mondayKey } from '../shared/zone.ts';
import { TZ } from './config.ts';
import type { Db } from './schema.ts';

const DAY_MS = 86400_000;
/** Sterne-Protokoll: älter als 5 Wochen braucht niemand mehr (Wochen-Sterne, Stufen rechnen mit starTotals) */
export const KEEP_LOG_DAYS = 35;

export function maintainTodoData(db: Pick<Db, 'todos' | 'todoLog' | 'settings'>, now: Date, tz = TZ): boolean {
  const day = (ms: number) => localDay(ms, tz);
  const today = day(+now);
  const weekStart = mondayKey(today);
  let changed = false;
  for (const t of db.todos) {
    if (!t.done || !t.doneAt) continue;
    if (reopens(t.repeat, day(Date.parse(t.doneAt)), today, weekStart)) {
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
