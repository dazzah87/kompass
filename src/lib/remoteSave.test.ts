import { describe, expect, it } from 'vitest';
import type { CalendarEvent, EventInput } from '../../shared/types';
import { remoteChanges } from './remoteSave';

const e: CalendarEvent = {
  id: 'acc1:g1',
  title: 'Fußball',
  start: '2026-12-05T18:30:00Z',
  end: '2026-12-05T20:30:00Z',
  allDay: false,
  location: 'Stadion',
  memberIds: ['m-1'],
  origin: 'remote',
  calendarId: 'primary',
  remote: { accountId: 'acc1', calendarId: 'primary', eventId: 'g1', recurring: false },
};
// So kommt es aus dem Formular (formToInput): Zeiten mit Millisekunden, leere Notiz als ''
const v = (over: Partial<EventInput> = {}): EventInput => ({
  title: 'Fußball',
  start: '2026-12-05T18:30:00.000Z',
  end: '2026-12-05T20:30:00.000Z',
  allDay: false,
  location: 'Stadion',
  notes: '',
  memberIds: ['m-1'],
  repeat: 'none',
  repeatUntil: null,
  ...over,
});

describe('Online-Termin speichern', () => {
  it('nichts geändert ⇒ nichts zu tun (gleiche Zeit, andere Schreibweise; leere Notiz)', () => {
    expect(remoteChanges(e, v())).toEqual({ google: false, people: false });
  });

  it('nur „Für wen?“ geändert ⇒ nur in Kompass, nichts an Google', () => {
    expect(remoteChanges(e, v({ memberIds: ['m-3', 'm-1'] }))).toEqual({ google: false, people: true });
    expect(remoteChanges(e, v({ memberIds: [] }))).toEqual({ google: false, people: true });
  });

  it('Reihenfolge der Personen zählt nicht', () => {
    expect(remoteChanges({ ...e, memberIds: ['m-1', 'm-3'] }, v({ memberIds: ['m-3', 'm-1'] })).people).toBe(false);
  });

  it('Titel, Zeit, Ort oder Notiz geändert ⇒ an Google', () => {
    for (const over of [
      { title: 'Training' },
      { start: '2026-12-05T19:00:00.000Z' },
      { end: '2026-12-05T21:00:00.000Z' },
      { location: '' },
      { notes: 'Schal mitnehmen' },
      { allDay: true, start: '2026-12-05', end: '2026-12-06' },
    ]) {
      expect(remoteChanges(e, v(over)).google).toBe(true);
    }
  });
});
