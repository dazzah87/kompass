// Sterne-Konto (Audit J8): einziger Ort, der die Sterne-Felder schreibt – Wochen-Log (todoLog), Gesamtzahl (starTotals),
// gefeierte Stufe (rankSeen) und Eingelöstes (redemptions). Routen rufen nur diese Operationen, Tests ohne HTTP.
import { starFor, starsFromTomorrow, weekStars } from '../shared/kidday.ts';
import { MAX_RANK_INDEX } from '../shared/ranks.ts';
import { spendable, type Redemption } from '../shared/rewards.ts';
import { routineDay } from '../shared/routines.ts';
import type { StarCount, Todo } from '../shared/types.ts';
import { addDay, mondayKey } from '../shared/zone.ts';
import { TZ, today } from './config.ts';
import { isKid } from './people.ts';
import { getDb } from './store.ts';

/** Sterne fuer „Mein Tag“ (Woche) und die Stufen (gesamt): erledigt = Eintrag fuer heute; wieder geoeffnet = Eintrag weg.
 *  Nur Kinder sammeln Sterne. Zweimal abhaken = ein Stern. „Ohne Stern weiterführen“ (t.noStar): kein Stern, zählt auch nicht zum Wochenziel. Aufgabe fuer alle: Stern an `by` (Kind in „Mein Tag“). Am Wand-iPad heute angelegt: erst ab morgen.
 *  `doneAt`: wann die Aufgabe zuletzt abgehakt wurde – beim Öffnen wird der Stern DIESES Abhakens zurückgenommen,
 *  auch von einem früheren Tag (sonst gäbe Öffnen + Abhaken an jedem neuen Tag einen weiteren Stern). */
export function logDone(t: Todo, done: boolean, by: string | null | undefined, doneAt: string | null) {
  if (t.list !== 'chores') return;
  const db = getDb();
  // Routine mit Uhrzeit: Stern für ihren Tag (Abendroutine nach Mitternacht zählt noch zum Vortag)
  const dayOf = (ms: number) => routineDay(t, db.settings.todos.routines, ms, TZ);
  const day = dayOf(Date.now());
  if (!done) {
    // auch bei noStar: ein Stern von vor dem Umschalten wird beim Öffnen zurückgenommen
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
  if (t.noStar || prev || !who || !isKid(who)) return;
  const onWall = db.users.find((u) => u.id === t.createdBy)?.role === 'display';
  if (starsFromTomorrow(today(Date.parse(t.createdAt)), onWall, today())) return;
  db.todoLog.push({ todoId: t.id, memberId: who.id, day });
  db.starTotals[who.id] = (db.starTotals[who.id] ?? 0) + 1;
}

/** Stand aller Personen: Woche (ab Montag), Vorwoche (Wochenziel), gesamt, gefeierte Stufe, noch einlösbar */
export function starCounts(): Record<string, StarCount> {
  const db = getDb();
  const from = mondayKey(today());
  const last = addDay(from, -7);
  return Object.fromEntries(
    db.members.map((m) => [
      m.id,
      {
        week: weekStars(db.todoLog, m.id, from),
        lastWeek: weekStars(db.todoLog, m.id, last, from),
        total: db.starTotals[m.id] ?? 0,
        seen: db.rankSeen[m.id] ?? -1,
        spendable: spendableFor(m.id),
      },
    ]),
  );
}

/** Noch einlösbare Sterne: alle gesammelten minus Eingelöstes */
export const spendableFor = (memberId: string) => spendable(getDb().starTotals[memberId] ?? 0, getDb().redemptions, memberId);

/** Beförderung gefeiert: nur höher, nie zurück. Ungültige Stufe ⇒ null. */
export function markSeen(memberId: string, index: number): number | null {
  if (!Number.isInteger(index) || index < 0 || index > MAX_RANK_INDEX) return null;
  const db = getDb();
  return (db.rankSeen[memberId] = Math.max(db.rankSeen[memberId] ?? -1, index));
}

/** Einlösen, wenn genug Sterne da sind – sonst false */
export function redeem(r: Redemption, cost: number): boolean {
  if (spendableFor(r.memberId) < cost) return false;
  getDb().redemptions.push(r);
  return true;
}

/** Eingelöstes zurücknehmen (Sterne kommen zurück) */
export function unredeem(id: string): void {
  getDb().redemptions = getDb().redemptions.filter((x) => x.id !== id);
}

/** Alles zu dieser Person aus dem Konto nehmen. `keep`: Person bleibt und beginnt bei 0 („Neu beginnen“), sonst gelöscht. */
export function clearStars(memberId: string, keep: boolean): void {
  const db = getDb();
  db.todoLog = db.todoLog.filter((l) => l.memberId !== memberId);
  db.redemptions = db.redemptions.filter((r) => r.memberId !== memberId);
  delete db.rankSeen[memberId];
  if (keep) db.starTotals[memberId] = 0;
  else delete db.starTotals[memberId];
}
