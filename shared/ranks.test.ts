import { describe, expect, it } from 'vitest';
import { ENDLESS_STEP, promotion, rankFor, rankPath, RANKS } from './ranks.ts';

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
  it('bisherige Grenzen bleiben (niemand wird zurückgestuft)', () => {
    expect([0, 10, 30, 60, 100, 160].map((n) => rankFor(n).index)).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('reicht über ein Jahr: bei etwa 3 Sternen am Tag grob monatlich eine Stufe', () => {
    const at = (days: number) => rankFor(days * 3).index;
    expect(at(30)).toBe(3); // erster Monat: schnelle Erfolge (Wanderer, Pfadfinder, Spurenleser)
    expect(at(365)).toBeLessThan(RANKS.length - 1); // nach einem Jahr noch nicht oben
    for (let i = 6; i < RANKS.length; i++) {
      const days = (RANKS[i]!.from - RANKS[i - 1]!.from) / 3;
      expect(days).toBeGreaterThanOrEqual(20);
      expect(days).toBeLessThanOrEqual(150);
    }
  });
  it('danach endlos: Weltraumentdecker 2, 3 …, immer mit nächstem Ziel; Unsinn ⇒ 0', () => {
    const top = RANKS[RANKS.length - 1]!.from;
    expect(rankFor(top)).toMatchObject({
      rank: { name: 'Weltraumentdecker' },
      next: { name: 'Weltraumentdecker 2', from: top + ENDLESS_STEP },
    });
    expect(rankFor(top + ENDLESS_STEP + 1)).toMatchObject({
      index: RANKS.length,
      rank: { name: 'Weltraumentdecker 2' },
      toNext: ENDLESS_STEP - 1,
    });
    expect(rankFor(top + 3 * ENDLESS_STEP).rank.name).toBe('Weltraumentdecker 4');
    expect(promotion(top + ENDLESS_STEP - 1, top + ENDLESS_STEP)?.name).toBe('Weltraumentdecker 2');
    expect(rankFor(-3).index).toBe(0);
    expect(rankFor(Number.NaN).index).toBe(0);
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

describe('rankPath', () => {
  it('zeigt alle Stufen: erreichte, die aktuelle und kommende mit Abstand', () => {
    const p = rankPath(12);
    expect(p).toHaveLength(RANKS.length);
    expect(p.map((s) => s.state).slice(0, 3)).toEqual(['done', 'here', 'next']);
    expect(p[2]).toMatchObject({ rank: { name: 'Pfadfinder' }, toGo: 18 });
    expect(p[0]!.toGo).toBe(0);
  });
  it('am Anfang ist der Entdecker „hier“, alles andere kommt noch', () => {
    expect(
      rankPath(0)
        .filter((s) => s.state === 'here')
        .map((s) => s.rank.name),
    ).toEqual(['Entdecker']);
    expect(rankPath(0).filter((s) => s.state === 'done')).toHaveLength(0);
  });
  it('nach der letzten festen Stufe geht der Weg mit einer weiteren weiter', () => {
    const p = rankPath(RANKS[RANKS.length - 1]!.from + ENDLESS_STEP + 3);
    expect(p).toHaveLength(RANKS.length + 2);
    expect(p.at(-2)).toMatchObject({ state: 'here', rank: { name: 'Weltraumentdecker 2' } });
    expect(p.at(-1)).toMatchObject({ state: 'next', rank: { name: 'Weltraumentdecker 3' }, toGo: ENDLESS_STEP - 3 });
  });
});
