import { describe, expect, it } from 'vitest';
import { hasNews, pickNews, searchWords, stems, type NewsEntry } from './news';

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
  it('neueste oben; passende Meldungen markiert und mit Zeit gemerkt', () => {
    const { items, heard } = pickNews('G20-Gipfel hat in Miami begonnen', [gipfel, g20, brueckeAlt], now);
    expect(items.map((x) => [x.title, x.hit, x.heard])).toEqual([
      [brueckeAlt.title, false, null],
      [g20.title, true, '2026-12-14T20:00:00.000Z'],
      [gipfel.title, true, '2026-12-14T20:00:00.000Z'],
    ]);
    // Thema wechselt: die G20-Meldungen passen nicht mehr, bleiben aber als „lief im Radio“ gemerkt
    const later = pickNews('Westendbrücke wird eingehoben', [gipfel, g20, brueckeAlt], now + 600_000, heard);
    expect(later.items.map((x) => [x.hit, x.heard])).toEqual([
      [true, '2026-12-14T20:10:00.000Z'],
      [false, '2026-12-14T20:00:00.000Z'],
      [false, '2026-12-14T20:00:00.000Z'],
    ]);
  });
  it('ein einzelnes Wort im Kurztext reicht nicht', () => {
    const list = pickNews('Gipfel', [e('Bergsteiger', 'Auf dem Gipfel lag Schnee.')], now).items;
    expect(list[0]!.hit).toBe(false);
  });
  it('ohne Thema: nur die neuesten, keine Treffer', () => {
    const list = pickNews(null, [g20, brueckeAlt], now).items;
    expect(list.map((x) => x.title)).toEqual([brueckeAlt.title, g20.title]);
    expect(list.every((x) => !x.hit)).toBe(true);
  });
  it('doppelte Überschriften und alte Meldungen fallen weg, höchstens 20; Herausgefallenes wird vergessen', () => {
    const old = e('Alte Meldung', null, '2026-05-27T12:00:00Z');
    const many = Array.from({ length: 25 }, (_, i) => e(`Meldung ${i}`, null, new Date(now - (i + 1) * 60_000).toISOString()));
    const { items: list, heard } = pickNews(null, [g20, { ...g20, source: 'rbb24' }, old, ...many], now, { meldung24: 1, altemeldung: 1 });
    expect(list).toHaveLength(20);
    expect(list[0]!.title).toBe('Meldung 0');
    expect(heard).toEqual({});
    expect(list.some((x) => x.title === g20.title)).toBe(false); // älter als die 20 neuesten
    expect(pickNews(null, [g20, { ...g20, source: 'rbb24' }], now).items).toHaveLength(1);
    expect(list.some((x) => x.title === 'Alte Meldung')).toBe(false);
  });
});

describe('Kurzmeldungen: Thema aus dem Radio', () => {
  it('Suchbegriffe: die längsten Stichwörter, ohne Füllwörter und Ländernamen', () => {
    expect(searchWords('Brandenburgs Neuverschuldung zu hoch')).toEqual(['Neuverschuldung']);
    expect(searchWords('G20-Gipfel hat in Miami begonnen')).toEqual(['G20-Gipfel', 'Miami']);
  });
  it('„Brandenburgs …“ macht nicht jede Brandenburg-Meldung zum Treffer', () => {
    const list = pickNews('Brandenburgs Neuverschuldung zu hoch', [e('Brandenburg: Neuer Radweg eröffnet')], now).items;
    expect(list[0]!.hit).toBe(false);
  });
  it('Treffer der Suche: ein Stichwort reicht, und sie bleiben drin, auch wenn 20 neuere da sind', () => {
    const hit = e('Landtag streitet über den Haushalt', 'Die Neuverschuldung steigt deutlich.', '2026-12-14T10:00:00Z');
    const newer = Array.from({ length: 25 }, (_, i) => e(`Meldung ${i}`, null, new Date(now - (i + 1) * 60_000).toISOString()));
    const { items } = pickNews('Brandenburgs Neuverschuldung zu hoch', [...newer, hit], now, {}, [hit]);
    expect(items).toHaveLength(20);
    expect(items[19]).toMatchObject({ title: hit.title, hit: true }); // älteste ⇒ unten, aber dabei
    expect(pickNews('Brandenburgs Neuverschuldung zu hoch', [hit], now).items[0]!.hit).toBe(false); // ohne Suche: 1 Punkt reicht nicht
  });
});
