import { describe, expect, it } from 'vitest';
import { isPin, kidTodoPatch, shuffledDigits } from './pin';

describe('Eltern-PIN', () => {
  it('4–6 Ziffern', () => {
    expect(['1234', '123456'].every(isPin)).toBe(true);
    expect(['123', '1234567', '12a4', 1234, ''].some(isPin)).toBe(false);
  });
  it('Tastenfeld: immer alle zehn Ziffern, je nach Zufall anders angeordnet', () => {
    const a = shuffledDigits(() => 0);
    const b = shuffledDigits(() => 0.99);
    expect([...a].sort()).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(a).not.toEqual(b);
    expect(new Set(Array.from({ length: 20 }, () => shuffledDigits().join(''))).size).toBeGreaterThan(1);
  });
  it('Kinder dürfen ohne PIN nur abhaken', () => {
    expect(kidTodoPatch({ done: true })).toBe(true);
    expect(kidTodoPatch({ done: true, by: 'm1' })).toBe(true);
    expect(kidTodoPatch({ title: 'X' })).toBe(false);
    expect(kidTodoPatch({ done: true, memberId: 'm2' })).toBe(false);
    expect(kidTodoPatch({ done: false, title: undefined })).toBe(true); // nicht angegebene Felder zählen nicht
  });
});
