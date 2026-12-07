import { describe, expect, it } from 'vitest';
import { DEFAULT_ROUTINES, hhmm, MAX_ROUTINES, newRoutine, normalizeRoutines, routineDue, routineOf, routinesLater } from './routines';
import { slotOf } from './kidday';
import { DEFAULT_SETTINGS, mergeSettings, normalizeSettings } from './settings';

const R = DEFAULT_ROUTINES; // Morgenroutine ab 05:00, Abendroutine ab 18:00

describe('Routinen', () => {
  it('Abendroutine erscheint erst ab 18:00, Morgenroutine ab 05:00 – ohne Routine immer', () => {
    const evening = { routine: 'evening', done: false };
    expect(routineDue(evening, R, '17:59')).toBe(false);
    expect(routineDue(evening, R, '18:00')).toBe(true);
    expect(routineDue({ routine: 'morning', done: false }, R, '04:30')).toBe(false);
    expect(routineDue({ routine: 'morning', done: false }, R, '05:00')).toBe(true);
    expect(routineDue({ routine: null, done: false }, R, '00:00')).toBe(true);
    expect(routineDue({ done: false }, R, '00:00')).toBe(true);
  });

  it('Erledigtes bleibt sichtbar; Routine ohne Uhrzeit oder gelöschte Routine: immer', () => {
    expect(routineDue({ routine: 'evening', done: true }, R, '07:00')).toBe(true);
    expect(routineDue({ routine: 'x', done: false }, [{ id: 'x', name: 'Mittag', from: null }], '00:00')).toBe(true);
    expect(routineDue({ routine: 'weg', done: false }, R, '00:00')).toBe(true);
    expect(routineOf({ routine: 'weg' }, R)).toBeUndefined();
  });

  it('zählt, was später noch kommt', () => {
    const todos = [{ routine: 'evening', done: false }, { routine: 'evening', done: true }, { routine: 'evening', done: false }, { routine: 'morning', done: false }];
    expect(routinesLater(todos, R, '10:00')).toEqual([{ routine: R[1], count: 2 }]);
    expect(routinesLater(todos, R, '19:00')).toEqual([]);
  });

  it('prüft Eingaben: Name Pflicht, id eindeutig, Uhrzeit gültig, höchstens sechs', () => {
    expect(normalizeRoutines('x')).toBeUndefined();
    expect(normalizeRoutines([{ id: 'a', name: ' Mittag ', from: '25:00' }, { id: 'a', name: 'doppelt' }, { id: 'b', name: '' }, { id: 'B!', name: 'x' }, null]))
      .toEqual([{ id: 'a', name: 'Mittag', from: null }]);
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `r${i}`, name: `R${i}`, from: '07:30' }));
    expect(normalizeRoutines(many)).toHaveLength(MAX_ROUTINES);
    expect(newRoutine(R)).toEqual({ id: 'r3', name: 'Routine 3', from: null });
    expect(newRoutine([{ id: 'r1', name: 'A', from: null }])).toMatchObject({ id: 'r2' });
  });

  it('Einstellungen: Morgen- und Abendroutine als Start, ändern und alte Dateien behalten sie', () => {
    expect(DEFAULT_SETTINGS.todos.routines.map((r) => r.from)).toEqual(['05:00', '18:00']);
    expect(normalizeSettings({ todos: { keepDoneDays: 9 } }).todos.routines).toEqual(R);
    const s = mergeSettings(DEFAULT_SETTINGS, { todos: { routines: [{ id: 'morning', name: 'Früh', from: '06:15' }] } });
    expect(s.todos.routines).toEqual([{ id: 'morning', name: 'Früh', from: '06:15' }]);
    expect(mergeSettings(s, { todos: { kidDay: false } }).todos.routines).toEqual(s.todos.routines); // anderes ändern lässt sie in Ruhe
    expect(mergeSettings(s, { todos: { routines: [] } }).todos.routines).toEqual([]); // alle gelöscht
  });

  it('„Mein Tag“: ohne Erinnerung ordnet die Uhrzeit der Routine ein', () => {
    expect(slotOf({ remind: null, routine: 'morning' }, R)).toBe('Morgens');
    expect(slotOf({ remind: null, routine: 'evening' }, R)).toBe('Abends');
    expect(slotOf({ remind: { time: '12:00' }, routine: 'evening' }, R)).toBe('Mittags'); // Erinnerung geht vor
    expect(slotOf({ remind: null, routine: 'evening' })).toBe('Heute');
  });

  it('hhmm', () => {
    expect(hhmm(new Date(2026, 11, 7, 5, 3))).toBe('05:03');
  });
});
