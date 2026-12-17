import { describe, expect, it } from 'vitest';
import { profileFeatures, SETUP_PROFILES } from './setupProfiles';

describe('Einrichtungs-Profile', () => {
  it('Nur Kalender: alles außer dem Kalender aus', () => {
    const { calendar, ...rest } = profileFeatures('calendar');
    expect(calendar).toBe(true);
    expect(Object.values(rest).every((v) => !v)).toBe(true);
  });
  it('Kleinkind: Aufgaben, Listen, Einkauf, Nummern – ohne Schule und Urlaub', () => {
    expect(profileFeatures('toddler')).toEqual({
      calendar: true,
      vacation: false,
      shopping: true,
      contacts: true,
      school: false,
      chores: true,
      lists: true,
      home: false,
    });
  });
  it('Schulkind: dazu Stundenplan und Urlaub', () => {
    expect(profileFeatures('school')).toMatchObject({ school: true, vacation: true, chores: true, home: false });
  });
  it('Wetter nie (keine Anfrage nach draußen ohne Zutun)', () => {
    for (const p of SETUP_PROFILES) expect(profileFeatures(p)).not.toHaveProperty('weather');
  });
});
