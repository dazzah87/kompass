// Serien in fester Zeitzone (Server rechnet in TZ, nicht in der Zone des Prozesses)
import { describe, expect, it } from 'vitest';
import { occurrences } from './recurrence';
import { inRangesIn, occurrencesIn } from './recurrenceZone';
import type { LocalEvent } from './types';

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const ev = (p: Partial<LocalEvent>) =>
  ({ allDay: false, repeat: 'none' as const, repeatUntil: null, skip: [] as string[], ...p }) as LocalEvent;
const starts = (list: { start: string }[]) => list.map((o) => o.start);

describe('occurrences in fester Zone (Server: TZ)', () => {
  const NY = 'America/New_York';
  const nyHour = (iso: string) =>
    Number(new Intl.DateTimeFormat('en-US', { timeZone: NY, hour: 'numeric', hourCycle: 'h23' }).format(new Date(iso)));
  // 17:00 in New York (EST, UTC-5) – Prozess rechnet in Europe/Berlin (vitest.config.ts)
  const ny = ev({ start: '2027-03-03T22:00:00.000Z', end: '2027-03-03T23:30:00.000Z', repeat: 'weekly' });

  it('gleiche Ortszeit der Zone über deren Zeitumstellung (USA: 14.03.2027)', () => {
    const o = occurrencesIn(ny, new Date('2027-03-01'), new Date('2027-03-25'), NY);
    expect(o.map((x) => nyHour(x.start))).toEqual([17, 17, 17, 17]);
    expect(o.map((x) => x.end.slice(11, 16))).toEqual(['23:30', '23:30', '22:30', '22:30']);
  });
  it('Gegenprobe: ohne Zone rechnet die Serie in der Zeit des Prozesses und verrutscht dort um eine Stunde', () => {
    const o = occurrences(ny, new Date('2027-03-01'), new Date('2027-03-25'));
    expect(o.map((x) => nyHour(x.start))).toEqual([17, 17, 18, 18]);
  });
  it('„bis“ und ausgelassene Tage nach dem Ortsdatum der Zone; monatlich 31. -> Monatsende', () => {
    const late = ev({
      start: '2027-01-31T04:30:00.000Z',
      end: '2027-01-31T05:00:00.000Z',
      repeat: 'monthly',
      repeatUntil: '2027-04-30',
      skip: ['2027-03-30'],
    });
    // 23:30 am 30.01. in New York (in Berlin schon der 31.)
    expect(starts(occurrencesIn(late, new Date('2027-01-01'), new Date('2027-12-31'), NY)).map((s) => s.slice(0, 10))).toEqual([
      '2027-01-31',
      '2027-03-01',
      '2027-05-01',
    ]); // 30.01., 28.02., (30.03. ausgelassen), 30.04. – als UTC-Datum
  });
  it('in Berlin dasselbe Ergebnis wie bisher', () => {
    const training = ev({
      start: local(2026, 12, 2, 17).toISOString(),
      end: local(2026, 12, 2, 18, 30).toISOString(),
      repeat: 'weekly',
      skip: ['2026-12-09'],
    });
    const [a, b] = [local(2027, 3, 1), local(2027, 4, 30)];
    expect(occurrencesIn(training, a, b, 'Europe/Berlin')).toEqual(occurrences(training, a, b));
    const yearly = ev({ start: '2028-02-29', end: '2028-03-01', allDay: true, repeat: 'yearly' });
    expect(occurrencesIn(yearly, local(2028, 1, 1), local(2031, 1, 1), 'Europe/Berlin')).toEqual(
      occurrences(yearly, local(2028, 1, 1), local(2031, 1, 1)),
    );
  });
});

describe('inRangesIn', () => {
  const ferien = [{ start: '2027-03-29', end: '2027-04-09' }];
  it('Ortsdatum der Zone zählt', () => {
    // 29.03. 03:00 UTC = in Berlin schon der 29., in New York noch der 28.
    expect(inRangesIn('2027-03-29T03:00:00.000Z', ferien, 'Europe/Berlin')).toBe(true);
    expect(inRangesIn('2027-03-29T03:00:00.000Z', ferien, 'America/New_York')).toBe(false);
    expect(inRangesIn('2027-04-09', ferien, 'America/New_York')).toBe(true);
  });
});
