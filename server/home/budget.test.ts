import { describe, expect, it } from 'vitest';
import { budget } from './budget';

describe('Tagesbudget', () => {
  it('hört am Limit auf und beginnt um 0:00 UTC neu', () => {
    let t = Date.parse('2026-12-12T23:59:00Z');
    const b = budget(10, () => t);
    expect(b.take(7)).toBe(true);
    expect(b.take(4)).toBe(false);
    expect(b.take(3)).toBe(true);
    expect(b.take(1)).toBe(false);
    t = Date.parse('2026-12-13T00:00:01Z');
    expect(b.take(10)).toBe(true);
  });
});
