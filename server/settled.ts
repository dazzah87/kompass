// Welche Aufgaben sitzen schon (Vorschlag an die Eltern)? Regeln: shared/settled.ts, Grundlage ist das Sterne-Protokoll.
import { schoolFreeLocal } from '../shared/schoolFree.ts';
import { settledState, type Settled } from '../shared/settled.ts';
import { today } from './config.ts';
import { isFreeDay } from './holidays.ts';
import { kidIds } from './people.ts';
import { getDb } from './store.ts';

export function settledTodos(): Settled[] {
  const db = getDb();
  const kids = kidIds();
  // Feiertage je Tag nur einmal nachsehen (acht Wochen × Aufgaben)
  const seen = new Map<string, boolean>();
  const holiday = (day: string) => {
    if (!seen.has(day)) seen.set(day, isFreeDay(day));
    return seen.get(day)!;
  };
  return db.todos.flatMap((t) => {
    if (!t.memberId || !kids.has(t.memberId)) return [];
    const days = db.todoLog.filter((l) => l.todoId === t.id && l.memberId === t.memberId).map((l) => l.day);
    const created = today(Date.parse(t.createdAt));
    const since = t.starSince && t.starSince > created ? t.starSince : created;
    const s = settledState(t, days, since, today(), (d) => holiday(d) || schoolFreeLocal(db.events, d, t.memberId));
    return s ? [s] : [];
  });
}
