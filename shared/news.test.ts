import { describe, expect, it } from 'vitest';
import { hasNews, pickNews, stems, type NewsEntry } from './news';

const now = Date.parse('2026-12-14T20:00:00Z');
const e = (title: string, text: string | null = null, at = '2026-12-14T19:00:00Z', source = 'tagesschau'): NewsEntry => ({
  title,
  text,
  at,
  source,
});

describe('Kurzmeldungen: Wortstämme', () => {
  it('ohne Füllwörter, mit Zahlen-Kürzeln, lange Wörter gekürzt', () => {
    expect(stems('G20-Gipfel hat in Miami begonnen')).toEqual(['g20', 'gipfel', 'miami']);
    expect(stems('Streik bei der BVG in Berlin')).toEqual(['streik']);
    expect(stems('Klimakonferenz')).toEqual(['klimakonfere']);
  });
  it('nur der Nachrichtensender hat Kurzmeldungen', () => {
    expect(hasNews('info')).toBe(true);
    expect(hasNews('jam')).toBe(false);
    expect(hasNews(null)).toBe(false);
  });
});

describe('Kurzmeldungen: Auswahl', () => {
  const g20 = e('G20-Treffen in Miami eröffnet', 'Die Staats- und Regierungschefs beraten über Handel.', '2026-12-14T18:00:00Z');
  const brueckeAlt = e('Westendbrücke: Teile werden eingehoben', null, '2026-12-14T19:30:00Z', 'rbb24');
  const gipfel = e('Proteste am Rande', 'Vor dem Gipfel in Miami demonstrieren Tausende.', '2026-12-14T17:00:00Z');
  it('passende Meldungen zuerst, dann die neuesten', () => {
    const list = pickNews('G20-Gipfel hat in Miami begonnen', [brueckeAlt, gipfel, g20], now);
    expect(list.map((x) => [x.title, x.hit])).toEqual([
      [g20.title, true],
      [gipfel.title, true],
      [brueckeAlt.title, false],
    ]);
  });
  it('ein einzelnes Wort im Kurztext reicht nicht', () => {
    const list = pickNews('Gipfel', [e('Bergsteiger', 'Auf dem Gipfel lag Schnee.')], now);
    expect(list[0]!.hit).toBe(false);
  });
  it('ohne Thema: nur die neuesten, keine Treffer', () => {
    const list = pickNews(null, [g20, brueckeAlt], now);
    expect(list.map((x) => x.title)).toEqual([brueckeAlt.title, g20.title]);
    expect(list.every((x) => !x.hit)).toBe(true);
  });
  it('doppelte Überschriften und alte Meldungen fallen weg, höchstens 10', () => {
    const old = e('Alte Meldung', null, '2026-05-27T12:00:00Z');
    const many = Array.from({ length: 15 }, (_, i) => e(`Meldung ${i}`, null, `2026-12-14T1${i % 10}:00:00Z`));
    const list = pickNews(null, [g20, { ...g20, source: 'rbb24' }, old, ...many], now);
    expect(list).toHaveLength(10);
    expect(list.filter((x) => x.title === g20.title)).toHaveLength(1);
    expect(list.some((x) => x.title === 'Alte Meldung')).toBe(false);
  });
});
