// Eigene Termine als Kalender-Einträge: Erinnerung je Termin für den Hinweis oben (geprüft wie beim Versand).
import { describe, expect, it } from 'vitest';
import type { LocalEvent } from '../shared/types.ts';
import { localEvents } from './calendar.ts';

const ev = (p: Partial<LocalEvent>): LocalEvent => ({
  id: 'l1',
  title: 'Zahnarzt',
  start: '2026-12-10T09:00:00.000Z',
  end: '2026-12-10T10:00:00.000Z',
  allDay: false,
  memberIds: [],
  repeat: 'none',
  repeatUntil: null,
  skip: [],
  createdBy: null,
  updatedAt: '',
  ...p,
});
const range = [new Date('2026-12-09T00:00:00.000Z'), new Date('2026-12-12T00:00:00.000Z')] as const;

describe('localEvents: Erinnerung', () => {
  it('passende Wahl erscheint am Eintrag; keine, unpassende oder fehlende nicht', () => {
    expect(localEvents([ev({ reminders: [1440] })], ...range)[0]!.reminders).toEqual([1440]);
    expect(localEvents([ev({ reminders: [] })], ...range)[0]!.reminders).toBeUndefined();
    expect(localEvents([ev({ reminders: [360] })], ...range)[0]!.reminders).toBeUndefined(); // ganztags-Wert bei Uhrzeit
    expect(localEvents([ev({})], ...range)[0]!.reminders).toBeUndefined();
  });
});
