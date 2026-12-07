import { describe, expect, it } from 'vitest';
import { LIVE_PING_MS, LIVE_STALE_MS, liveIsStale } from './live';

describe('Herzschlag der Live-Verbindung', () => {
  it('ein verpasster Ping ist noch kein Abriss', () => {
    expect(LIVE_STALE_MS).toBeGreaterThan(2 * LIVE_PING_MS);
    expect(liveIsStale(0, LIVE_PING_MS + 5_000)).toBe(false);
    expect(liveIsStale(0, LIVE_STALE_MS)).toBe(false);
  });
  it('bleibt der Herzschlag aus, gilt die Verbindung als tot – auch nach langem Schlaf des Geräts', () => {
    expect(liveIsStale(0, LIVE_STALE_MS + 1)).toBe(true);
    expect(liveIsStale(1_000, 8 * 60 * 60 * 1000)).toBe(true);
  });
  it('eigene Grenze möglich', () => {
    expect(liveIsStale(0, 5_001, 5_000)).toBe(true);
    expect(liveIsStale(0, 5_000, 5_000)).toBe(false);
  });
});
