import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api';
import { ROLE_LABEL } from './common';
import { errMsg } from '../../lib/mutationErrors';

describe('errMsg', () => {
  it('sagt, was passiert ist und was zu tun ist – ohne Fachwörter', () => {
    expect(errMsg(new TypeError('Failed to fetch'))).toBe(
      'Der Kompass-Rechner antwortet nicht. Ist das Gerät online und Tailscale an? Dann gleich noch einmal versuchen.',
    );
    expect(errMsg(new Error('x'))).toBe('Das hat nicht geklappt. Bitte noch einmal tippen.');
  });
  it('Meldung des Servers bleibt', () => {
    expect(errMsg(new ApiError(400, 'Titel fehlt'))).toBe('Titel fehlt');
  });
  it('Rollen so benannt wie überall in der App', () => {
    expect(ROLE_LABEL).toEqual({ admin: 'Verwalter', member: 'Elternteil', display: 'Wand-iPad' });
  });
});
