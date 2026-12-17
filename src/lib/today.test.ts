import { describe, expect, it } from 'vitest';
import { dayItems, nextHoliday, nowIndex, weekOf } from './today';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const ev = (id: string, d: number, h1: number, h2: number) => ({
  id,
  start: at(d, h1).toISOString(),
  end: at(d, h2).toISOString(),
  allDay: false,
});
const all = (id: string, start: string, end: string, extra: { origin?: 'holiday'; title?: string } = {}) => ({
  id,
  start,
  end,
  allDay: true,
  title: id,
  origin: 'local' as 'local' | 'holiday',
  ...extra,
});

describe('Nächster Feiertag', () => {
  const list = [
    all('hol-school-2026-12-21--Weihnachtsferien', '2026-12-21', '2027-01-05', {
      origin: 'holiday' as const,
      title: '🎒 Weihnachtsferien',
    }),
    all('hol-public-2026-12-26--x', '2026-12-26', '2026-12-27', { origin: 'holiday' as const, title: '🎉 2. Weihnachtstag' }),
    all('hol-public-2026-12-25--x', '2026-12-25', '2026-12-26', { origin: 'holiday' as const, title: '🎉 1. Weihnachtstag' }),
    all('hol-public-2026-10-03--x', '2026-10-03', '2026-10-04', { origin: 'holiday' as const, title: '🎉 Tag der Deutschen Einheit' }),
  ];
  it('frühester gesetzlicher ab heute, ohne Ferien und Symbol', () => {
    expect(nextHoliday(list, at(17, 9))?.title).toBe('1. Weihnachtstag');
  });
  it('am Feiertag selbst: dieser', () => expect(nextHoliday(list, at(25, 20))?.title).toBe('1. Weihnachtstag'));
  it('keiner: nichts', () => expect(nextHoliday([], at(17, 9))).toBeUndefined());
});

describe('Einträge eines Tages', () => {
  it('Ganztägiges oben, Termine nach Beginn; anderes Datum nicht', () => {
    const r = dayItems(
      [ev('b', 17, 15, 16), ev('a', 17, 8, 9), ev('morgen', 18, 8, 9), all('fest', '2026-12-17', '2026-12-18')],
      at(17, 0),
    );
    expect(r.banners.map((e) => e.id)).toEqual(['fest']);
    expect(r.timed.map((e) => e.id)).toEqual(['a', 'b']);
  });
  it('Nachtschicht über Mitternacht an beiden Tagen, Reise ab 24 Std. als Balken', () => {
    const nacht = { id: 'nacht', start: at(17, 22).toISOString(), end: at(18, 8).toISOString(), allDay: false };
    const reise = { id: 'reise', start: at(17, 8).toISOString(), end: at(19, 18).toISOString(), allDay: false };
    expect(dayItems([nacht], at(18, 0)).timed.map((e) => e.id)).toEqual(['nacht']);
    expect(dayItems([reise], at(18, 0)).banners.map((e) => e.id)).toEqual(['reise']);
  });
});

describe('Jetzt-Linie', () => {
  const list = [ev('a', 17, 8, 9), ev('b', 17, 12, 13), ev('c', 17, 15, 16)];
  it('vor dem ersten, der noch nicht begonnen hat', () => expect(nowIndex(list, at(17, 0), at(17, 12, 30))).toBe(2));
  it('alles vorbei: am Ende; nicht heute: keine', () => {
    expect(nowIndex(list, at(17, 0), at(17, 20))).toBe(3);
    expect(nowIndex(list, at(18, 0), at(17, 12))).toBe(-1);
  });
});

describe('Woche', () => {
  it('Montag bis Sonntag, auch vom Sonntag aus', () => {
    const w = weekOf(at(20, 10));
    expect([w[0]!.getDate(), w[6]!.getDate(), w.length]).toEqual([14, 20, 7]);
  });
});
