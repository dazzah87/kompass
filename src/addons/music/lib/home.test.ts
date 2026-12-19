import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../../shared/settings';
import { homeCal, homeView, viewOff } from './home';

const now = new Date(2026, 11, 7, 9);
const old = new Date(2026, 9, 1);

describe('homeCal', () => {
  it('Logo: gewählte Ansicht bleibt, zurück auf heute', () => {
    expect(homeCal({ anchor: old, mode: 'week' }, now, true)).toEqual({ anchor: now, mode: 'week' });
    expect(homeCal({ anchor: old, mode: 'month' }, now, true)).toEqual({ anchor: now, mode: 'month' });
  });
  it('Logo ohne gewählte Ansicht: Startansicht', () => {
    expect(homeCal({ anchor: old, mode: null }, now, true)).toEqual({ anchor: now, mode: null });
  });
  it('Leerlauf: zurück zur eingestellten Startansicht', () => {
    expect(homeCal({ anchor: old, mode: 'week' }, now, false)).toEqual({ anchor: now, mode: null });
  });
});

describe('viewOff', () => {
  const f = { ...DEFAULT_SETTINGS.features, school: false, vacation: false, contacts: true };
  it('abgeschaltete Bereiche ⇒ umleiten', () => {
    expect(viewOff('school', f)).toBe(true);
    expect(viewOff('vacation', f)).toBe(true);
  });
  it('auch Musik, Aufgaben und Listen (sonst Titel „Musik“ über dem Kalender)', () => {
    const g = { ...DEFAULT_SETTINGS.features, home: false, chores: false, lists: false };
    expect(viewOff('home', g)).toBe(true);
    expect(viewOff('chores', g)).toBe(true);
    expect(viewOff('lists', g)).toBe(true);
    expect(viewOff('calendar', g)).toBe(false);
    expect(viewOff('settings', g)).toBe(false);
  });
  it('eingeschaltet, fest vorhanden oder Einstellungen noch nicht geladen ⇒ bleiben', () => {
    expect(viewOff('contacts', f)).toBe(false);
    expect(viewOff('chores', { ...f, chores: true })).toBe(false);
    expect(viewOff('vacation', undefined)).toBe(false);
  });
});

describe('Zurück: Startseite oder Kalender', () => {
  const f = DEFAULT_SETTINGS.features;
  it('nach Wahl, Kalender aus ⇒ immer Startseite', () => {
    expect(homeView(f, 'calendar')).toBe('calendar');
    expect(homeView(f, 'start')).toBe('start');
    expect(homeView({ ...f, calendar: false }, 'calendar')).toBe('start');
  });
  it('Kalender aus: alte Links auf den Kalender gelten als abgeschaltet', () => {
    expect(viewOff('calendar', { ...f, calendar: false })).toBe(true);
    expect(viewOff('calendar', f)).toBe(false);
  });
});
