import { describe, expect, it } from 'vitest';
import { dayKey, periodDays, periodLabel, shiftPeriod, timeRange, weekStartOf } from './date';
import type { CalendarEvent } from '../../shared/types';

const thu = new Date(2026, 11, 3, 15, 0); // Do, 3.12.2026

describe('Zeiträume', () => {
  it('Woche beginnt je nach Einstellung Mo oder So', () => {
    expect(dayKey(weekStartOf(thu, 1))).toBe('2026-11-30');
    expect(dayKey(weekStartOf(thu, 0))).toBe('2026-11-29');
  });

  it('liefert die Tage pro Ansicht', () => {
    expect(periodDays('week', thu).map(dayKey)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(periodDays('workweek', thu, 0)).toHaveLength(5);
    expect(dayKey(periodDays('workweek', thu, 0)[0])).toBe('2026-11-30'); // Mo–Fr immer ab Montag
    expect(periodDays('3day', thu).map(dayKey)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05']);
    const month = periodDays('month', thu);
    expect(month.length % 7).toBe(0);
    expect(dayKey(month[0])).toBe('2026-11-30');
  });

  it('blättert und beschriftet', () => {
    expect(dayKey(shiftPeriod('week', thu, 1))).toBe('2026-12-07');
    expect(dayKey(shiftPeriod('3day', thu, -1))).toBe('2026-11-30');
    expect(periodLabel('week', thu)).toBe('30.11. – 06.12.');
    expect(periodLabel('month', thu)).toBe('Dezember 2026');
  });
});

describe('timeRange', () => {
  const ev = (p: Partial<CalendarEvent>): CalendarEvent => ({ id: 'x', title: 'x', start: '', end: '', allDay: false, memberId: null, origin: 'local', calendarId: null, ...p });
  it('ganztägig, mehrtägig und mit Uhrzeit', () => {
    expect(timeRange(ev({ allDay: true, start: '2026-12-05', end: '2026-12-06' }))).toBe('Ganztägig');
    expect(timeRange(ev({ allDay: true, start: '2026-12-05', end: '2026-12-08' }))).toBe('5. Dez. – 7. Dez.');
    expect(timeRange(ev({ start: '2026-12-03T17:00:00.000Z', end: '2026-12-03T18:30:00.000Z' }))).toBe('18:00 – 19:30');
  });
});
