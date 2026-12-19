import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lastOk, resetJobs, runJob, startJob } from './schedule.ts';

describe('Hintergrundaufgaben', () => {
  beforeEach(() => resetJobs());
  afterEach(() => vi.useRealTimers());

  it('merkt sich den letzten Erfolg', async () => {
    expect(lastOk('a')).toBeNull();
    expect(await runJob({ name: 'a', run: async () => {} }, () => new Date('2026-12-19T10:00:00Z'))).toBe(true);
    expect(lastOk('a')).toBe('2026-12-19T10:00:00.000Z');
  });

  it('Fehler: ins Protokoll mit Grund, kein Erfolg, nichts geworfen', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const e = Object.assign(new TypeError('fetch failed'), {});
    expect(await runJob({ name: 'b', run: () => Promise.reject(e) })).toBe(false);
    expect(lastOk('b')).toBeNull();
    expect(warn).toHaveBeenCalledWith('[b] fetch failed (network)');
    warn.mockRestore();
  });

  it('läuft nie zweimal gleichzeitig', async () => {
    let release!: () => void;
    const run = vi.fn(() => new Promise<void>((r) => (release = r)));
    const one = runJob({ name: 'c', run });
    expect(await runJob({ name: 'c', run })).toBe(false); // Gegenprobe: zweiter Start während der ersten Runde
    release();
    expect(await one).toBe(true);
    expect(run).toHaveBeenCalledOnce();
  });

  it('Takt: erster Lauf nach `first`, dann alle `every`, stoppbar', async () => {
    vi.useFakeTimers();
    const run = vi.fn(async () => {});
    const stop = startJob({ name: 'd', every: 60_000, first: 2_000, run });
    await vi.advanceTimersByTimeAsync(1_999);
    expect(run).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(run).toHaveBeenCalledTimes(2);
    stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
