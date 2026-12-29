// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countSteps, useCountUp } from './countUp';

describe('countSteps', () => {
  it('jeder Stern einzeln, bei vielen höchstens acht Schritte, zuletzt das Ziel', () => {
    expect(countSteps(4, 5)).toEqual([5]);
    expect(countSteps(4, 7)).toEqual([5, 6, 7]);
    const many = countSteps(0, 100);
    expect(many).toHaveLength(8);
    expect(many.at(-1)).toBe(100);
  });
  it('nichts zu zählen', () => {
    expect(countSteps(5, 5)).toEqual([]);
    expect(countSteps(5, 3)).toEqual([]);
  });
});

describe('useCountUp', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const start = (n: number | undefined) => {
    const h = renderHook(({ n }: { n: number | undefined }) => useCountUp(n, 700), { initialProps: { n } });
    const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
    wait(0);
    return { now: () => h.result.current, to: (v: number) => h.rerender({ n: v }), wait };
  };

  it('erstes Laden: gleich da, ohne Hüpfen', () => {
    const c = start(undefined);
    c.to(5);
    expect(c.now()).toEqual({ shown: 5, bump: 0 });
    c.wait(2000);
    expect(c.now()).toEqual({ shown: 5, bump: 0 });
  });
  it('steigt erst, wenn der Stern ankommt, dann hüpft die Zahl einmal', () => {
    const c = start(5);
    c.to(6);
    c.wait(690);
    expect(c.now()).toEqual({ shown: 5, bump: 0 });
    c.wait(20);
    expect(c.now()).toEqual({ shown: 6, bump: 1 });
  });
  it('mehrere schnell nacheinander: keiner geht verloren, jeder wird gezählt', () => {
    const c = start(5);
    c.to(6);
    c.wait(300);
    c.to(8);
    c.wait(700);
    expect(c.now().shown).toBe(6);
    c.wait(130);
    expect(c.now()).toEqual({ shown: 8, bump: 1 });
  });
  it('wieder aufgehakt: sofort weniger, kein Hüpfen', () => {
    const c = start(6);
    c.to(5);
    expect(c.now()).toEqual({ shown: 5, bump: 0 });
    c.wait(10);
    c.to(6);
    expect(c.now().shown).toBe(5);
  });
  it('„Bewegung reduzieren“: ohne Warten, ohne Hüpfen', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const c = start(5);
    c.to(7);
    c.wait(0);
    expect(c.now()).toEqual({ shown: 7, bump: 0 });
  });
});
