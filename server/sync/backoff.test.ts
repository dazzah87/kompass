import { afterEach, describe, expect, it } from 'vitest';
import { SyncError } from './adapter.ts';
import { clearPause, endPause, FIRST_PAUSE_MS, isThrottle, MAX_PAUSE_MS, notePause, pausedError } from './backoff.ts';
import { retryAfterMs } from './retryAfter.ts';

const t0 = Date.UTC(2026, 11, 8, 19);
afterEach(() => clearPause());

describe('isThrottle', () => {
  it('429, 5xx und Kontingent-403 – nicht 401/404 oder echte 403', () => {
    expect(isThrottle(new SyncError('x', 429))).toBe(true);
    expect(isThrottle(new SyncError('x', 503))).toBe(true);
    expect(isThrottle(new SyncError('Rate Limit Exceeded', 403))).toBe(true);
    expect(isThrottle(new SyncError('Calendar usage limits exceeded.', 403))).toBe(true);
    expect(isThrottle(new SyncError('Forbidden', 403))).toBe(false);
    expect(isThrottle(new SyncError('x', 401))).toBe(false);
    expect(isThrottle(new SyncError('x', 404))).toBe(false);
    expect(isThrottle(new Error('x'))).toBe(false);
  });
});

describe('Pause je Konto', () => {
  it('verdoppelt die Pause bis höchstens 30 Min., gleiche Meldung während der Pause', () => {
    let now = t0;
    const waits: number[] = [];
    for (let i = 0; i < 6; i++) {
      notePause('a', new SyncError('x', 429), now);
      const before = pausedError('a', now)!.message;
      // weiterer Fehler (zweiter Kalender) während der Pause verlängert nicht
      expect(notePause('a', new SyncError('x', 429), now + 1000).message).toBe(before);
      let until = now;
      while (pausedError('a', until)) until += 1000;
      waits.push(until - now);
      now = until;
    }
    expect(waits[0]).toBe(FIRST_PAUSE_MS);
    expect(waits[1]).toBe(2 * FIRST_PAUSE_MS);
    expect(waits.at(-1)).toBe(MAX_PAUSE_MS);
  });
  it('Retry-After länger als die eigene Pause gilt (höchstens 1 Std.)', () => {
    const e = new SyncError('x', 429);
    e.retryAfterMs = 10 * 60_000;
    notePause('a', e, t0);
    expect(pausedError('a', t0 + 9 * 60_000)).not.toBeNull();
    expect(pausedError('a', t0 + 10 * 60_000)).toBeNull();
    clearPause();
    e.retryAfterMs = 24 * 3600_000;
    notePause('a', e, t0);
    expect(pausedError('a', t0 + 3600_000)).toBeNull();
  });
  it('Störung (5xx) und Bremse (429) unterschiedlich benannt; andere Konten unberührt', () => {
    expect(notePause('a', new SyncError('x', 502), t0).message).toMatch(
      /^Anbieter hat gerade eine Störung – Kompass pausiert den Abgleich bis \d\d:\d\d Uhr$/,
    );
    expect(notePause('b', new SyncError('x', 429), t0).message).toMatch(/^Anbieter bremst/);
    expect(pausedError('c', t0)).toBeNull();
    endPause('a');
    expect(pausedError('a', t0)).toBeNull();
    expect(pausedError('b', t0)).not.toBeNull();
  });
  it('clearPause(Konto) hebt alle Kalender dieses Kontos auf, andere bleiben', () => {
    for (const id of ['k1\nx', 'k1\ny', 'k2\nx']) notePause(id, new SyncError('x', 429), t0);
    clearPause('k1');
    expect([pausedError('k1\nx', t0), pausedError('k1\ny', t0)]).toEqual([null, null]);
    expect(pausedError('k2\nx', t0)).not.toBeNull();
  });
});

describe('retryAfterMs', () => {
  it('Sekunden und HTTP-Datum', () => {
    expect(retryAfterMs('120')).toBe(120_000);
    expect(retryAfterMs(new Date(t0 + 90_000).toUTCString(), t0)).toBe(90_000);
    expect(retryAfterMs('quatsch')).toBeUndefined();
    expect(retryAfterMs(null)).toBeUndefined();
  });
});
