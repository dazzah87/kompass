import { describe, expect, it } from 'vitest';
import { periodGhost } from './periodGhost';

describe('periodGhost', () => {
  it('Woche/2 Wochen: zweistellige Tage, breitester abgekürzter Monat, KW zweistellig', () => {
    expect(periodGhost('week', false, true)).toBe('88. März – 88. März · KW 88');
    expect(periodGhost('2week', false, false)).toBe('88. März – 88. März');
    expect(periodGhost('week', true, true)).toBe('88.88.–88.88. · KW 88');
  });
  it('Monat: breitester Monatsname, Jahr vierstellig', () => {
    expect(periodGhost('month', false, true)).toBe('September 8888');
    expect(periodGhost('month', true, true)).toBe('März 8888');
  });
  it('Tag: kein Platzhalter', () => {
    expect(periodGhost('day', false, true)).toBe('');
  });
});
