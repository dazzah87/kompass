import { describe, expect, it, vi } from 'vitest';
import {
  checkForUpdate,
  reloadToNewest,
  requestUpdate,
  UPDATE_WAIT_MS,
  updateWantedAt,
  WANTED_MS,
  CHUNK_RELOAD_GAP_MS,
  IDLE_BEFORE_RELOAD_MS,
  isBusy,
  isNetworkError,
  JUST_LOADED_MS,
  reloadAfterChunkError,
  reloadNow,
} from './swUpdate';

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

describe('Tipp auf „Aktualisieren“/„Neu laden“', () => {
  // kleiner Ersatz für den Service Worker: update() findet (oder findet keine) neue Version
  const sw = (found: boolean, fail = false) => {
    const reg = { installing: null as object | null, waiting: null, update: vi.fn() };
    reg.update.mockImplementation(async () => {
      if (fail) throw new TypeError('Load failed');
      if (found) reg.installing = {};
    });
    return { sw: { getRegistration: async () => reg } as unknown as ServiceWorkerContainer, reg };
  };

  it('neue Version nach dem Tipp sofort zeigen, auch wenn gerade jemand tippt – nie mitten in einem Fenster', () => {
    expect(reloadNow(1_000, 1_000, false, -Infinity, 0)).toBe(true);
    expect(reloadNow(WANTED_MS, WANTED_MS, false, -Infinity, 0)).toBe(false); // Tipp ist zu lange her ⇒ Ruhepause
    expect(reloadNow(1_000, 1_000, true, -Infinity, 0)).toBe(false);
  });
  it('merkt sich den Tipp und fragt nach der neuen Version', async () => {
    const { sw: c, reg } = sw(true);
    expect(await requestUpdate(c, 42)).toBe(true);
    expect(updateWantedAt()).toBe(42);
    expect(reg.update).toHaveBeenCalledOnce();
  });
  it('Kompass-Rechner nicht erreichbar oder kein Service Worker: kein Fehler, keine neue Version', async () => {
    expect(await checkForUpdate(sw(false, true).sw)).toBe(false);
    expect(await checkForUpdate(undefined)).toBe(false);
    expect(await checkForUpdate({ getRegistration: async () => undefined } as unknown as ServiceWorkerContainer)).toBe(false);
  });
  it('„Neu laden“ ohne neue Version: sofort', async () => {
    const reload = vi.fn();
    await reloadToNewest(sw(false).sw, reload);
    expect(reload).toHaveBeenCalledOnce();
  });
  it('„Neu laden“ mit neuer Version: erst laden lassen (sonst wieder die alte Hülle), notfalls nach der Wartezeit', async () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    await reloadToNewest(sw(true).sw, reload);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(UPDATE_WAIT_MS);
    expect(reload).toHaveBeenCalledOnce();
    vi.useRealTimers();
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

describe('nicht neu laden, solange etwas offen ist', () => {
  // kleiner Ersatz für document: nur querySelector und activeElement werden gebraucht
  const doc = (match: string | null, active: { matches: (s: string) => boolean } | null = null) =>
    ({
      querySelector: (sel: string) =>
        match &&
        sel
          .split(',')
          .map((s) => s.trim())
          .includes(match)
          ? {}
          : null,
      activeElement: active,
    }) as unknown as Document;
  it('offenes Fenster (natives <dialog>) zählt als beschäftigt', () => {
    expect(isBusy(doc('dialog[open]'))).toBe(true);
    expect(isBusy(doc('[role="dialog"]'))).toBe(true);
    expect(isBusy(doc(null))).toBe(false);
  });
  it('Cursor in einem Eingabefeld zählt als beschäftigt', () => {
    expect(isBusy(doc(null, { matches: (s) => s.includes('input') }))).toBe(true);
  });
});
