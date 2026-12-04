import { describe, expect, it } from 'vitest';
import { dayKey, eventPeople, eventsOn, mondayOf, onDay, periodDays, periodLabel, shiftPeriod, timeRange } from './date';
import type { Member } from '../../shared/types';
import type { CalendarEvent } from '../../shared/types';

const thu = new Date(2026, 11, 3, 15, 0); // Do, 3.12.2026

describe('Zeiträume (Woche immer Mo–So)', () => {
  it('Woche, 2 Wochen und Monat beginnen montags', () => {
    expect(dayKey(mondayOf(thu))).toBe('2026-11-30');
    expect(dayKey(mondayOf(new Date(2026, 11, 6)))).toBe('2026-11-30'); // Sonntag gehoert zur Woche davor
    expect(periodDays('week', thu).map(dayKey)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    const two = periodDays('2week', thu);
    expect([two.length, dayKey(two[0]), dayKey(two[13])]).toEqual([14, '2026-11-30', '2026-12-13']);
    const month = periodDays('month', thu);
    expect([month.length % 7, dayKey(month[0]), dayKey(month[month.length - 1])]).toEqual([0, '2026-11-30', '2027-01-03']);
  });

  it('blättert und beschriftet', () => {
    expect(dayKey(shiftPeriod('week', thu, 1))).toBe('2026-12-07');
    expect(dayKey(shiftPeriod('2week', thu, 1))).toBe('2026-12-14');
    expect(dayKey(shiftPeriod('month', thu, -1))).toBe('2026-11-01');
    expect(periodLabel('week', thu)).toBe('30.11. – 06.12.');
    expect(periodLabel('2week', thu)).toBe('30.11. – 13.12.');
    expect(periodLabel('week', thu, true)).toBe('30.11.–6.12.');
    expect(periodLabel('month', thu, true)).toBe('Dez. 2026');
    expect(periodLabel('month', thu)).toBe('Dezember 2026');
  });
  it('Tagesansicht: ein Tag, blättert tageweise, auch über Monats- und Jahresgrenzen', () => {
    expect(periodDays('day', thu).map(dayKey)).toEqual(['2026-12-03']);
    expect(dayKey(shiftPeriod('day', thu, 1))).toBe('2026-12-04');
    expect(dayKey(shiftPeriod('day', new Date(2026, 11, 31, 18), 1))).toBe('2027-01-01');
    expect(dayKey(shiftPeriod('day', new Date(2027, 2, 1), -1))).toBe('2027-02-28');
    expect(periodLabel('day', thu)).toBe('Donnerstag, 3. Dezember');
    expect(periodLabel('day', thu, true)).toBe('Do. 3.12.');
  });
});

describe('timeRange', () => {
  const ev = (p: Partial<CalendarEvent>): CalendarEvent => ({ id: 'x', title: 'x', start: '', end: '', allDay: false, memberIds: [], origin: 'local', calendarId: null, ...p });
  it('ganztägig, mehrtägig und mit Uhrzeit', () => {
    expect(timeRange(ev({ allDay: true, start: '2026-12-05', end: '2026-12-06' }))).toBe('Ganztägig');
    expect(timeRange(ev({ allDay: true, start: '2026-12-05', end: '2026-12-08' }))).toBe('5. Dez. – 7. Dez.');
    expect(timeRange(ev({ start: '2026-12-03T17:00:00.000Z', end: '2026-12-03T18:30:00.000Z' }))).toBe('18:00 – 19:30');
  });
});

describe('Beteiligte Personen', () => {
  const m = (id: string, name: string): Member => ({ id, name, color: '#ffffff', emoji: '🙂' });
  it('Beteiligte: alle Personen, ohne Doppelte und ohne gelöschte', () => {
    const all = [m('a', 'Mama'), m('b', 'Papa'), m('c', 'Kind')];
    expect(eventPeople(all, { memberIds: ['b', 'c'] }).map((x) => x.name)).toEqual(['Papa', 'Kind']);
    expect(eventPeople(all, { memberIds: ['a', 'a', 'weg'] }).map((x) => x.name)).toEqual(['Mama']);
    expect(eventPeople(all, { memberIds: [] })).toEqual([]);
  });
});

describe('Termine pro Tag', () => {
  const ev = (p: Partial<CalendarEvent>): CalendarEvent => ({ id: p.title ?? 'x', title: 'x', start: '', end: '', allDay: false, memberIds: [], origin: 'local', calendarId: null, ...p });
  const day = new Date(2026, 11, 3);
  it('ganztägig zuerst, dann nach Uhrzeit; Termine über Mitternacht an beiden Tagen', () => {
    const list = [
      ev({ title: 'spät', start: new Date(2026, 11, 3, 20).toISOString(), end: new Date(2026, 11, 4, 1).toISOString() }),
      ev({ title: 'früh', start: new Date(2026, 11, 3, 8).toISOString(), end: new Date(2026, 11, 3, 9).toISOString() }),
      ev({ title: 'urlaub', allDay: true, start: '2026-12-02', end: '2026-12-04' }),
    ];
    expect(eventsOn(list, day).map((e) => e.title)).toEqual(['urlaub', 'früh', 'spät']);
    expect(onDay(list[0], new Date(2026, 11, 4))).toBe(true);
    expect(onDay(list[2], new Date(2026, 11, 4))).toBe(false); // Ende exklusiv
  });
});
