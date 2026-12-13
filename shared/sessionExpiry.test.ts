import { describe, expect, it } from 'vitest';
import { expiryMessage, expiryNoticeDue } from './sessionExpiry';
import { zonedTime } from './zone';

const TZ = 'Europe/Berlin';
const at = (day: string, hhmm: string) => zonedTime(day, hhmm, TZ);
const exp = new Date(at('2026-12-20', '10:00')).toISOString();

describe('Hinweis vor Ablauf der Anmeldung', () => {
  it('7 Tage vorher um 18 Uhr', () => {
    expect(expiryNoticeDue(exp, at('2026-12-13', '17:59'), at('2026-12-13', '18:00'), TZ)).toBe(7);
  });
  it('1 Tag vorher um 18 Uhr', () => {
    expect(expiryNoticeDue(exp, at('2026-12-19', '17:59'), at('2026-12-19', '18:00'), TZ)).toBe(1);
  });
  it('sonst nicht – auch nicht nach einer geklappten Prüfung um 18 Uhr (nur einmal)', () => {
    expect(expiryNoticeDue(exp, at('2026-12-13', '18:00'), at('2026-12-13', '18:01'), TZ)).toBeNull();
    expect(expiryNoticeDue(exp, at('2026-12-16', '17:59'), at('2026-12-16', '18:00'), TZ)).toBeNull();
  });
  it('verlängert (App geöffnet) ⇒ alter Termin zählt nicht mehr', () => {
    const later = new Date(at('2027-01-19', '10:00')).toISOString();
    expect(expiryNoticeDue(later, at('2026-12-13', '17:59'), at('2026-12-13', '18:00'), TZ)).toBeNull();
  });
  it('läuft vor 18 Uhr des Vortags-Termins ab ⇒ kein Hinweis nach dem Ablauf', () => {
    const early = new Date(at('2026-12-20', '17:00')).toISOString();
    // 1 Tag vorher = 19.12. 18:00, liegt vor dem Ablauf ⇒ kommt
    expect(expiryNoticeDue(early, at('2026-12-19', '17:59'), at('2026-12-19', '18:00'), TZ)).toBe(1);
    expect(expiryNoticeDue('kaputt', 0, Date.now(), TZ)).toBeNull();
  });
  it('Text: Datum bzw. „morgen“', () => {
    expect(expiryMessage(exp, at('2026-12-13', '18:00'), TZ).body).toMatch(/^Die Anmeldung auf diesem Gerät läuft am 20\.12\. ab/);
    expect(expiryMessage(exp, at('2026-12-19', '18:00'), TZ).body).toMatch(/läuft morgen ab/);
  });
});
