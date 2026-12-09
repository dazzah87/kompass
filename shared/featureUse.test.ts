import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './settings-types';
import { featureOfView, unusedFeatures } from './featureUse';

const on = { ...DEFAULT_SETTINGS.features, shopping: true, mealPlanner: true, school: true, contacts: true, vacation: true, weather: true };

describe('unusedFeatures', () => {
  it('blendet aus, was seit 28 Tagen niemand benutzt hat – nicht früher', () => {
    const use = { shopping: '2026-11-11', mealPlanner: '2026-11-12', school: '2026-12-01', contacts: '2026-10-01', vacation: '2026-11-11' };
    expect(unusedFeatures(on, use, '2026-12-09')).toEqual(['shopping', 'contacts', 'vacation']);
  });

  it('ohne Eintrag (gerade erst eingeschaltet, frisch aktualisiert) bleibt alles', () => {
    expect(unusedFeatures(on, {}, '2027-06-01')).toEqual([]);
  });

  it('nur Eingeschaltetes; Wetter nie; Gebrauchtes (Stundenplan in „Mein Tag“) bleibt', () => {
    const old = { shopping: '2026-01-01', school: '2026-01-01' };
    expect(unusedFeatures({ ...on, shopping: false }, old, '2026-12-09')).toEqual(['school']);
    expect(unusedFeatures(on, old, '2026-12-09', new Set(['school']))).toEqual(['shopping']);
  });

  it('zählt Kalendertage, auch über die Zeitumstellung', () => {
    expect(unusedFeatures(on, { vacation: '2026-10-01' }, '2026-10-28')).toEqual([]);
    expect(unusedFeatures(on, { vacation: '2026-10-01' }, '2026-10-29')).toEqual(['vacation']);
  });
});

describe('featureOfView', () => {
  it('ordnet Ansichten ihren Bereich zu', () => {
    expect(['meals', 'school', 'contacts', 'vacation', 'calendar', 'lists'].map(featureOfView)).toEqual(['mealPlanner', 'school', 'contacts', 'vacation', null, null]);
  });
});
