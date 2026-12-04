import { describe, expect, it } from 'vitest';
import { promotion, rankFor, RANKS } from './ranks.ts';

describe('rankFor', () => {
  it('beginnt als Entdecker und zeigt den Weg zur nächsten Stufe', () => {
    expect(rankFor(0)).toMatchObject({ index: 0, rank: { name: 'Entdecker' }, next: { name: 'Wanderer' }, toNext: 10, progress: 0 });
    expect(rankFor(4)).toMatchObject({ toNext: 6, progress: 0.4 });
  });
  it('genau an der Grenze gilt schon die neue Stufe', () => {
    expect(rankFor(9).rank.name).toBe('Entdecker');
    expect(rankFor(10).rank.name).toBe('Wanderer');
    expect(rankFor(30)).toMatchObject({ rank: { name: 'Pfadfinder' }, toNext: 30, progress: 0 });
  });
  it('oberste Stufe: kein Weiter, Fortschritt voll; Unsinn ⇒ 0', () => {
    expect(rankFor(999)).toMatchObject({ rank: { name: 'Weltentdecker' }, next: null, toNext: 0, progress: 1 });
    expect(rankFor(-3).index).toBe(0);
  });
  it('Stufen steigen streng an', () => {
    RANKS.slice(1).forEach((r, i) => expect(r.from).toBeGreaterThan(RANKS[i]!.from));
  });
});

describe('promotion', () => {
  it('nur beim Überschreiten einer Grenze', () => {
    expect(promotion(9, 10)?.name).toBe('Wanderer');
    expect(promotion(10, 11)).toBeNull();
    expect(promotion(11, 10)).toBeNull(); // wieder geöffnet: keine Feier
    expect(promotion(29, 30)?.icon).toBe('🗺️');
  });
  it('jede Stufe nur einmal feiern (abhaken – öffnen – abhaken)', () => {
    expect(promotion(9, 10, 1)).toBeNull(); // Wanderer (1) schon gefeiert
    expect(promotion(29, 30, 1)?.name).toBe('Pfadfinder');
  });
});
