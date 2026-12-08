// Sterne beim Abhaken von Aufgaben eintragen oder zurücknehmen (Wochen-Log + Gesamtzahl je Kind).
import { starFor, starsFromTomorrow } from '../shared/kidday.ts';
import { routineDay } from '../shared/routines.ts';
import type { Todo } from '../shared/types.ts';
import { today } from './config.ts';
import { isKid } from './people.ts';
import { getDb } from './store.ts';

/** Sterne fuer „Mein Tag“ (Woche) und die Stufen (gesamt): erledigt = Eintrag fuer heute; wieder geoeffnet = Eintrag weg.
 *  Nur Kinder sammeln Sterne. Zweimal abhaken = ein Stern. Aufgabe fuer alle: Stern an `by` (Kind in „Mein Tag“). Am Wand-iPad heute angelegt: erst ab morgen.
 *  `doneAt`: wann die Aufgabe zuletzt abgehakt wurde – beim Öffnen wird der Stern DIESES Abhakens zurückgenommen,
 *  auch von einem früheren Tag (sonst gäbe Öffnen + Abhaken an jedem neuen Tag einen weiteren Stern). */
export function logDone(t: Todo, done: boolean, by: string | null | undefined, doneAt: string | null) {
  if (t.list !== 'chores') return;
  const db = getDb();
  // Routine mit Uhrzeit: Stern für ihren Tag (Abendroutine nach Mitternacht zählt noch zum Vortag)
  const dayOf = (ms: number) => routineDay(t, db.settings.todos.routines, ms, today);
  const day = dayOf(Date.now());
  if (!done) {
    const doneDay = doneAt ? dayOf(Date.parse(doneAt)) : day;
    const given = db.todoLog.find((l) => l.todoId === t.id && l.day === doneDay);
    if (!given) return;
    db.todoLog = db.todoLog.filter((l) => l !== given);
    db.starTotals[given.memberId] = Math.max(0, (db.starTotals[given.memberId] ?? 0) - 1);
    return;
  }
  const prev = db.todoLog.find((l) => l.todoId === t.id && l.day === day);
  const who = db.members.find((m) => m.id === starFor(t, by));
  // Sterne sammeln nur Kinder – Eltern-Aufgaben geben keine
  if (prev || !who || !isKid(who)) return;
  const onWall = db.users.find((u) => u.id === t.createdBy)?.role === 'display';
  if (starsFromTomorrow(today(Date.parse(t.createdAt)), onWall, today())) return;
  db.todoLog.push({ todoId: t.id, memberId: who.id, day });
  db.starTotals[who.id] = (db.starTotals[who.id] ?? 0) + 1;
}
