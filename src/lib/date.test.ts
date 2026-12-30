import { stripeColor } from './color';
import { describe, expect, it } from 'vitest';
import { asEvent, type LooseEvent } from '../../shared/testEvent';
import {
  clashLine,
  dayKey,
  dayTime,
  multiDay,
  eventPeople,
  eventVars,
  FAMILY_COLOR,
  eventsOn,
  mondayOf,
  onDay,
  periodDays,
  periodStart,
  compactLabel,
  periodLabel,
  headerLabel,
  segmentLabel,
  shiftPeriod,
  timeRange,
} from './date';
import type { Member } from '../../shared/types';
import type { CalendarEvent } from '../../shared/types';

const thu = new Date(2026, 11, 3, 15, 0); // Do, 3.12.2026

describe('Zeiträume (Woche immer Mo–So)', () => {
  it('Woche, 2 Wochen und Monat beginnen montags', () => {
    expect(dayKey(mondayOf(thu))).toBe('2026-11-30');
    expect(dayKey(mondayOf(new Date(2026, 11, 6)))).toBe('2026-11-30'); // Sonntag gehoert zur Woche davor
    expect(periodDays('week', thu).map(dayKey)).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    const two = periodDays('2week', thu);
    expect([two.length, dayKey(two[0]!), dayKey(two[13]!)]).toEqual([14, '2026-11-30', '2026-12-13']);
    const month = periodDays('month', thu);
    expect([month.length % 7, dayKey(month[0]!), dayKey(month.at(-1)!)]).toEqual([0, '2026-11-30', '2027-01-03']);
  });

  it('blättert und beschriftet', () => {
    expect(dayKey(shiftPeriod('week', thu, 1))).toBe('2026-12-07');
    expect(dayKey(shiftPeriod('2week', thu, 1))).toBe('2026-12-14');
    expect(dayKey(shiftPeriod('month', thu, -1))).toBe('2026-11-01');
    expect(periodLabel('week', thu)).toBe('30. Nov. – 6. Dez.');
    expect(periodLabel('2week', thu)).toBe('30. Nov. – 13. Dez.');
    expect(periodLabel('week', thu, true)).toBe('30.11.–6.12.');
    expect(periodLabel('week', new Date(2026, 11, 10), true)).toBe('7.–13.12.'); // selber Monat: Monat nur einmal
    expect(periodLabel('2week', new Date(2026, 11, 10), true)).toBe('7.–20.12.');
    expect(periodLabel('month', thu, true)).toBe('Dez. 2026');
    expect(periodLabel('month', thu)).toBe('Dezember 2026');
  });
  it('iPhone: Woche als KW statt Datum, Tag und Monat unverändert', () => {
    expect(compactLabel('week', thu)).toBe('KW 49');
    expect(compactLabel('2week', new Date(2026, 11, 10))).toBe('KW 50–51');
    expect(compactLabel('2week', new Date(2026, 11, 30))).toBe('KW 53–1'); // über den Jahreswechsel
    expect(compactLabel('day', thu)).toBe('Do. 3.12.');
    expect(compactLabel('month', thu)).toBe('Dez. 2026');
  });
  it('Kopfzeile: Kalenderwoche hinter dem Zeitraum – nicht im Monat, nicht am iPhone, nur wenn gewünscht', () => {
    expect(headerLabel('week', thu, false, true)).toBe('30. Nov. – 6. Dez. · KW 49');
    expect(headerLabel('day', thu, false, true)).toBe('Donnerstag, 3. Dezember · KW 49');
    expect(headerLabel('month', thu, false, true)).toBe('Dezember 2026');
    expect(headerLabel('week', thu, true, true)).toBe('30.11.–6.12. · KW 49'); // auch am kleineren iPad
    expect(headerLabel('week', thu, false, false)).toBe('30. Nov. – 6. Dez.');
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

describe('Woche ab heute (Gerät)', () => {
  const today = new Date(2026, 11, 3, 15); // Donnerstag
  it('Woche und 2 Wochen beginnen heute; Blättern in Schritten ab heute, auch rückwärts', () => {
    expect(periodDays('week', today, today).map(dayKey)).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ]);
    expect(periodDays('2week', today, today).length).toBe(14);
    const next = shiftPeriod('week', today, 1, today);
    expect(dayKey(next)).toBe('2026-12-10');
    expect(dayKey(periodStart('week', new Date(2026, 11, 9), today))).toBe('2026-12-03'); // Mittwoch danach: noch dieselbe Woche
    expect(dayKey(periodStart('week', new Date(2026, 11, 2), today))).toBe('2026-11-26'); // Tag davor: Woche davor
    expect(dayKey(shiftPeriod('2week', today, -1, today))).toBe('2026-11-19');
  });
  it('ohne „ab heute“ bleibt es Mo–So; Monat und Tag ändern sich nicht', () => {
    expect(dayKey(periodDays('week', today)[0]!)).toBe('2026-11-30');
    expect(periodDays('month', today, today)).toEqual(periodDays('month', today));
    expect(periodDays('day', today, today)).toEqual(periodDays('day', today));
    expect(periodLabel('week', today, true, today)).toBe('3.–9.12.');
  });
});

describe('timeRange', () => {
  const ev = (p: Partial<LooseEvent>): CalendarEvent =>
    asEvent({ id: 'x', title: 'x', start: '', end: '', allDay: false, memberIds: [], origin: 'local', calendarId: null, ...p });
  it('ganztägig, mehrtägig und mit Uhrzeit', () => {
    expect(timeRange(ev({ allDay: true, start: '2026-12-05', end: '2026-12-06' }))).toBe('Ganztägig');
    expect(timeRange(ev({ allDay: true, start: '2026-12-05', end: '2026-12-08' }))).toBe('5. Dez. – 7. Dez.');
    expect(timeRange(ev({ start: '2026-12-03T17:00:00.000Z', end: '2026-12-03T18:30:00.000Z' }))).toBe('18:00 – 19:30 Uhr');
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
  it('Farbe: eine Person ⇒ ihre; mehrere ⇒ neutral mit einem Abschnitt der Farbleiste je Person; alle ⇒ nur neutral', () => {
    const [a, b] = [
      { ...m('a', 'Mama'), color: '#94cafe' },
      { ...m('b', 'Papa'), color: '#80d6d0' },
    ];
    const all = [a, b];
    expect(eventVars(all, { memberIds: ['a', 'weg'] })).toEqual({ '--c': a.color, '--who-l': stripeColor(a.color) });
    expect(eventVars(all, { memberIds: [] })).toEqual({ '--c': FAMILY_COLOR });
    expect(eventVars(all, { memberIds: ['a', 'b'] })).toEqual({
      '--c': FAMILY_COLOR,
      '--who': `linear-gradient(to bottom, ${a.color} 0% 50%, ${b.color} 50% 100%)`,
      '--who-l': `linear-gradient(to bottom, ${stripeColor(a.color)} 0% 50%, ${stripeColor(b.color)} 50% 100%)`,
    });
  });
});

describe('Termine pro Tag', () => {
  const ev = (p: Partial<LooseEvent>): CalendarEvent =>
    asEvent({ id: p.title ?? 'x', title: 'x', start: '', end: '', allDay: false, memberIds: [], origin: 'local', calendarId: null, ...p });
  const day = new Date(2026, 11, 3);
  it('ganztägig zuerst, dann nach Uhrzeit; Termine über Mitternacht an beiden Tagen', () => {
    const list = [
      ev({ title: 'spät', start: new Date(2026, 11, 3, 20).toISOString(), end: new Date(2026, 11, 4, 1).toISOString() }),
      ev({ title: 'früh', start: new Date(2026, 11, 3, 8).toISOString(), end: new Date(2026, 11, 3, 9).toISOString() }),
      ev({ title: 'urlaub', allDay: true, start: '2026-12-02', end: '2026-12-04' }),
    ];
    expect(eventsOn(list, day).map((e) => e.title)).toEqual(['urlaub', 'früh', 'spät']);
    expect(onDay(list[0]!, new Date(2026, 11, 4))).toBe(true);
    expect(onDay(list[2]!, new Date(2026, 11, 4))).toBe(false); // Ende exklusiv
  });
});

describe('segmentLabel (Termin über Mitternacht)', () => {
  const e = { start: new Date(2026, 11, 3, 15, 0).toISOString(), end: new Date(2026, 11, 4, 13, 0).toISOString() };
  const day = (d: number) => [new Date(2026, 11, d).getTime(), new Date(2026, 11, d + 1).getTime()] as const;
  it('erster Tag „ab“, letzter Tag „bis“, dazwischen „ganzer Tag“', () => {
    expect(segmentLabel(e, ...day(3))).toBe('ab 15:00');
    expect(segmentLabel(e, ...day(4))).toBe('bis 13:00');
    expect(segmentLabel({ start: e.start, end: new Date(2026, 11, 6, 9).toISOString() }, ...day(4))).toBe('ganzer Tag');
    const one = { start: new Date(2026, 11, 3, 9).toISOString(), end: new Date(2026, 11, 3, 10, 30).toISOString() };
    expect(segmentLabel(one, ...day(3))).toBe('09:00 – 10:30');
    expect(segmentLabel(one, ...day(3), true)).toBe('09:00');
  });
  it('Überschneidung in Worten', () => {
    const yoga = { title: 'Yoga', start: new Date(2026, 11, 3, 17).toISOString(), end: new Date(2026, 11, 3, 18).toISOString() };
    // gleicher Tag: ohne Wochentag
    expect(clashLine(yoga, ['Nutzer 1'], new Date(2026, 11, 3, 17, 30))).toBe('Nutzer 1 hat da schon „Yoga“ (17:00–18:00)');
    expect(clashLine(yoga, ['Nutzer 1', 'Nutzer 2'], new Date(2026, 11, 3, 17, 30))).toBe(
      'Nutzer 1, Nutzer 2 haben da schon „Yoga“ (17:00–18:00)',
    );
    // anderer Tag (eigener Termin über Mitternacht): mit Wochentag
    expect(clashLine(yoga, ['Nutzer 1'], new Date(2026, 11, 2, 23))).toBe('Nutzer 1 hat da schon „Yoga“ (Do. 17:00–Do. 18:00)');
    expect(clashLine({ title: 'Reise', ...e }, ['Nutzer 1'], new Date(2026, 11, 3, 16))).toBe(
      'Nutzer 1 hat da schon „Reise“ (15:00–Fr. 13:00)',
    );
  });
});

describe('timeRange über mehrere Tage', () => {
  it('mit Wochentag und Datum, ohne doppelte Überschrift', () => {
    const e = {
      id: 'x',
      title: 'Reise',
      allDay: false,
      memberIds: [],
      origin: 'local',
      calendarId: null,
      start: new Date(2026, 11, 3, 15).toISOString(),
      end: new Date(2026, 11, 4, 13).toISOString(),
    } as LooseEvent as CalendarEvent;
    expect(timeRange(e)).toBe('Do. 3.12., 15:00 – Fr. 4.12., 13:00 Uhr');
    expect(multiDay(e)).toBe(true);
    expect(multiDay({ ...e, end: new Date(2026, 11, 3, 16).toISOString() })).toBe(false);
  });
});

describe('dayTime (Tagesliste am iPhone)', () => {
  const ev = (start: Date, end: Date): CalendarEvent =>
    asEvent({
      id: 'x',
      title: 'x',
      start: start.toISOString(),
      end: end.toISOString(),
      allDay: false,
      memberIds: [],
      origin: 'local',
      calendarId: null,
    });
  it('mehrtägig mit Uhrzeit: Beginn am ersten, Ende am letzten Tag, dazwischen ganztägig', () => {
    const trip = ev(new Date(2027, 0, 13, 8), new Date(2027, 0, 15, 18));
    expect(dayTime(trip, new Date(2027, 0, 13))).toEqual(['08:00', 'Beginn']);
    expect(dayTime(trip, new Date(2027, 0, 14))).toEqual([null, 'ganztägig']);
    expect(dayTime(trip, new Date(2027, 0, 15))).toEqual(['18:00', 'Ende']);
  });
  it('normaler Termin: von / bis', () => {
    expect(dayTime(ev(new Date(2027, 0, 13, 8), new Date(2027, 0, 13, 9, 30)), new Date(2027, 0, 13))).toEqual(['08:00', '09:30']);
  });
});
