import { describe, expect, it } from 'vitest';
import { eventsFromIcs } from './ical';
import { normalizeFeedUrl } from './net';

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
DESCRIPTION:Turnbeutel\\nTrinkflasche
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

const src = { id: 'c1', name: 'Gmail Nutzer 2', memberIds: ['m-2'] };

describe('eventsFromIcs', () => {
  const events = eventsFromIcs(ICS, src, new Date('2026-12-01T00:00:00Z'), new Date('2026-12-08T00:00:00Z'));

  it('löst Wiederholungen im Zeitraum auf (Zeitzone beachtet)', () => {
    const training = events.filter((e) => e.title === 'Training');
    expect(training).toHaveLength(7);
    expect(training[0]!.start).toBe('2026-12-01T17:00:00.000Z'); // 18:00 Berlin = 17:00 UTC
    expect(training[0]!.location).toBe('Halle');
    expect(training[0]!.notes).toBe('Turnbeutel\nTrinkflasche'); // Notiz (DESCRIPTION) wird angezeigt
  });

  it('liefert Ganztägiges als Datum mit exklusivem Ende', () => {
    const u = events.find((e) => e.title === 'Urlaub')!;
    expect(u).toMatchObject({ allDay: true, start: '2026-12-05', end: '2026-12-07' });
  });

  it('übernimmt Person, Herkunft und lässt Abgesagtes weg', () => {
    expect(events.every((e) => e.memberIds[0] === 'm-2' && e.origin === 'feed' && e.calendarName === 'Gmail Nutzer 2')).toBe(true);
    expect(events.some((e) => e.title === 'Abgesagt')).toBe(false);
  });
});

// Outlook/Microsoft 365 nutzt Windows-Zeitzonennamen, Ausnahmen (EXDATE) und verschobene Einzeltermine (RECURRENCE-ID)
const OUTLOOK = `BEGIN:VCALENDAR
METHOD:PUBLISH
PRODID:Microsoft Exchange Server 2010
VERSION:2.0
BEGIN:VTIMEZONE
TZID:W. Europe Standard Time
BEGIN:STANDARD
DTSTART:16010101T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0100
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010101T020000
TZOFFSETFROM:+0100
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VEVENT
UID:o1
DTSTART;TZID=W. Europe Standard Time:20261207T090000
DTEND;TZID=W. Europe Standard Time:20261207T100000
RRULE:FREQ=WEEKLY;BYDAY=MO;COUNT=4
EXDATE;TZID=W. Europe Standard Time:20261214T090000
SUMMARY:Teammeeting
DTSTAMP:20261201T000000Z
END:VEVENT
BEGIN:VEVENT
UID:o1
RECURRENCE-ID;TZID=W. Europe Standard Time:20261221T090000
DTSTART;TZID=W. Europe Standard Time:20261221T110000
DTEND;TZID=W. Europe Standard Time:20261221T120000
SUMMARY:Teammeeting (verschoben)
DTSTAMP:20261201T000000Z
END:VEVENT
END:VCALENDAR`;

// iCloud: Apple-Zeitzone, ganztaegige Serie (Geburtstag), Zeilenumbruch (Folding) im Titel
const ICLOUD = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Apple Inc.//macOS 15//EN
BEGIN:VEVENT
UID:a1
DTSTAMP:20260101T000000Z
DTSTART;VALUE=DATE:20200517
DTEND;VALUE=DATE:20200518
RRULE:FREQ=YEARLY
SUMMARY:Geburtstag von einer sehr langen Beschreibung die umbrochen
  wird
END:VEVENT
END:VCALENDAR`;

describe('Anbieter-Formate', () => {
  it('Outlook: Windows-Zeitzone, Ausnahme, verschobener Termin', () => {
    const e = eventsFromIcs(OUTLOOK, src, new Date('2026-12-01T00:00:00Z'), new Date('2027-01-10T00:00:00Z'));
    expect(e.map((x) => [x.title, x.start])).toEqual([
      ['Teammeeting', '2026-12-07T08:00:00.000Z'],
      ['Teammeeting (verschoben)', '2026-12-21T10:00:00.000Z'],
      ['Teammeeting', '2026-12-28T08:00:00.000Z'],
    ]);
  });

  it('iCloud: jährlicher Geburtstag, umbrochener Titel', () => {
    const e = eventsFromIcs(ICLOUD, src, new Date('2027-01-01T00:00:00Z'), new Date('2027-12-31T00:00:00Z'));
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ allDay: true, start: '2027-05-17', end: '2027-05-18' });
    expect(e[0]!.title).toBe('Geburtstag von einer sehr langen Beschreibung die umbrochen wird');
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

describe('Kalender-Abo mit Link zum Termin (z. B. SpielerPlus)', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:training.1',
    'DTSTAMP:20261206T092650Z',
    'SUMMARY:Training',
    'DESCRIPTION:https://www.spielerplus.de/training/view?id=1',
    'URL:https://www.spielerplus.de/training/view?id=1',
    'DTSTART;TZID=Europe/Berlin:20261207T163000',
    'DTEND;TZID=Europe/Berlin:20261207T174500',
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:x.2',
    'DTSTAMP:20261206T092650Z',
    'SUMMARY:Böser Link',
    'URL:javascript:alert(1)',
    'DTSTART;TZID=Europe/Berlin:20261208T100000',
    'DTEND;TZID=Europe/Berlin:20261208T110000',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  it('übernimmt den https-Link; anderes fällt weg; Ortszeit stimmt', () => {
    const [a, b] = eventsFromIcs(
      ics,
      { id: 'c-sp', name: 'Verein', memberIds: [] },
      new Date('2026-12-01T00:00:00Z'),
      new Date('2026-12-31T00:00:00Z'),
    );
    expect(a).toMatchObject({
      title: 'Training',
      link: 'https://www.spielerplus.de/training/view?id=1',
      start: '2026-12-07T15:30:00.000Z',
    });
    expect(b!.link).toBeUndefined();
  });
});

describe('eventsFromIcs – einzeln abgesagter Serientermin', () => {
  it('lässt die abgesagte Ausnahme weg, die übrigen Termine der Serie bleiben', () => {
    const ics = `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:serie-1
DTSTAMP:20270101T000000Z
DTSTART:20270104T090000Z
DTEND:20270104T100000Z
RRULE:FREQ=DAILY;COUNT=3
SUMMARY:Serie
END:VEVENT
BEGIN:VEVENT
UID:serie-1
DTSTAMP:20270101T000000Z
RECURRENCE-ID:20270105T090000Z
DTSTART:20270105T090000Z
DTEND:20270105T100000Z
STATUS:CANCELLED
SUMMARY:Serie
END:VEVENT
END:VCALENDAR`;
    const list = eventsFromIcs(ics, src, new Date('2027-01-01T00:00:00Z'), new Date('2027-01-10T00:00:00Z'));
    expect(list.map((e) => e.start)).toEqual(['2027-01-04T09:00:00.000Z', '2027-01-06T09:00:00.000Z']);
  });
});
