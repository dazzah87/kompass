import { describe, expect, it } from 'vitest';
import { countdownText, countdowns, holidayIcon, sleepsLabel } from './countdown';

type E = Parameters<typeof countdowns>[0][number];
const ev = (over: Partial<E>): E => ({
  title: 'X',
  start: '2026-12-10',
  end: '2026-12-11',
  allDay: true,
  origin: 'local',
  memberIds: [],
  ...over,
});

describe('Countdown für Vorfreude', () => {
  const events = [
    ev({ title: 'Urlaub Ostsee', start: '2026-12-20', end: '2026-12-27', local: { vacation: true } as never }),
    ev({ title: 'Urlaub Papa', start: '2026-12-08', end: '2026-12-10', memberIds: ['papa'], local: { vacation: true } as never }), // nicht meins
    ev({ title: '🎂 Nutzer 3 wird 7', start: '2026-12-12', origin: 'birthday', memberIds: ['kind'] }),
    ev({ title: '🎂 Nutzer 2 wird 9', start: '2026-12-06', origin: 'birthday', memberIds: ['geschwister'] }),
    ev({ title: '🎒 Weihnachtsferien (BE)', start: '2026-12-21', end: '2027-01-03', origin: 'holiday', calendarName: 'Schulferien' }),
    ev({ title: '🎉 1. Weihnachtstag', start: '2026-12-25', origin: 'holiday', calendarName: 'Gesetzlicher Feiertag' }),
    ev({ title: 'Zahnarzt', start: '2026-12-07' }),
    ev({ title: 'Urlaub vorbei', start: '2026-11-01', end: '2026-11-08', local: { vacation: true } as never }),
  ];
  it('ohne eigene Person (Wand-iPad): Urlaub von jedem, Geburtstage mit Namen', () => {
    const list = countdowns(events, null, '2026-12-05', 9).map((c) => c.title);
    expect(list).toContain('Urlaub Papa');
    expect(list).toContain('Nutzer 3 wird 7');
    expect(countdowns(events, 'kind', '2026-12-05', 9).map((c) => c.title)).not.toContain('Urlaub Papa');
  });
  it('Urlaub (eigener/Familie), Geburtstage, Ferienbeginn – nächstes zuerst, höchstens 3', () => {
    expect(countdowns(events, 'kind', '2026-12-05')).toEqual([
      { title: 'Nutzer 2 wird 9', icon: '🎂', day: '2026-12-06', sleeps: 1 },
      { title: 'Mein Geburtstag', icon: '🎂', day: '2026-12-12', sleeps: 7 },
      { title: 'Urlaub Ostsee', icon: '🏖️', day: '2026-12-20', sleeps: 15 },
    ]);
    expect(countdowns(events, 'kind', '2026-12-05', 5).map((c) => c.title)).toContain('Weihnachtsferien');
    expect(countdowns(events, 'kind', '2026-12-05', 9, 10).map((c) => c.title)).toEqual(['Nutzer 2 wird 9', 'Mein Geburtstag']); // Horizont
  });
  it('Ferien-Symbol passt zur Jahreszeit: Weihnachtsferien ❄️ statt Sonne', () => {
    expect(countdowns(events, 'kind', '2026-12-05', 5).find((c) => c.title === 'Weihnachtsferien')?.icon).toBe('❄️');
    expect(['2027-02-01', '2027-03-29', '2027-05-18', '2027-07-08', '2027-10-04', '2027-12-23'].map(holidayIcon)).toEqual([
      '❄️',
      '🌷',
      '🌷',
      '🌞',
      '🍂',
      '❄️',
    ]);
  });
  it('höchstens drei Wochen voraus: 21-mal schlafen ja, 22 oder 56 nicht', () => {
    const far = [
      ['2027-01-22', 21],
      ['2027-01-23', 22],
      ['2027-02-26', 56],
    ].map(([start, n]) => ev({ title: `Ferien ${n}`, start: String(start), local: { countdown: true } as never }));
    expect(countdowns(far, 'kind', '2027-01-01').map((c) => c.sleeps)).toEqual([21]);
  });
  it('kindgerecht: heute / morgen / noch N-mal schlafen; vorlesbar', () => {
    expect([0, 1, 2, 4].map(sleepsLabel)).toEqual(['heute!', 'morgen!', 'übermorgen!', 'noch 4-mal schlafen']);
    expect(
      countdownText([
        { title: 'Urlaub Ostsee', icon: '🏖️', day: '', sleeps: 3 },
        { title: 'Mein Geburtstag', icon: '🎂', day: '', sleeps: 1 },
        { title: 'Oma kommt', icon: '🎉', day: '', sleeps: 2 },
      ]),
    ).toBe('Noch 3-mal schlafen bis Urlaub Ostsee. Morgen: Mein Geburtstag! Übermorgen: Oma kommt!');
  });
  it('Termine mit „Vorfreude“: für mich oder die ganze Familie, nicht für andere', () => {
    const joy = [
      ev({ title: 'Oma kommt', start: '2026-12-09', local: { countdown: true } as never }),
      ev({ title: 'Weihnachten', start: '2026-12-24', memberIds: ['kind'], local: { countdown: true } as never }),
      ev({ title: 'Papas Messe', start: '2026-12-08', memberIds: ['papa'], local: { countdown: true } as never }),
      ev({ title: 'Ohne Schalter', start: '2026-12-07' }),
    ];
    expect(countdowns(joy, 'kind', '2026-12-05')).toEqual([
      { title: 'Oma kommt', icon: '🎉', day: '2026-12-09', sleeps: 4 },
      { title: 'Weihnachten', icon: '🎉', day: '2026-12-24', sleeps: 19 },
    ]);
  });
  it('Termin mit Uhrzeit: zählt der Ortstag (nicht der Tag in Weltzeit)', () => {
    const flight = {
      title: 'Flug',
      start: '2027-07-09T22:30:00Z',
      end: '2027-07-10T03:00:00Z',
      allDay: false,
      origin: 'local' as const,
      memberIds: [],
      local: { vacation: true } as never,
      calendarName: '',
    };
    expect(countdowns([flight], 'k', '2027-07-07')).toEqual([{ title: 'Flug', icon: '🏖️', day: '2027-07-10', sleeps: 3 }]);
  });
});
