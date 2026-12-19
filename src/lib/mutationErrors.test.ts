import { describe, expect, it } from 'vitest';
import { ApiError } from '../apiClient';
import { errMsg, mutationErrorText } from './mutationErrors';

describe('mutationErrorText', () => {
  it('meldet Fehler des Servers mit seiner Meldung', () => {
    expect(mutationErrorText(new ApiError(400, 'Name fehlt'), undefined)).toBe('Nicht gespeichert – Name fehlt');
  });
  it('meldet Netzfehler verständlich', () => {
    expect(mutationErrorText(new TypeError('Load failed'), {})).toMatch(/^Nicht gespeichert – Der Kompass-Rechner antwortet nicht/);
  });
  it('schweigt, wenn die Stelle den Fehler selbst zeigt', () => {
    expect(mutationErrorText(new ApiError(400, 'x'), { errorShown: true })).toBeNull();
  });
  it('schweigt bei Abmeldung und abgebrochener PIN', () => {
    expect(mutationErrorText(new ApiError(401, 'Bitte anmelden'), undefined)).toBeNull();
    expect(mutationErrorText(new ApiError(403, 'Nur mit Eltern-PIN', { pin: true }), undefined)).toBeNull();
  });
  it('Gegenprobe: ein anderes 403 wird gemeldet', () => {
    expect(mutationErrorText(new ApiError(403, 'Nur für Eltern'), undefined)).toBe('Nicht gespeichert – Nur für Eltern');
  });
  it('unbekannte Fehler allgemein', () => {
    expect(errMsg('kaputt')).toBe('Das hat nicht geklappt. Bitte noch einmal tippen.');
  });
});
