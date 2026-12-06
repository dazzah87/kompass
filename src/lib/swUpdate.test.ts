import { describe, expect, it } from 'vitest';
import { CHUNK_RELOAD_GAP_MS, IDLE_BEFORE_RELOAD_MS, isNetworkError, JUST_LOADED_MS, reloadAfterChunkError, reloadNow } from './swUpdate';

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

describe('fehlende Programmteile nach einem Update', () => {
  it('lädt sofort neu, aber nicht in einer Schleife', () => {
    expect(reloadAfterChunkError(1_000, null)).toBe(true); // erstes Mal
    expect(reloadAfterChunkError(1_000 + CHUNK_RELOAD_GAP_MS - 1, 1_000)).toBe(false); // gerade erst neu geladen ⇒ Fehler zeigen
    expect(reloadAfterChunkError(1_000 + CHUNK_RELOAD_GAP_MS, 1_000)).toBe(true); // später wieder
  });
});
