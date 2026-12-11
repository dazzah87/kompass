import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings } from '../../shared/settings';
import { navItems } from './nav';

const views = (s = DEFAULT_SETTINGS, showSchool = true) => navItems(s, showSchool).map((i) => i.v);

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
