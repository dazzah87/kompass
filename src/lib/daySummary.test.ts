import { describe, expect, it } from 'vitest';
import type { CalendarEvent, Todo } from '../../shared/types';
import { daySummary } from './daySummary';

const at = (h: number, m = 0, day = 7) => new Date(2026, 11, day, h, m).toISOString(); // Mo 7.12.2026
const ev = (title: string, start: string, end: string, allDay = false, more: Partial<CalendarEvent> = {}) =>
  ({ id: title, title, start, end, allDay, memberIds: [], origin: 'local', ...more }) as unknown as CalendarEvent;
const todo = (title: string, done = false, more: Partial<Todo> = {}) =>
  ({ id: title, title, list: 'chores', memberId: null, done, doneAt: done ? at(8) : null, repeat: 'daily', remind: null, ...more }) as unknown as Todo;
const noon = new Date(2026, 11, 7, 12, 0);

describe('Karte „Heute“', () => {
  const list = [
    ev('Turnen', at(16), at(17)), ev('Zahnarzt', at(11, 30), at(12, 30)), ev('Frühstück', at(8), at(9)),
    ev('Elternabend', at(19), at(20)), ev('Kino', at(20, 30), at(22)), ev('Morgen', at(9, 0, 8), at(10, 0, 8)),
    ev('Geburtstag Oma', '2026-12-07', '2026-12-08', true),
  ];
  it('zählt, was heute noch kommt; zeigt Laufendes und die nächsten bis max', () => {
    const s = daySummary(list, null, noon, 3);
    expect(s.headline).toBe('Noch 3 Termine heute');
    expect(s.running.map((e) => e.title)).toEqual(['Zahnarzt']);
    expect(s.next.map((e) => e.title)).toEqual(['Turnen', 'Elternabend']);
    expect(s.more).toBe(1);
    expect(s.allDay).toEqual(['Geburtstag Oma']);
  });
  it('am Abend: nichts mehr bzw. gar keine Termine', () => {
    expect(daySummary(list, null, new Date(2026, 11, 7, 23)).headline).toBe('Heute steht nichts mehr an');
    expect(daySummary([], null, noon).headline).toBe('Heute keine Termine');
    expect(daySummary([ev('Spät', at(11), at(23))], null, noon).headline).toBe('Gerade der letzte Termin heute');
  });
  it('Aufgaben: nur die Liste „Aufgaben“ und nur, was heute dran ist; heute erledigte zählen mit', () => {
    const todos = [todo('Zähne'), todo('Bett machen', true), todo('Einkauf', false, { list: 'todo' }), todo('Müll', false, { repeat: 'weekly', remind: { time: '18:00', weekday: 3 } })];
    expect(daySummary([], todos, noon).chores).toEqual({ open: 1, total: 2 });
    expect(daySummary([], [], noon).chores).toBeNull();
    expect(daySummary([], null, noon).chores).toBeNull();
  });
  it('an Feiertagen fallen Schultags-Aufgaben weg', () => {
    const todos = [todo('Ranzen packen', false, { repeat: 'school' })];
    expect(daySummary([], todos, noon).chores).toEqual({ open: 1, total: 1 });
    const holiday = ev('Feiertag', '2026-12-07', '2026-12-08', true, { origin: 'holiday', calendarName: 'Gesetzlicher Feiertag' } as Partial<CalendarEvent>);
    expect(daySummary([holiday], todos, noon).chores).toBeNull();
  });
});
