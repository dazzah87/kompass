import { describe, expect, it } from 'vitest';
import { dayItems, hourSpan, laneRows, nextHoliday, timedOn, whereabouts } from './today';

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

describe('Fahrplan', () => {
  const who = (e: ReturnType<typeof ev>, ...memberIds: string[]) => ({ ...e, memberIds });
  const list = [who(ev('schule', 17, 8, 13), 'k'), who(ev('arzt', 17, 15, 16), 'a'), who(ev('essen', 17, 18, 19), 'k', 'a')];

  it('wo ist die Person: im Termin, als Nächstes, frei', () => {
    expect(whereabouts('k', list, at(17, 9))).toMatchObject({ kind: 'busy', e: { id: 'schule' } });
    expect(whereabouts('a', list, at(17, 9))).toMatchObject({ kind: 'next', e: { id: 'arzt' } });
    expect(whereabouts('k', list, at(17, 14))).toMatchObject({ kind: 'next', e: { id: 'essen' } });
    expect(whereabouts('a', list, at(17, 20))).toEqual({ kind: 'free' });
  });

  it('Termine für andere zählen nicht', () => expect(whereabouts('x', list, at(17, 9))).toEqual({ kind: 'free' }));

  it('überlappende Termine auf zwei Zeilen', () => {
    const r = laneRows([ev('büro', 17, 8, 16), ev('abend', 17, 15, 17), ev('spät', 17, 18, 19)]);
    expect(r.rows).toBe(2);
    expect([r.row.get('büro'), r.row.get('abend'), r.row.get('spät')]).toEqual([0, 1, 0]);
  });

  it('ohne Überlappung eine Zeile', () => expect(laneRows([ev('a', 17, 8, 9), ev('b', 17, 9, 10)]).rows).toBe(1));

  it('Stundenbereich 7–21, bei frühen oder späten Terminen breiter', () => {
    expect(hourSpan([ev('a', 17, 8, 9)], at(17, 0))).toEqual({ from: 7, to: 21 });
    expect(hourSpan([], at(17, 0))).toEqual({ from: 7, to: 21 });
    expect(hourSpan([ev('früh', 17, 5, 6), ev('spät', 17, 22, 23)], at(17, 0))).toEqual({ from: 5, to: 23 });
  });

  it('Nachtschicht vom Vortag zählt, dehnt den Tag aber nicht', () => {
    const night = { ...ev('nacht', 16, 22, 23), end: at(17, 8).toISOString() };
    expect(timedOn([night], at(17, 0)).map((e) => e.id)).toEqual(['nacht']);
    expect(hourSpan([night], at(17, 0)).from).toBe(7);
  });
});
