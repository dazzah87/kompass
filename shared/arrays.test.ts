import { describe, expect, it } from 'vitest';
import { cyclic, ends } from './arrays.ts';

describe('Listen', () => {
  it('cyclic: immer ein gültiger Eintrag, auch über das Ende hinaus oder negativ', () => {
    const l = ['a', 'b', 'c'] as const;
    expect([0, 1, 2, 3, 7, -1].map((i) => cyclic(l, i))).toEqual(['a', 'b', 'c', 'a', 'b', 'c']);
  });
  it('ends: erster/letzter, leer ⇒ Ersatz', () => {
    expect(ends([1, 2, 3], 0)).toEqual([1, 3]);
    expect(ends([5], 0)).toEqual([5, 5]);
    expect(ends([], 9)).toEqual([9, 9]);
  });
});
