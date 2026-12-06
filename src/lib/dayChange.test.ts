import { describe, expect, it } from 'vitest';
import { dayChanged, rollAnchor } from './dayChange';

describe('Tagwechsel um Mitternacht', () => {
  const before = new Date(2026, 11, 6, 23, 59);
  const after = new Date(2026, 11, 7, 0, 0, 30);
  it('erkennt den neuen Tag – auch nach langem Schlaf des Geräts', () => {
    expect(dayChanged('2026-12-06', before)).toBe(false);
    expect(dayChanged('2026-12-06', after)).toBe(true);
    expect(dayChanged('2026-12-06', new Date(2026, 11, 9, 8))).toBe(true);
  });
  it('Kalender auf „heute“ springt mit; weggeblättert bleibt, wo er ist', () => {
    expect(rollAnchor(before, '2026-12-06', after)).toBe(after);
    const elsewhere = new Date(2026, 11, 20);
    expect(rollAnchor(elsewhere, '2026-12-06', after)).toBe(elsewhere);
  });
});
