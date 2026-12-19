// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CalendarEvent, Todo } from '../../shared/types';
import { api, ApiError } from '../api';
import { familyApi } from '../apiFamily';
import { getUnlockedUntil } from '../lib/pinGate';
import { undoQueue } from '../useUndo';
import { useParentMode } from './family';
import { eventsKey, useEvents, useEventsReserve, useProblems, useTodos, useWeather } from './queries';

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, wrapper };
}
const ev = (id: string) => ({ id, title: id, start: '2026-12-19T10:00:00.000Z', end: '2026-12-19T11:00:00.000Z' }) as CalendarEvent;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Abfragen', () => {
  it('Aufgaben: gerade Gelöschtes (noch rückgängig machbar) ist ausgeblendet', async () => {
    const { wrapper } = setup();
    vi.spyOn(api, 'todos').mockResolvedValue([{ id: 'a' }, { id: 'b' }] as Todo[]);
    const { result } = renderHook(() => useTodos(), { wrapper });
    await waitFor(() => expect(result.current.data).toHaveLength(2));
    let cancel!: () => void;
    act(() => {
      cancel = undoQueue.defer('todo:a', () => undefined);
    });
    await waitFor(() => expect(result.current.data?.map((t) => t.id)).toEqual(['b']));
    act(() => cancel());
    await waitFor(() => expect(result.current.data).toHaveLength(2)); // Rückgängig ⇒ wieder da
  });

  it('Termine: Schlüssel in ganzen Tagen; ungültiger Zeitraum fragt gar nicht', async () => {
    const { wrapper } = setup();
    const events = vi.spyOn(api, 'events').mockResolvedValue([ev('x')]);
    const from = new Date('2026-12-19T15:00:00');
    expect(eventsKey(from, from)[2] - eventsKey(from, from)[1]).toBe(86_400_000);
    const { result } = renderHook(() => useEvents(from, from), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([ev('x')]));
    renderHook(() => useEvents(new Date(Number.NaN), from), { wrapper });
    renderHook(() => useEvents(from, from, false), { wrapper });
    expect(events).toHaveBeenCalledTimes(1);
  });

  it('Termine: Rechner nicht erreichbar ⇒ Fehler bleibt Fehler; Fehlermeldung des Servers ebenso', async () => {
    const { wrapper } = setup();
    const day = new Date('2026-12-20T12:00:00');
    vi.spyOn(api, 'events').mockRejectedValueOnce(new TypeError('Load failed')).mockRejectedValueOnce(new ApiError(500, 'kaputt'));
    const net = renderHook(() => useEvents(day, day), { wrapper });
    await waitFor(() => expect(net.result.current.isError).toBe(true));
    const other = new Date('2026-12-25T12:00:00');
    const srv = renderHook(() => useEvents(other, other), { wrapper });
    await waitFor(() => expect(srv.result.current.error).toBeInstanceOf(ApiError));
  });

  it('Vorrat lädt gut zwei Monate; Hinweise nur für Eltern; Wetter nur mit Ort', async () => {
    const { wrapper } = setup();
    const events = vi.spyOn(api, 'events').mockResolvedValue([]);
    const problems = vi.spyOn(api, 'problems').mockResolvedValue([{ id: 'p' }] as never);
    renderHook(() => useEventsReserve(), { wrapper });
    await waitFor(() => expect(events).toHaveBeenCalled());
    const [a, b] = events.mock.calls[0]!;
    expect(Math.round((b.getTime() - a.getTime()) / 86_400_000)).toBe(70);
    const kid = renderHook(() => useProblems(false), { wrapper });
    expect(kid.result.current).toEqual([]);
    expect(problems).not.toHaveBeenCalled(); // Gegenprobe
    const parent = renderHook(() => useProblems(true), { wrapper });
    await waitFor(() => expect(parent.result.current).toHaveLength(1));
    const wx = renderHook(() => useWeather(), { wrapper });
    expect(wx.result.current.fetchStatus).toBe('idle');
  });
});

describe('Eltern-Modus am Wand-iPad', () => {
  it('entsperrt bis zur Restzeit des Servers und läuft von selbst ab; ohne Wand-iPad keine Abfrage', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { wrapper } = setup();
    const pin = vi.spyOn(familyApi, 'pin').mockResolvedValue({ set: true, left: 2000, locked: 0 } as never);
    const phone = renderHook(() => useParentMode(false), { wrapper });
    expect(phone.result.current.unlocked).toBe(false);
    expect(pin).not.toHaveBeenCalled();
    const { result } = renderHook(() => useParentMode(true), { wrapper });
    await waitFor(() => expect(result.current).toMatchObject({ pinSet: true, unlocked: true }));
    expect(getUnlockedUntil()).toBeGreaterThan(Date.now());
    await act(() => vi.advanceTimersByTimeAsync(2100));
    expect(result.current.unlocked).toBe(false);
  });
});
