import { describe, expect, it, vi } from 'vitest';
import { createPlayhead, trackProgress } from './playhead';

const fakeAudio = () => {
  const on: Record<string, () => void> = {};
  return { currentTime: 0, duration: NaN, on, addEventListener: (t: string, f: unknown) => void (on[t] = f as () => void) };
};

describe('Abspielstelle', () => {
  it('folgt dem Audio, beginnt beim nächsten Titel von vorn und meldet nur Änderungen', () => {
    const a = fakeAudio();
    const h = createPlayhead();
    const seen = vi.fn();
    const off = h.subscribe(seen);
    expect(h.watch(a as never)).toBe(a);
    Object.assign(a, { currentTime: 30, duration: 120 });
    a.on.timeupdate!();
    a.on.timeupdate!();
    expect(h.get()).toEqual({ at: 30, length: 120 });
    expect(seen).toHaveBeenCalledOnce();
    Object.assign(a, { currentTime: 0, duration: NaN });
    a.on.emptied!();
    expect(h.get()).toEqual({ at: 0, length: null });
    off();
    a.currentTime = 1;
    a.on.timeupdate!();
    expect(seen).toHaveBeenCalledTimes(2);
  });
  it('Radio hat kein Ende ⇒ Länge unbekannt', () => {
    const a = fakeAudio();
    const h = createPlayhead();
    h.watch(a as never);
    Object.assign(a, { currentTime: 30, duration: Infinity });
    a.on.timeupdate!();
    expect(h.get().length).toBeNull();
    expect(trackProgress(h.get(), null)).toBeNull();
  });
  it('Anteil: Länge aus Plex geht vor, sonst die des Audios; nie über das Ende hinaus', () => {
    expect(trackProgress({ at: 30, length: 100 }, 120_000)).toEqual({ part: 0.25, atMs: 30_000, ofMs: 120_000 });
    expect(trackProgress({ at: 25, length: 100 }, null)?.part).toBe(0.25);
    expect(trackProgress({ at: 121, length: null }, 120_000)?.part).toBe(1);
  });
});
