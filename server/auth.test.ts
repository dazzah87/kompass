import { describe, expect, it } from 'vitest';
import { hashPassword, passwordProblem, validUsername, verifyPassword } from './auth';

describe('Passwörter', () => {
  it('hasht mit Salz und prüft korrekt', async () => {
    const a = await hashPassword('richtig-richtig');
    const b = await hashPassword('richtig-richtig');
    expect(a).not.toBe(b);
    expect(a.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword('richtig-richtig', a)).toBe(true);
    expect(await verifyPassword('falsch-falsch', a)).toBe(false);
    expect(await verifyPassword('egal', 'kaputt')).toBe(false);
  });

  it('verlangt mindestens 10 Zeichen', () => {
    expect(passwordProblem('kurz')).toMatch(/10/);
    expect(passwordProblem(undefined)).not.toBeNull();
    expect(passwordProblem('lang-genug-1')).toBeNull();
  });

  it('prüft Benutzernamen', () => {
    expect(validUsername('nutzer1')).toBe(true);
    expect(validUsername('Ab')).toBe(false);
    expect(validUsername('mit leerzeichen')).toBe(false);
  });
});
