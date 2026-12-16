import { describe, expect, it } from 'vitest';
import { asEvent, type LooseEvent } from './testEvent';
import type { CalendarEvent } from './types';
import { mergeDuplicates } from './mergeEvents';

const ev = (p: Partial<LooseEvent>): CalendarEvent =>
  asEvent({
    id: 'x',
    title: 'Training',
    start: '2026-12-07T15:30:00.000Z',
    end: '2026-12-07T16:45:00.000Z',
    allDay: false,
    memberIds: [],
    origin: 'feed',
    calendarId: 'a',
    calendarName: 'A',
    ...p,
  });

describe('mergeDuplicates', () => {
  it('gleicher Termin aus zwei Kalendern ⇒ einmal, Personen zusammengelegt (Familie zählt nicht als Person)', () => {
    const out = mergeDuplicates([
      ev({ id: '1', calendarId: 'a' }),
      ev({ id: '2', calendarId: 'b', memberIds: ['m-1'], location: 'Halle' }),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ memberIds: ['m-1'], location: 'Halle' });
  });

  it('Personen beider Kalender bleiben, ohne Doppelte; Titel ohne Rücksicht auf Groß/Klein und Leerzeichen', () => {
    const out = mergeDuplicates([
      ev({ id: '1', memberIds: ['m-1'] }),
      ev({ id: '2', calendarId: 'b', title: ' training ', memberIds: ['m-3', 'm-1'] }),
    ]);
    expect(out.map((e) => e.memberIds)).toEqual([['m-1', 'm-3']]);
  });

  it('bearbeitbarer (Google/Outlook/iCloud) schlägt den nur lesbaren Link', () => {
    const remote = { provider: 'google', accountId: 'acc', calendarId: 'c', eventId: 'e' } as unknown as CalendarEvent['remote'];
    const out = mergeDuplicates([ev({ id: '1' }), ev({ id: '2', origin: 'remote', calendarId: 'g', remote })]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: '2', origin: 'remote' });
  });

  it('bleibt getrennt: anderer Beginn, anderes Ende, eigene Termine, Feiertage, gleicher Kalender', () => {
    const list = [
      ev({ id: '1' }),
      ev({ id: '2', calendarId: 'b', start: '2026-12-07T15:45:00.000Z' }),
      ev({ id: '3', calendarId: 'b', end: '2026-12-07T17:00:00.000Z' }),
      ev({ id: '4', origin: 'local', calendarId: null }),
      ev({ id: '5', origin: 'holiday', calendarId: null }),
      ev({ id: '6', calendarId: 'a' }),
    ];
    expect(mergeDuplicates(list).map((e) => e.id)).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('mehrfach im selben Kalender + einmal im anderen ⇒ der andere wird mit dem ersten zusammengelegt', () => {
    const out = mergeDuplicates([
      ev({ id: '1' }),
      ev({ id: '2' }),
      ev({ id: '3' }),
      ev({ id: '4', calendarId: 'b', memberIds: ['m-1'] }),
      ev({ id: '5', calendarId: 'b' }),
    ]);
    expect(out.map((e) => e.id)).toEqual(['1', '2', '3']);
    expect(out[0]!.memberIds).toEqual(['m-1']);
  });

  it('sehr viele gleiche Termine aus einem Feed bleiben schnell (kein quadratischer Aufwand)', () => {
    const many = Array.from({ length: 50_000 }, (_, i) => ev({ id: String(i) }));
    const t = performance.now();
    expect(mergeDuplicates(many)).toHaveLength(50_000);
    expect(performance.now() - t).toBeLessThan(1000);
  });
});
