// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { firstListOpen } from './kidWelcome';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Begrüßung beim Wechsel auf die Liste', () => {
  it('genau einmal nach Bilder → Liste, je Kind', () => {
    expect(firstListOpen('a', 'pictures')).toBe(false);
    expect(firstListOpen('a', 'list')).toBe(true);
    expect(firstListOpen('a', 'list')).toBe(false);
    expect(firstListOpen('b', 'list')).toBe(false); // nie Bilder gesehen
  });
  it('Speicher gesperrt: keine Begrüßung, kein Absturz', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('gesperrt');
    });
    expect(firstListOpen('a', 'list')).toBe(false);
  });
});
