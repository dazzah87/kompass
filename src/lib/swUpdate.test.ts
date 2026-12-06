import { describe, expect, it } from 'vitest';
import { IDLE_BEFORE_RELOAD_MS, isNetworkError, JUST_LOADED_MS, reloadNow } from './swUpdate';

describe('neue Version am Wand-iPad', () => {
  it('lädt erst nach einer Ruhepause und nie mitten in einem Fenster neu', () => {
    expect(reloadNow(IDLE_BEFORE_RELOAD_MS, 0, false)).toBe(true);
    expect(reloadNow(IDLE_BEFORE_RELOAD_MS - 1, 0, false)).toBe(false); // gerade berührt
    expect(reloadNow(10 * IDLE_BEFORE_RELOAD_MS, 0, true)).toBe(false); // Fenster offen
  });
  it('direkt nach dem Öffnen/Neuladen sofort – keine alten Grafiken bis zur Ruhepause', () => {
    expect(reloadNow(5_000, 5_000, false, 0)).toBe(true);
    expect(reloadNow(JUST_LOADED_MS + 1, JUST_LOADED_MS, false, 0)).toBe(false); // länger offen ⇒ Ruhepause abwarten
    expect(reloadNow(5_000, 5_000, true, 0)).toBe(false); // Fenster offen
  });
});

describe('Fehlermeldungen aus dem Browser', () => {
  it('nur Netzfehler werden ausgelassen, echte Programmfehler gemeldet', () => {
    expect(isNetworkError(new TypeError('Load failed'))).toBe(true); // Safari
    expect(isNetworkError(new TypeError('Failed to fetch'))).toBe(true); // Chrome
    expect(isNetworkError(new TypeError("undefined is not an object (evaluating 'e.start')"))).toBe(false);
    expect(isNetworkError(new TypeError('x is not a function'))).toBe(false);
    expect(isNetworkError(new Error('Failed to fetch'))).toBe(false);
  });
});
