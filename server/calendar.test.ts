import { describe, expect, it } from 'vitest';
import { eventsFromIcs, normalizeFeedUrl } from './calendar';

const ICS = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//test//EN
BEGIN:VEVENT
UID:daily@test
DTSTAMP:20260101T000000Z
DTSTART;TZID=Europe/Berlin:20261201T180000
DTEND;TZID=Europe/Berlin:20261201T190000
RRULE:FREQ=DAILY;COUNT=10
SUMMARY:Training
LOCATION:Halle
END:VEVENT
BEGIN:VEVENT
UID:allday@test
DTSTAMP:20260101T000000Z
DTSTART;VALUE=DATE:20261205
DTEND;VALUE=DATE:20261207
SUMMARY:Urlaub
END:VEVENT
BEGIN:VEVENT
UID:cancel@test
DTSTAMP:20260101T000000Z
DTSTART:20261203T100000Z
DTEND:20261203T110000Z
STATUS:CANCELLED
SUMMARY:Abgesagt
END:VEVENT
END:VCALENDAR`;

const src = { id: 'c1', name: 'Gmail Nutzer 2', memberId: 'm-2' };

describe('eventsFromIcs', () => {
  const events = eventsFromIcs(ICS, src, new Date('2026-12-01T00:00:00Z'), new Date('2026-12-08T00:00:00Z'));

  it('löst Wiederholungen im Zeitraum auf (Zeitzone beachtet)', () => {
    const training = events.filter((e) => e.title === 'Training');
    expect(training).toHaveLength(7);
    expect(training[0].start).toBe('2026-12-01T17:00:00.000Z'); // 18:00 Berlin = 17:00 UTC
    expect(training[0].location).toBe('Halle');
  });

  it('liefert Ganztägiges als Datum mit exklusivem Ende', () => {
    const u = events.find((e) => e.title === 'Urlaub')!;
    expect(u).toMatchObject({ allDay: true, start: '2026-12-05', end: '2026-12-07' });
  });

  it('übernimmt Person, Herkunft und lässt Abgesagtes weg', () => {
    expect(events.every((e) => e.memberId === 'm-2' && e.origin === 'feed' && e.calendarName === 'Gmail Nutzer 2')).toBe(true);
    expect(events.some((e) => e.title === 'Abgesagt')).toBe(false);
  });
});

describe('normalizeFeedUrl', () => {
  it('wandelt webcal:// in https:// um', () => {
    expect(normalizeFeedUrl('webcal://example.com/a.ics').protocol).toBe('https:');
  });
  it('lehnt unsichere Protokolle ab', () => {
    expect(() => normalizeFeedUrl('http://example.com/a.ics')).toThrow();
    expect(() => normalizeFeedUrl('file:///etc/passwd')).toThrow();
  });
});
