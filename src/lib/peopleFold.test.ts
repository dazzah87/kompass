import { describe, expect, it } from 'vitest';
import { foldFace, ringArcs } from './peopleFold';

describe('Personen oben, zugeklappt', () => {
  const ids = ['a', 'b', 'c'];
  it('ohne Filter „Alle“', () => expect(foldFace(ids, [])).toEqual({ id: null, more: 0 }));
  it('eine Person: ihr Gesicht', () => expect(foldFace(ids, ['b'])).toEqual({ id: 'b', more: 0 }));
  it('zwei Personen: die erste der Reihe, dazu +1 (egal in welcher Reihenfolge getippt)', () =>
    expect(foldFace(ids, ['c', 'a'])).toEqual({ id: 'a', more: 1 }));
  it('gelöschte Person im Filter zählt nicht', () => expect(foldFace(ids, ['weg'])).toEqual({ id: null, more: 0 }));
});

describe('Farbring', () => {
  it('gleich lange Bögen, zusammen ein Kreis ohne die Lücken', () => {
    const arcs = ringArcs(3);
    expect(arcs).toHaveLength(3);
    expect(arcs.reduce((s, a) => s + a.len, 0)).toBeCloseTo(1 - 3 * 0.02);
    expect(arcs[1]!.from).toBeGreaterThan(arcs[0]!.from + arcs[0]!.len);
  });
  it('eine Person allein: kein Ring', () => expect(ringArcs(1)).toEqual([]));
});
