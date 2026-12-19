import { describe, expect, it } from 'vitest';
import { eventsFromIcs } from '../ical';
import { addExdate, buildIcs, fold, icsText, wallTime } from './ics';
import { toRRule } from './rrule';

const TZ = 'Europe/Berlin';
const src = { id: 'c', name: 'Test', memberIds: [] };
const range = [new Date('2026-12-01T00:00:00Z'), new Date('2027-01-31T00:00:00Z')] as const;

describe('RRULE', () => {
  it.each([
    ['none', null, false, null],
    ['weekly', null, false, 'FREQ=WEEKLY'],
    ['biweekly', '2027-03-31', false, 'FREQ=WEEKLY;INTERVAL=2;UNTIL=20270331T215959Z'],
    ['weekly', '2026-12-06', false, 'FREQ=WEEKLY;UNTIL=20261206T225959Z'],
    ['yearly', '2030-01-01', true, 'FREQ=YEARLY;UNTIL=20300101'],
    ['monthly', null, true, 'FREQ=MONTHLY'],
    ['daily', null, false, 'FREQ=DAILY'],
  ] as const)('%s bis %s', (repeat, until, allDay, out) => expect(toRRule(repeat, until, allDay, TZ)).toBe(out));
});

describe('iCal schreiben', () => {
  it('maskiert Text und faltet lange Zeilen (auch Umlaute)', () => {
    expect(icsText('A;B,C\\D\nE')).toBe('A\\;B\\,C\\\\D\\nE');
    const folded = fold('SUMMARY:' + 'ä'.repeat(60));
    expect(folded.split('\r\n ').every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
    expect(folded.replace(/\r\n /g, '')).toBe('SUMMARY:' + 'ä'.repeat(60));
  });

  it('Einzeltermin: Rundreise schreiben -> lesen ergibt denselben Termin', () => {
    const ics = buildIcs(
      'u1@kompass',
      {
        title: 'Arzt; Kontrolle',
        start: '2026-12-04T09:00:00.000Z',
        end: '2026-12-04T10:00:00.000Z',
        allDay: false,
        location: 'Praxis',
        notes: 'Karte\nmitnehmen',
        repeat: 'none',
        repeatUntil: null,
      },
      TZ,
    );
    const [e] = eventsFromIcs(ics, src, ...range);
    expect(e).toMatchObject({
      title: 'Arzt; Kontrolle',
      start: '2026-12-04T09:00:00.000Z',
      end: '2026-12-04T10:00:00.000Z',
      location: 'Praxis',
    });
  });

  it('Serie in Ortszeit: bleibt nach der Zeitumstellung um 17 Uhr', () => {
    const ics = buildIcs(
      'u2',
      {
        title: 'Training',
        start: '2027-03-22T16:00:00.000Z',
        end: '2027-03-22T17:00:00.000Z',
        allDay: false,
        repeat: 'weekly',
        repeatUntil: '2027-04-05',
        location: '',
        notes: '',
      },
      TZ,
    );
    expect(ics).toContain('DTSTART;TZID=Europe/Berlin:20270322T170000');
    const ev = eventsFromIcs(ics, src, new Date('2027-03-20T00:00:00Z'), new Date('2027-04-30T00:00:00Z'));
    expect(ev.map((x) => wallTime(x.start, TZ).slice(9, 13))).toEqual(['1700', '1700', '1700']);
  });

  it('ganztägig + jährlich (Geburtstag)', () => {
    const ics = buildIcs(
      'u3',
      { title: 'Geburtstag', start: '2020-12-24', end: '2020-12-25', allDay: true, repeat: 'yearly', repeatUntil: null },
      TZ,
    );
    expect(eventsFromIcs(ics, src, ...range)).toMatchObject([{ allDay: true, start: '2026-12-24', end: '2026-12-25' }]);
  });

  it('EXDATE lässt genau ein Vorkommen aus (UTC-, TZID- und Datums-Form)', () => {
    const weekly = (start: string, allDay = false) =>
      buildIcs(
        's',
        {
          title: 'S',
          start,
          end: allDay ? '2026-12-03' : new Date(Date.parse(start) + 3600_000).toISOString(),
          allDay,
          repeat: 'weekly',
          repeatUntil: null,
        },
        TZ,
      );
    const zoned = addExdate(weekly('2026-12-02T16:00:00.000Z'), '2026-12-09T16:00:00.000Z', false);
    expect(zoned).toContain('EXDATE;TZID=Europe/Berlin:20261209T170000');
    expect(eventsFromIcs(zoned, src, new Date('2026-12-01'), new Date('2026-12-20')).map((e) => e.start.slice(0, 10))).toEqual([
      '2026-12-02',
      '2026-12-16',
    ]);
    const days = addExdate(weekly('2026-12-02', true), '2026-12-09', true);
    expect(days).toContain('EXDATE;VALUE=DATE:20261209');
  });
});
