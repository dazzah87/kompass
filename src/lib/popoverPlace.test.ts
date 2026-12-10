import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasNativePopover, placePopover } from './popoverPlace';

const btn = (left: number, top: number, w = 48, h = 48) => ({ left, top, right: left + w, bottom: top + h });

describe('placePopover (Safari ohne natives popover)', () => {
  it('unter dem Knopf, linksbündig', () => {
    expect(placePopover(btn(100, 20), 200, 150, 1180, 820)).toEqual({ top: 76, left: 100 });
  });
  it('am rechten Rand rechtsbündig zum Knopf (Wetter oben rechts)', () => {
    expect(placePopover(btn(980, 20, 80), 340, 220, 1180, 820)).toEqual({ top: 76, left: 720 });
  });
  it('„up“: über dem Knopf (Plus unten in der Leiste)', () => {
    expect(placePopover(btn(10, 740), 200, 150, 1180, 820, true)).toEqual({ top: 582, left: 10 });
  });
  it('kein Platz unten ⇒ klappt nach oben', () => {
    expect(placePopover(btn(10, 700), 200, 150, 1180, 820)).toEqual({ top: 542, left: 10 });
  });
  it('nie über den Rand hinaus, auch wenn nichts passt', () => {
    const p = placePopover(btn(0, 0, 10, 10), 500, 900, 390, 844);
    expect(p.left).toBe(8);
    expect(p.top).toBe(18);
  });
});

describe('hasNativePopover', () => {
  afterEach(() => vi.unstubAllGlobals());
  const el = (withPopover: boolean) => (withPopover ? { showPopover: () => undefined } : {}) as unknown as HTMLElement;
  it('Safari 17/18: popover ja, position-area nein ⇒ selbst rechnen (sonst Menü am Bildrand)', () => {
    vi.stubGlobal('CSS', { supports: () => false });
    expect(hasNativePopover(el(true))).toBe(false);
  });
  it('Safari 26 / Chromium: beides ⇒ nativ', () => {
    vi.stubGlobal('CSS', { supports: (q: string) => q.startsWith('position-area') });
    expect(hasNativePopover(el(true))).toBe(true);
  });
  it('Safari 16: kein popover', () => {
    vi.stubGlobal('CSS', { supports: () => true });
    expect(hasNativePopover(el(false))).toBe(false);
  });
});
