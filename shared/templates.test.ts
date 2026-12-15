import { describe, expect, it } from 'vitest';
import { buildTemplates, matchTemplates } from './templates.ts';

const now = new Date('2026-12-15T12:00:00Z');
const ev = (title: string, start: string, min = 60, extra: object = {}) => ({
  title,
  start,
  end: new Date(Date.parse(start) + min * 60_000).toISOString(),
  allDay: false,
  memberIds: ['m-3'],
  ...extra,
});

describe('Vorschläge aus bisherigen Terminen', () => {
  it('ein Eintrag je Titel, häufige zuerst; Muster = jüngster vergangener Termin', () => {
    const list = buildTemplates(
      [
        ev('⚽ Fußball', '2026-12-01T16:00:00Z', 90, { location: 'Sportplatz alt' }),
        ev('⚽ fußball ', '2026-12-08T16:00:00Z', 90, { location: 'Sportplatz' }),
        ev('⚽ Fußball', '2026-12-22T16:00:00Z', 30, { location: 'Halle' }), // künftig: nicht das Muster
        ev('Elternabend', '2026-11-20T18:00:00Z', 120, { memberIds: ['m-2'] }),
      ],
      now,
    );
    expect(list.map((t) => [t.title, t.count, t.minutes, t.location])).toEqual([
      ['⚽ fußball', 3, 90, 'Sportplatz'],
      ['Elternabend', 1, 120, ''],
    ]);
  });

  it('nur künftige Termine ⇒ der nächste ist das Muster', () => {
    const [t] = buildTemplates([ev('Kinderarzt', '2027-01-20T08:00:00Z', 45), ev('Kinderarzt', '2027-01-10T08:00:00Z', 30)], now);
    expect(t!.minutes).toBe(30);
  });

  it('ohne Feiertage, Geburtstage, Urlaub und leere Titel; ganztägig in ganzen Tagen', () => {
    const list = buildTemplates(
      [
        ev('Weihnachten', '2026-12-25T00:00:00Z', 1440, { origin: 'holiday' }),
        ev('Geburtstag Nutzer 1', '2026-12-02T00:00:00Z', 1440, { origin: 'birthday' }),
        ev('Urlaub', '2026-12-02T00:00:00Z', 1440, { vacation: true }),
        ev('🎄', '2026-12-02T00:00:00Z'),
        ev('Klassenfahrt', '2026-10-05T00:00:00Z', 3 * 1440, { allDay: true }),
      ],
      now,
    );
    expect(list.map((t) => [t.title, t.allDay, t.minutes])).toEqual([['Klassenfahrt', true, 4320]]);
  });

  it('hält die Obergrenze ein', () => {
    expect(
      buildTemplates(
        Array.from({ length: 10 }, (_, i) => ev(`T${i}`, '2026-12-01T10:00:00Z')),
        now,
        4,
      ),
    ).toHaveLength(4);
  });

  it('passt auf Wortanfänge, ab zwei Zeichen, ohne den genau getippten Titel', () => {
    const list = buildTemplates(
      [ev('⚽ Fußball-Training', '2026-12-01T16:00:00Z'), ev('Elternabend', '2026-12-01T18:00:00Z'), ev('Fußball', '2026-12-02T16:00:00Z')],
      now,
    );
    expect(matchTemplates(list, 'tr').map((t) => t.title)).toEqual(['⚽ Fußball-Training']);
    expect(matchTemplates(list, 'fu').map((t) => t.title)).toEqual(['Fußball', '⚽ Fußball-Training']); // jüngster zuerst
    expect(matchTemplates(list, 'f')).toEqual([]);
    expect(matchTemplates(list, 'abend')).toEqual([]); // nur Wortanfänge
    expect(matchTemplates(list, 'fußball').map((t) => t.title)).toEqual(['⚽ Fußball-Training']);
    expect(matchTemplates(list, 'ELTERN').map((t) => t.title)).toEqual(['Elternabend']);
  });
});
