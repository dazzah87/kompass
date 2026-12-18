import { afterEach, describe, expect, it, vi } from 'vitest';
import { bugText, userText } from './errorKind.ts';

class AreaError extends Error {}
afterEach(() => vi.restoreAllMocks());

describe('Fehlertext für den Nutzer', () => {
  it('bekannter Fehler des Anbieters ⇒ sein Text, nichts im Protokoll', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(userText(new AreaError('Schlüssel stimmt nicht'), AreaError, 'Plex')).toBe('Schlüssel stimmt nicht');
    expect(warn).not.toHaveBeenCalled();
  });
  it('Programmfehler in Kompass ⇒ als solcher benannt (nicht „nicht erreichbar“), Grund im Protokoll', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(userText(new TypeError('x is undefined'), AreaError, 'Plex')).toBe(bugText('Plex'));
    expect(bugText('Plex')).toBe('Fehler in Kompass bei Plex – steht im Server-Protokoll');
    expect(warn).toHaveBeenCalledWith('[plex]', 'x is undefined');
    expect(userText('kaputt', AreaError, 'Cookidoo')).toBe(bugText('Cookidoo'));
    expect(warn).toHaveBeenLastCalledWith('[cookidoo]', 'kaputt');
  });
  it('Netz weg oder Zeitüberschreitung ⇒ „nicht erreichbar“, kein Programmfehler und nichts im Protokoll', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(userText(new TypeError('fetch failed'), AreaError, 'Cookidoo')).toBe('Cookidoo gerade nicht erreichbar');
    expect(userText(new DOMException('zu lange', 'TimeoutError'), AreaError, 'Cookidoo')).toBe('Cookidoo gerade nicht erreichbar');
    expect(warn).not.toHaveBeenCalled();
  });
});
