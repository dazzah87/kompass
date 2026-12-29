// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_PING_MS } from '../../shared/live';
import { useLive } from './live';

vi.mock('../lib/swUpdate', () => ({ checkForUpdate: vi.fn() }));
import { checkForUpdate } from '../lib/swUpdate';

/** Nachbau von EventSource: die Tests lösen Ereignisse selbst aus */
class FakeSource {
  static CLOSED = 2;
  static all: FakeSource[] = [];
  readyState = 1;
  onerror: (() => void) | null = null;
  private on = new Map<string, (e: unknown) => void>();
  url: string;
  constructor(url: string) {
    this.url = url;
    FakeSource.all.push(this);
  }
  addEventListener(type: string, f: (e: unknown) => void) {
    this.on.set(type, f);
  }
  emit(type: string, data?: string) {
    this.on.get(type)?.({ data });
  }
  close() {
    this.readyState = FakeSource.CLOSED;
  }
}
const last = () => FakeSource.all.at(-1)!;

function setup() {
  const qc = new QueryClient();
  const invalidate = vi.spyOn(qc, 'invalidateQueries').mockResolvedValue();
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { invalidate, ...renderHook(() => useLive(), { wrapper }) };
}

describe('useLive', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSource.all = [];
    vi.stubGlobal('EventSource', FakeSource);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.mocked(checkForUpdate).mockClear();
  });

  it('Änderung eines anderen Geräts lädt nur die betroffenen Daten neu', () => {
    const { invalidate } = setup();
    expect(last().url).toBe('/api/stream');
    act(() => last().emit('change', 'todos'));
    const keys = invalidate.mock.calls.map((c) => (c[0] as { queryKey: string[] }).queryKey[0]);
    expect(keys).toContain('todos');
    expect(keys).not.toContain('members'); // Gegenprobe
  });

  it('Verbindung weg ⇒ offline, nach 5 s neuer Versuch; wieder da ⇒ alles neu laden und nach Update sehen', () => {
    const { result, invalidate } = setup();
    act(() => last().emit('hello'));
    expect(checkForUpdate).not.toHaveBeenCalled(); // erste Verbindung ist kein Wiederverbinden
    act(() => last().onerror?.());
    expect(result.current).toBe(false);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['auth'] });
    act(() => vi.advanceTimersByTime(5000));
    expect(FakeSource.all).toHaveLength(2);
    act(() => last().emit('hello'));
    expect(result.current).toBe(true);
    expect(checkForUpdate).toHaveBeenCalledOnce();
  });

  it('erste Verbindung: gerade Geladenes nicht noch einmal, Älteres (letzter Stand) schon', () => {
    const { invalidate } = setup();
    act(() => last().emit('hello'));
    const { predicate } = invalidate.mock.calls[0]![0] as { predicate: (q: unknown) => boolean };
    const q = (data: unknown, dataUpdatedAt: number) => ({ state: { data, dataUpdatedAt } });
    expect(predicate(q([], Date.now()))).toBe(false);
    expect(predicate(q(undefined, 0))).toBe(false); // lädt gerade zum ersten Mal
    expect(predicate(q([], Date.now() - 60_000))).toBe(true);
  });

  it('kein Lebenszeichen ⇒ verbindet selbst neu; mit Ping bleibt die Verbindung', () => {
    setup();
    act(() => vi.advanceTimersByTime(LIVE_PING_MS));
    act(() => last().emit('ping'));
    act(() => vi.advanceTimersByTime(LIVE_PING_MS));
    expect(FakeSource.all).toHaveLength(1); // Gegenprobe: Ping hält sie
    act(() => vi.advanceTimersByTime(LIVE_PING_MS * 4));
    expect(FakeSource.all.length).toBeGreaterThan(1);
    expect(FakeSource.all[0]!.readyState).toBe(FakeSource.CLOSED);
  });

  it('räumt beim Verlassen auf', () => {
    const { unmount } = setup();
    unmount();
    expect(last().readyState).toBe(FakeSource.CLOSED);
    act(() => vi.advanceTimersByTime(LIVE_PING_MS * 10));
    expect(FakeSource.all).toHaveLength(1);
  });
});
