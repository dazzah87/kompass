import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from './settings';
import { euro, goalHint, goalSay, goalState, parseAllowance, parseWeekGoals } from './weekGoal';

describe('Wochenziel', () => {
  it('prüft die Liste: ungültige Einträge fallen weg, Taschengeld auf Cent, 0 = ohne', () => {
    expect(
      parseWeekGoals({
        k1: { goal: 15, allowance: 5 },
        k2: { goal: 10, allowance: 2.499 },
        k3: { goal: 0, allowance: 1 },
        k4: { goal: 12, allowance: -1 },
        'a b': { goal: 5, allowance: null },
        k5: { goal: 3, allowance: 0 },
        k6: 'x',
      }),
    ).toEqual({ k1: { goal: 15, allowance: 5 }, k2: { goal: 10, allowance: 2.5 }, k5: { goal: 3, allowance: null } });
    expect(parseWeekGoals([])).toBeUndefined();
    expect(parseAllowance(501)).toBeUndefined();
    expect(parseAllowance(0.001)).toBeNull();
  });

  it('Stand: Rest, erreicht, Fortschritt höchstens 1', () => {
    expect(goalState(12, { goal: 15 })).toEqual({ done: 12, goal: 15, left: 3, reached: false, progress: 0.8 });
    expect(goalState(18, { goal: 15 })).toMatchObject({ left: 0, reached: true, progress: 1 });
  });

  it('Texte für Kind und Eltern', () => {
    expect(euro(5)).toBe('5 €');
    expect(euro(2.5)).toBe('2,50 €');
    expect(goalSay(goalState(1, { goal: 3 }), null)).toBe('Wochenziel: Du hast eine Aufgabe geschafft. Noch zwei Aufgaben.');
    expect(goalSay(goalState(3, { goal: 3 }), 5)).toContain('Taschengeld');
    expect(goalHint(4, 15, { goal: 15, allowance: 5 })).toBe('Diese Woche 4 von 15 · letzte Woche geschafft (5 €)');
    expect(goalHint(4, 9, { goal: 15, allowance: null })).toBe('Diese Woche 4 von 15 · letzte Woche 9 von 15');
  });

  it('Einstellungen: ganze Liste ersetzen, Unsinn behält die alte, Wand-iPad ohne PIN ändert nichts', () => {
    const a = mergeSettings(DEFAULT_SETTINGS, { todos: { weekGoals: { k1: { goal: 20, allowance: 3 } } } });
    expect(a.todos.weekGoals).toEqual({ k1: { goal: 20, allowance: 3 } });
    expect(mergeSettings(a, { todos: { weekGoals: 'x' } }).todos.weekGoals).toEqual(a.todos.weekGoals);
    expect(mergeSettings(a, { todos: { weekGoals: {} } }).todos.weekGoals).toEqual({});
    expect(mergeSettings(a, { todos: { weekGoals: {} } }, true).todos.weekGoals).toEqual(a.todos.weekGoals);
  });
});
