import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb, initStore, maintainTodos, migrate } from './store';

describe('migrate', () => {
  it('hebt v1 auf v3 (Listen, Farben, Einstellungen, GMX raus)', () => {
    const db = migrate({
      version: 1,
      settings: { familyName: 'Alt', theme: 'wood', showSeconds: true },
      members: [{ id: 'a', name: 'Nutzer 1', color: '#4c8dff', emoji: '🧔' }],
      calendars: [{ id: 'g', provider: 'gmx', url: 'x' }, { id: 'o', provider: 'outlook', url: 'https://x', name: 'O', memberId: null, enabled: true }],
      todos: [{ id: 't', title: 'Müll', list: 'household', done: false }],
      meals: [],
    });
    expect(db.version).toBe(3);
    expect(db.todos[0].list).toBe('chores');
    expect(db.members[0].color).toBe('#b8d8f8');
    expect(db.calendars.map((c) => c.id)).toEqual(['o']);
    expect(db.calendars[0].account).toBe('');
    expect(db.settings.display.showSeconds).toBe(true);
    expect(db.users).toEqual([]);
  });
});

describe('maintainTodos', () => {
  beforeEach(() => { initStore(mkdtempSync(join(tmpdir(), 'pk-store-'))); });
  const todo = (id: string, repeat: 'none' | 'daily' | 'weekly', doneAt: string) =>
    ({ id, title: id, list: 'chores' as const, memberId: null, done: true, doneAt, repeat, createdAt: doneAt, createdBy: null });

  it('setzt tägliche/wöchentliche zurück und räumt alte Einmal-Aufgaben weg', () => {
    const now = new Date('2026-12-03T12:00:00Z'); // Donnerstag
    getDb().todos = [
      todo('daily-gestern', 'daily', '2026-12-02T10:00:00Z'),
      todo('daily-heute', 'daily', '2026-12-03T08:00:00Z'),
      todo('weekly-letzte-woche', 'weekly', '2026-11-28T10:00:00Z'),
      todo('weekly-montag', 'weekly', '2026-11-30T10:00:00Z'),
      todo('einmal-alt', 'none', '2026-11-20T10:00:00Z'),
      todo('einmal-neu', 'none', '2026-12-02T10:00:00Z'),
    ];
    maintainTodos(now);
    const state = Object.fromEntries(getDb().todos.map((t) => [t.id, t.done]));
    expect(state).toEqual({ 'daily-gestern': false, 'daily-heute': true, 'weekly-letzte-woche': false, 'weekly-montag': true, 'einmal-neu': true });
  });
});
