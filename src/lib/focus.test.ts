import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusWhenReady } from './focus';

const spot = () => {
  const cls = new Set<string>();
  return {
    scrollIntoView: vi.fn(),
    classList: { add: (c: string) => cls.add(c), remove: (c: string) => cls.delete(c) } as unknown as DOMTokenList,
    cls,
  };
};

describe('Sprung an eine Stelle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('„Bewegung reduzieren“: springt hin, statt zu gleiten', () => {
    const el = spot();
    focusWhenReady('x', () => el);
    expect(el.scrollIntoView).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'smooth' }));
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    focusWhenReady('x', () => el);
    expect(el.scrollIntoView).toHaveBeenLastCalledWith(expect.objectContaining({ behavior: 'auto' }));
  });

  it('wartet, bis der Bereich da ist, rollt hin und markiert kurz', () => {
    const el = spot();
    let ready = false;
    focusWhenReady('list-shopping', (k) => (ready && k === 'list-shopping' ? el : null));
    vi.advanceTimersByTime(200);
    expect(el.scrollIntoView).not.toHaveBeenCalled();
    ready = true;
    vi.advanceTimersByTime(50);
    expect(el.scrollIntoView).toHaveBeenCalledOnce();
    expect(el.cls.has('focus-flash')).toBe(true);
    vi.advanceTimersByTime(1600);
    expect(el.cls.has('focus-flash')).toBe(false);
  });

  it('gibt nach kurzer Zeit auf, wenn die Stelle nie erscheint', () => {
    const find = vi.fn(() => null);
    focusWhenReady('who-x', find, 3);
    vi.advanceTimersByTime(10_000);
    expect(find).toHaveBeenCalledTimes(4);
  });
});
