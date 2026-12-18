// Ersteinrichtung mit Profil (shared/setupProfiles.ts): passende Bereiche an, ohne/unbekanntes Profil die Standards
import { describe, expect, it } from 'vitest';
import { setupCode } from './auth.ts';
import { DEFAULT_SETTINGS } from '../shared/settings-types.ts';
import { getDb } from './store.ts';
import { ADMIN, testApp } from './test-utils';

const setup = (profile?: unknown) =>
  testApp().call('POST', '/auth/setup', { body: { setupCode, ...ADMIN, displayName: 'Admin', profile } });

describe('Ersteinrichtung mit Profil', () => {
  it('„Nur Kalender“ schaltet alle Bereiche aus, Wetter bleibt aus', async () => {
    expect((await setup('calendar')).status).toBe(200);
    expect(getDb().settings.features).toEqual({
      calendar: true,
      weather: false,
      vacation: false,
      shopping: false,
      contacts: false,
      school: false,
      chores: false,
      lists: false,
      home: false,
    });
  });
  it('„Schulkind“ schaltet Stundenplan, Urlaub, Aufgaben, Listen, Einkauf, Nummern an', async () => {
    expect((await setup('school')).status).toBe(200);
    expect(getDb().settings.features).toMatchObject({
      school: true,
      vacation: true,
      chores: true,
      lists: true,
      shopping: true,
      contacts: true,
      home: false,
      weather: false,
    });
  });
  it('ohne oder mit unbekanntem Profil: Standards', async () => {
    expect((await setup('quatsch')).status).toBe(200);
    expect(getDb().settings.features).toEqual(DEFAULT_SETTINGS.features);
    expect((await setup()).status).toBe(200);
    expect(getDb().settings.features).toEqual(DEFAULT_SETTINGS.features);
  });
});
