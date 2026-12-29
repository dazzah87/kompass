// @vitest-environment happy-dom
// Kleine Hooks: Adresse/Ansicht, Uhr, Blättern, Design, Popover-Knopf, Routinen-Uhr.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Ctx, type AppCtx } from '../ctx';
import { useBoard } from './board';
import { useCalNav } from './calNav';
import { usePopoverAnchor } from './popover';
import { useHashView, viewFromHash } from './route';
import { useRoutineClock } from './routines';
import { useTapGuard } from './taps';
import { useApplyTheme } from './theme';
import { useMedia, useNow, useWindowHeight } from './time';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Adresse und Ansicht', () => {
  it('liest die Ansicht aus der Adresse, Unbekanntes landet im Kalender', () => {
    location.hash = '#/chores?x=1';
    expect(viewFromHash()).toBe('chores');
    location.hash = '#/quatsch';
    expect(viewFromHash()).toBe('calendar');
  });
  it('go wechselt Ansicht und Adresse; eine geänderte Adresse zieht die Ansicht nach', () => {
    location.hash = '#/calendar';
    const { result } = renderHook(() => useHashView());
    act(() => result.current.go('lists'));
    expect(result.current.view).toBe('lists');
    expect(location.hash).toBe('#/lists');
    act(() => {
      location.hash = '#/school';
      window.dispatchEvent(new Event('hashchange'));
    });
    expect(result.current.view).toBe('school');
  });
});

describe('Uhr und Bildschirm', () => {
  it('useNow tickt; mit Stufe nur, wenn sie wechselt', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-19T10:00:00'));
    const hour = (d: Date) => String(d.getHours());
    const { result } = renderHook(() => ({ sec: useNow(1000), hour: useNow(60_000, hour) }));
    const first = result.current.hour;
    act(() => vi.advanceTimersByTime(61_000));
    expect(result.current.sec.getMinutes()).toBe(1);
    expect(result.current.hour).toBe(first); // gleiche Stunde ⇒ gleicher Stand, kein Neuzeichnen
    act(() => vi.advanceTimersByTime(60 * 60_000));
    expect(result.current.hour.getHours()).toBe(11);
  });
  it('useMedia folgt der Abfrage', () => {
    let on: () => void = () => {};
    const mq = { matches: false, addEventListener: (_: string, f: () => void) => (on = f), removeEventListener: vi.fn() };
    vi.stubGlobal('matchMedia', () => mq);
    const { result, unmount } = renderHook(() => useMedia('(max-width: 600px)'));
    expect(result.current).toBe(false);
    mq.matches = true;
    act(() => on());
    expect(result.current).toBe(true);
    unmount();
    expect(mq.removeEventListener).toHaveBeenCalled();
  });
  it('useBoard: Tafel nur am iPad mit Kalender und genug Höhe, nicht am iPhone (auch quer)', () => {
    const board = (compact: boolean, tall: boolean, o: { calendar?: boolean; start?: string } = {}) => {
      vi.stubGlobal('matchMedia', () => ({ matches: tall, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
      const app = {
        compact,
        settings: { features: { calendar: o.calendar ?? true } },
        prefs: { start: o.start ?? 'full' },
      } as unknown as AppCtx;
      const wrapper = ({ children }: { children: ReactNode }) => <Ctx.Provider value={app}>{children}</Ctx.Provider>;
      return renderHook(() => useBoard(), { wrapper }).result.current;
    };
    expect(board(false, true)).toBe(true);
    expect(board(true, true)).toBe(false);
    expect(board(false, false)).toBe(false);
    expect(board(false, true, { calendar: false })).toBe(false);
    expect(board(false, true, { start: 'compact' })).toBe(false);
  });
  it('useWindowHeight folgt dem Drehen und räumt auf', () => {
    vi.stubGlobal('innerHeight', 748);
    const { result, unmount } = renderHook(() => useWindowHeight());
    expect(result.current).toBe(748);
    vi.stubGlobal('innerHeight', 1024);
    act(() => void window.dispatchEvent(new Event('resize')));
    expect(result.current).toBe(1024);
    const off = vi.spyOn(globalThis, 'removeEventListener');
    unmount();
    expect(off).toHaveBeenCalledWith('resize', expect.any(Function));
  });
});

describe('Blättern', () => {
  it('Kalender: Startansicht gilt, bis jemand wählt; „Woche ab heute“ nur im Kalender', () => {
    const { result, rerender } = renderHook(({ view }: { view: 'calendar' | 'school' }) => useCalNav(view, 'week', true), {
      initialProps: { view: 'calendar' },
    });
    expect(result.current.nav).toMatchObject({ mode: 'week', school: false });
    expect(result.current.nav.from).toBeInstanceOf(Date);
    act(() => result.current.setCal({ mode: 'month' }));
    expect(result.current.nav.mode).toBe('month');
    rerender({ view: 'school' });
    expect(result.current.nav).toMatchObject({ mode: 'week', school: true, from: null }); // Stundenplan immer wochenweise
    const monday = new Date('2027-03-01T12:00:00');
    act(() => result.current.setCal({ anchor: monday, mode: 'day' }));
    expect(result.current.nav.anchor).toEqual(monday);
    rerender({ view: 'calendar' });
    expect(result.current.nav.mode).toBe('month'); // Gegenprobe: Blättern im Stundenplan ändert den Kalender nicht
  });
});

describe('Design', () => {
  it('legt Design, Statusleisten-Farbe und Familienfarbe auf die Seite und merkt es sich', () => {
    document.head.innerHTML = '<meta name="theme-color" content="">';
    const { rerender } = renderHook(({ t, c }: { t: string | null; c: string }) => useApplyTheme(t, c), {
      initialProps: { t: null as string | null, c: '' },
    });
    expect(document.documentElement.dataset.theme).toBeUndefined(); // lädt noch ⇒ nichts anfassen
    rerender({ t: 'dark', c: '#112233' });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('pk.theme')).toBe('dark');
    expect(document.querySelector('meta[name="theme-color"]')!.getAttribute('content')).toBe('#13232a');
    expect(document.documentElement.style.getPropertyValue('--family')).toBe('#112233');
    rerender({ t: 'dark', c: '' });
    expect(document.documentElement.style.getPropertyValue('--family')).toBe('');
  });
});

describe('Popover-Knopf', () => {
  it('Tippen öffnet, nochmal Tippen schließt – auch wenn Safari es beim Drücken schon geschlossen hat', () => {
    const btn = document.createElement('button');
    const { result } = renderHook(() => usePopoverAnchor());
    act(() => result.current.toggle({ currentTarget: btn }));
    expect(result.current.anchor).toBe(btn);
    act(() => result.current.onPointerDown()); // merkt „war offen“
    act(() => result.current.close()); // Safari schließt selbst
    act(() => result.current.toggle({ currentTarget: btn }));
    expect(result.current.anchor).toBeNull(); // bleibt zu statt gleich wieder aufzugehen
    act(() => result.current.toggle({ currentTarget: btn })); // Tastatur: ohne Drücken
    expect(result.current.anchor).toBe(btn);
  });
  it('Doppel-Tipp-Schutz bleibt über Neuzeichnungen derselbe', () => {
    const { result, rerender } = renderHook(() => useTapGuard());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});

describe('Routinen-Uhr', () => {
  it('lädt die Aufgaben neu, wenn die Routine wechselt – nicht jede Minute', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-19T17:58:30'));
    const qc = new QueryClient();
    const invalidate = vi.spyOn(qc, 'invalidateQueries').mockResolvedValue();
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const routines = [
      { id: 'm', title: 'Morgen', from: '06:00', to: '12:00' },
      { id: 'a', title: 'Abend', from: '18:00', to: '20:00' },
    ] as never;
    const { result } = renderHook(() => useRoutineClock(routines), { wrapper });
    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current.time).toBe('17:59');
    expect(invalidate).not.toHaveBeenCalled(); // Gegenprobe
    act(() => vi.advanceTimersByTime(60_000));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['todos'] });
  });
});
