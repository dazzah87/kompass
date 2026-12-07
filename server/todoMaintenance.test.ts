import { describe, expect, it } from 'vitest';
import { seed } from './schema';
import { maintainTodoData } from './todoMaintenance';
import type { Todo } from '../shared/types';

const todo = (p: Partial<Todo>): Todo => ({ id: 't', title: 'Zähne putzen', list: 'chores', done: true, doneAt: null, repeat: 'daily', memberIds: [], createdAt: '2026-01-01T00:00:00Z', ...p } as Todo);

describe('Aufgaben-Pflege', () => {
  it('rechnet „heute“ in der Haushalts-Zeitzone, nicht in UTC', () => {
    const db = seed();
    // abgehakt am 6.12. um 23:30 Berliner Zeit (= 22:30 UTC); geprüft 00:10 am 7.12. in Berlin (= 23:10 UTC am 6.12.)
    db.todos = [todo({ doneAt: '2026-12-06T22:30:00Z' })];
    expect(maintainTodoData(db, new Date('2026-12-06T23:10:00Z'), 'Europe/Berlin')).toBe(true);
    expect(db.todos[0]!.done).toBe(false);
    // Gegenprobe: in New York ist es noch der 6.12. ⇒ bleibt erledigt
    db.todos = [todo({ doneAt: '2026-12-06T22:30:00Z' })];
    expect(maintainTodoData(db, new Date('2026-12-06T23:10:00Z'), 'America/New_York')).toBe(false);
    expect(db.todos[0]!.done).toBe(true);
  });

  it('wöchentliche Aufgaben öffnen sich am Montag (Ortszeit) wieder', () => {
    const db = seed();
    db.todos = [todo({ repeat: 'weekly', doneAt: '2026-12-05T10:00:00Z' })]; // Samstag
    expect(maintainTodoData(db, new Date('2026-12-06T12:00:00Z'), 'Europe/Berlin')).toBe(false); // Sonntag
    expect(maintainTodoData(db, new Date('2026-12-06T23:30:00Z'), 'Europe/Berlin')).toBe(true); // Montag 00:30 Berlin
  });

  it('kürzt das Sterne-Protokoll – aber erst nach den 60 Tagen, die erledigte Einmal-Aufgaben höchstens stehen bleiben', () => {
    const db = seed();
    db.todoLog = [{ todoId: 'a', memberId: 'm', day: '2026-10-01' }, { todoId: 'b', memberId: 'm', day: '2026-12-01' }, { todoId: 'c', memberId: 'm', day: '2026-10-10' }];
    expect(maintainTodoData(db, new Date('2026-12-06T12:00:00Z'))).toBe(true);
    // c (57 Tage alt) bleibt: sonst gäbe Öffnen + erneutes Abhaken dieser noch sichtbaren Aufgabe einen zweiten Stern
    expect(db.todoLog.map((l) => l.todoId)).toEqual(['b', 'c']);
  });
});
