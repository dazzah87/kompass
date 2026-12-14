import { describe, expect, it } from 'vitest';
import { inRanges, occurrences } from './recurrence';
import type { LocalEvent } from './types';

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const ev = (p: Partial<LocalEvent>) =>
  ({ allDay: false, repeat: 'none' as const, repeatUntil: null, skip: [] as string[], ...p }) as LocalEvent;
const range = (a: Date, b: Date) => [a, b] as const;
const starts = (list: { start: string }[]) => list.map((o) => o.start);

describe('occurrences', () => {
  const training = ev({ start: local(2026, 12, 2, 17).toISOString(), end: local(2026, 12, 2, 18, 30).toISOString(), repeat: 'weekly' });

  it('Einzeltermin: nur wenn er im Zeitraum liegt', () => {
    const one = ev({ start: local(2026, 12, 2, 9).toISOString(), end: local(2026, 12, 2, 10).toISOString() });
    expect(occurrences(one, ...range(local(2026, 12, 1), local(2026, 12, 3)))).toHaveLength(1);
    expect(occurrences(one, ...range(local(2026, 12, 3), local(2026, 12, 9)))).toHaveLength(0);
  });

  it('wöchentlich: jede Woche zur gleichen Ortszeit, auch über die Zeitumstellung', () => {
    const o = occurrences(training, local(2027, 3, 20), local(2027, 4, 5));
    expect(o.map((x) => new Date(x.start).getHours())).toEqual([17, 17]); // vor und nach dem 28.03.
    expect(new Date(o[0]!.end).getMinutes()).toBe(30);
  });

  it('beachtet "bis" (inklusive) und ausgelassene Termine', () => {
    const s = { ...training, repeatUntil: '2026-12-23', skip: ['2026-12-16'] };
    expect(starts(occurrences(s, local(2026, 12, 1), local(2027, 1, 31))).map((x) => new Date(x).getDate())).toEqual([2, 9, 23]);
  });

  it('alle 2 Wochen, monatlich (31. -> Monatsende), jährlich', () => {
    const biweekly = { ...training, repeat: 'biweekly' as const };
    expect(starts(occurrences(biweekly, local(2026, 12, 1), local(2026, 12, 31))).map((x) => new Date(x).getDate())).toEqual([2, 16, 30]);
    const monthly = ev({ allDay: true, start: '2027-01-31', end: '2027-02-01', repeat: 'monthly' });
    expect(starts(occurrences(monthly, local(2027, 1, 1), local(2027, 4, 1)))).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
    const birthday = ev({ allDay: true, start: '2020-05-17', end: '2020-05-18', repeat: 'yearly' });
    expect(starts(occurrences(birthday, local(2027, 1, 1), local(2027, 12, 31)))).toEqual(['2027-05-17']);
  });

  it('ganztägig mehrtägig: Dauer bleibt erhalten', () => {
    const camp = ev({ allDay: true, start: '2026-07-06', end: '2026-07-09', repeat: 'yearly' });
    expect(occurrences(camp, local(2027, 7, 1), local(2027, 7, 31))).toEqual([{ start: '2027-07-06', end: '2027-07-09' }]);
  });

  it('zeigt einen laufenden Termin, der vor dem Zeitraum begann', () => {
    const night = ev({ start: local(2026, 12, 2, 22).toISOString(), end: local(2026, 12, 3, 2).toISOString(), repeat: 'daily' });
    expect(occurrences(night, local(2026, 12, 3), local(2026, 12, 3, 23, 59))).toHaveLength(2); // 2.->3. und 3.->4.
  });

  it('täglich über Jahre bleibt begrenzt und schnell', () => {
    const daily = ev({ allDay: true, start: '2020-01-01', end: '2020-01-02', repeat: 'daily' });
    expect(occurrences(daily, local(2026, 12, 1), local(2026, 12, 7, 23))).toHaveLength(7);
  });
});

describe('inRanges (Schulferien)', () => {
  const ferien = [{ start: '2027-03-29', end: '2027-04-09' }];
  it('Ende inklusive, ganztägig und mit Uhrzeit (lokaler Tag)', () => {
    expect(inRanges('2027-03-29', ferien)).toBe(true);
    expect(inRanges('2027-04-09', ferien)).toBe(true);
    expect(inRanges('2027-04-10', ferien)).toBe(false);
    expect(inRanges('2027-03-28', ferien)).toBe(false);
    // 30.03. 00:30 Uhr in Berlin = 29.03. 22:30 UTC -> lokaler Tag zaehlt
    expect(inRanges('2027-03-28T22:30:00.000Z', [{ start: '2027-03-29', end: '2027-03-29' }])).toBe(true);
    expect(inRanges('2027-04-10T15:00:00.000Z', ferien)).toBe(false);
    expect(inRanges('2027-04-01', [])).toBe(false);
  });
});

// Lücken aus dem Mutationstest (Stryker): Grenzfälle, die vorher kein Test festhielt
describe('occurrences – Grenzen', () => {
  it('Termin ohne Dauer genau am Anfang des Zeitraums zählt, kurz davor nicht', () => {
    const at = local(2027, 1, 10).toISOString();
    expect(occurrences(ev({ start: at, end: at }), ...range(local(2027, 1, 10), local(2027, 1, 11)))).toHaveLength(1);
    const before = local(2027, 1, 9, 23).toISOString();
    expect(occurrences(ev({ start: before, end: before }), ...range(local(2027, 1, 10), local(2027, 1, 11)))).toEqual([]);
  });
  it('„bis“ schließt den Tag ein, der nächste Tag um 00:00 gehört nicht mehr dazu', () => {
    const e = ev({
      start: local(2027, 1, 10).toISOString(),
      end: local(2027, 1, 10, 1).toISOString(),
      repeat: 'daily',
      repeatUntil: '2027-01-12',
    });
    expect(occurrences(e, ...range(local(2027, 1, 1), local(2027, 1, 20)))).toHaveLength(3);
  });
});
