import { describe, expect, it } from 'vitest';
import type { Problem } from '../../shared/problems';
import { problemTab, splitProblems } from './problemTabs';

const p = (id: string, action: Problem['action']): Problem => ({ id, action, title: id, detail: '' });
const cal = p('cal', 'look'), acc = p('acc', 'reconnect'), backup = p('backup', 'data'), push = p('push', 'account'), sleep = p('sleep', 'sleep');

describe('splitProblems', () => {
  it('auf „Kalender“: Kalender-Hinweise hier ganz, keine Zeile zurück nach „Allgemein“', () => {
    expect(splitProblems([cal, acc], 'calendar')).toEqual({ here: [cal, acc], rest: [], restTab: 'general' });
  });
  it('übrige Hinweise eines Reiters führen direkt dorthin, gemischte nach „Allgemein“', () => {
    expect(splitProblems([cal], 'kids')).toMatchObject({ here: [], rest: [cal], restTab: 'calendar' });
    expect(splitProblems([cal, backup], 'calendar')).toMatchObject({ here: [cal], rest: [backup], restTab: 'admin' });
    expect(splitProblems([cal, push], 'kids').restTab).toBe('general');
    expect(splitProblems([sleep], 'kids').restTab).toBe('general');
  });
  it('Neu verbinden gehört zum Kalender', () => {
    expect(problemTab(acc)).toBe('calendar');
  });
});
