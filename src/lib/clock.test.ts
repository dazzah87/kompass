import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onTick as tick, tickSubscribers } from './clock';

const offs: (() => void)[] = [];
/** angemeldet bleiben bis Testende (Modulzustand nicht in den nächsten Test tragen) */
const onTick = (ms: number, fn: () => void) => {
  const off = tick(ms, fn);
  offs.push(off);
  return off;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-08T10:00:00.000Z'));
});
afterEach(() => {
  offs.splice(0).forEach((off) => off());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('eine gemeinsame Uhr', () => {
  it('acht Ansichten, ein Zeitgeber – jede im eigenen Takt, ausgerichtet', () => {
    const counts = [1000, 1000, 30_000, 30_000, 60_000, 60_000, 60_000, 60_000].map((ms) => {
      const c = { ms, n: 0 };
      onTick(ms, () => {
        c.n++;
      });
      return c;
    });
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(60_000 + 10);
    expect(counts.map((c) => c.n)).toEqual([60, 60, 2, 2, 1, 1, 1, 1]);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('Minutentakt schläft bis zur vollen Minute (kein Wecken jede Sekunde)', () => {
    vi.setSystemTime(new Date('2026-12-08T10:00:40.000Z'));
    const fn = vi.fn();
    const off = onTick(60_000, fn);
    vi.advanceTimersByTime(19_000);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_010);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(new Date().getUTCSeconds()).toBe(0);
    off();
  });

  it('abmelden: letzte Ansicht weg ⇒ kein Zeitgeber mehr', () => {
    const a = onTick(1000, () => undefined);
    const b = onTick(60_000, () => undefined);
    expect(tickSubscribers()).toBe(2);
    a();
    expect(vi.getTimerCount()).toBe(1);
    b();
    expect(tickSubscribers()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('zurück in den Vordergrund: alle sofort aktualisieren, versteckt nicht', () => {
    const doc = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
    vi.stubGlobal('document', doc);
    const fn = vi.fn();
    const off = onTick(60_000, fn);
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(fn).not.toHaveBeenCalled();
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(fn).toHaveBeenCalledTimes(1); // Lauscher entfernt
  });
});
