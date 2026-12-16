import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './settings';
import { kidDayOn, listOn } from './features';

const with_ = (f: Partial<typeof DEFAULT_SETTINGS.features>, kidDay = true) => ({
  ...DEFAULT_SETTINGS,
  features: { ...DEFAULT_SETTINGS.features, ...f },
  todos: { ...DEFAULT_SETTINGS.todos, kidDay },
});

describe('listOn', () => {
  it('Aufgaben und Listen sind anfangs an, Einkauf nur mit eigenem Schalter', () => {
    expect(listOn(DEFAULT_SETTINGS, 'chores')).toBe(true);
    expect(listOn(DEFAULT_SETTINGS, 'todo')).toBe(true);
    expect(listOn(DEFAULT_SETTINGS, 'shopping')).toBe(false);
    expect(listOn(with_({ shopping: true }), 'shopping')).toBe(true);
  });

  it('Aufgaben aus blendet nur Aufgaben aus', () => {
    const s = with_({ chores: false, shopping: true });
    expect(listOn(s, 'chores')).toBe(false);
    expect(listOn(s, 'todo')).toBe(true);
    expect(listOn(s, 'shopping')).toBe(true);
  });

  it('Listen aus blendet To-Do und Einkauf aus, auch wenn die Einkaufsliste an ist', () => {
    const s = with_({ lists: false, shopping: true });
    expect(listOn(s, 'todo')).toBe(false);
    expect(listOn(s, 'shopping')).toBe(false);
    expect(listOn(s, 'chores')).toBe(true);
  });
});

describe('kidDayOn', () => {
  it('braucht „Mein Tag“ und die Aufgaben', () => {
    expect(kidDayOn(with_({}))).toBe(true);
    expect(kidDayOn(with_({}, false))).toBe(false);
    expect(kidDayOn(with_({ chores: false }))).toBe(false);
  });
});
