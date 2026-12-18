import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from '../../shared/settings';
import { navItems } from './nav';

// Entwurf Startseite steht immer ganz oben: hier nur, was darunter folgt
const views = (s = DEFAULT_SETTINGS, showSchool = true) =>
  navItems(s, showSchool)
    .map((i) => i.v)
    .filter((v) => v !== 'start');

it('Entwurf Startseite: ganz oben, vor dem Kalender', () => expect(navItems(DEFAULT_SETTINGS, true)[0]!.v).toBe('start'));

describe('Leiste: Stundenplan', () => {
  it('an (Standard): direkt unter Kalender', () => {
    expect(views()).toEqual(['calendar', 'school', 'chores', 'lists']);
  });
  it('abgeschaltet unter Funktionen: verschwindet, auch für Eltern', () => {
    expect(views(mergeSettings(DEFAULT_SETTINGS, { features: { school: false } }))).toEqual(['calendar', 'chores', 'lists']);
  });
  it('an, aber kein Plan und keine Eltern: nicht in der Leiste', () => {
    expect(views(DEFAULT_SETTINGS, false)).not.toContain('school');
  });
});

describe('Leiste: Aufgaben und Listen', () => {
  const off = (f: object) => views(mergeSettings(DEFAULT_SETTINGS, { features: f }));
  it('einzeln abschaltbar', () => {
    expect(off({ chores: false })).toEqual(['calendar', 'school', 'lists']);
    expect(off({ lists: false })).toEqual(['calendar', 'school', 'chores']);
  });
  it('alles aus: der Kalender bleibt immer', () => {
    expect(off({ chores: false, lists: false, school: false })).toEqual(['calendar']);
  });
});

describe('Leiste: eigene Reihenfolge', () => {
  it('folgt der Reihenfolge aus Funktionen, Kalender bleibt oben', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { navOrder: ['lists', 'home', 'chores', 'school'], features: { home: true } });
    expect(views(s)).toEqual(['calendar', 'lists', 'home', 'chores', 'school']);
  });
  it('„calendar“ in der Reihenfolge wird ignoriert – nie doppelt, nie woanders', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { navOrder: ['chores', 'calendar'] });
    expect(views(s)).toEqual(['calendar', 'chores', 'school', 'lists']);
  });
});

it('Kalender ausgeschaltet: fehlt in der Leiste, die Startseite bleibt', () =>
  expect(navItems(mergeSettings(DEFAULT_SETTINGS, { features: { calendar: false } }), true).map((i) => i.v)).toEqual([
    'start',
    'school',
    'chores',
    'lists',
  ]));
