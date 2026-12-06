import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '../../shared/types';
import { holdAwake, inQuiet, nextUp, quietEnabled } from './quiet';

const ev = (title: string, start: string, p: Partial<CalendarEvent> = {}): CalendarEvent => ({ id: title, title, start, end: start, allDay: false, memberIds: [], origin: 'local', calendarId: null, ...p });

describe('inQuiet', () => {
  it('über Mitternacht und am Tag', () => {
    const q = { from: 22, to: 6 };
    expect([21, 22, 23, 0, 5, 6].map((h) => inQuiet(h, q))).toEqual([false, true, true, true, true, false]);
    expect(inQuiet(13, { from: 12, to: 14 })).toBe(true);
    expect(inQuiet(3, { from: 6, to: 6 })).toBe(false); // gleich = aus
  });
});

describe('quietEnabled', () => {
  it('auto nur am Wand-Display', () => {
    expect(quietEnabled('auto', 'display')).toBe(true);
    expect(quietEnabled('auto', 'member')).toBe(false);
    expect(quietEnabled('on', 'member')).toBe(true);
    expect(quietEnabled('off', 'display')).toBe(false);
  });
});

describe('holdAwake', () => {
  it('im Ruhemodus nie wach halten, sonst nach Geräte-Einstellung', () => {
    expect(holdAwake(true, false)).toBe(true);
    expect(holdAwake(true, true)).toBe(false); // nachts: automatische Sperre darf greifen
    expect(holdAwake(false, false)).toBe(false);
    expect(holdAwake(false, true)).toBe(false);
  });
});

describe('nextUp', () => {
  const list = [
    ev('Schule', new Date(2026, 2, 11, 7, 45).toISOString()),
    ev('Zahnarzt', new Date(2026, 2, 11, 15, 0).toISOString()),
    ev('Ausflug', '2026-03-11', { allDay: true }),
    ev('Feiertag', '2026-03-11', { allDay: true, origin: 'holiday' }),
    ev('Heute früh', new Date(2026, 2, 10, 7, 0).toISOString()),
  ];
  it('abends: erster Termin morgen (mit Uhrzeit vor ganztägig)', () => {
    expect(nextUp(list, new Date(2026, 2, 10, 22, 0))).toMatchObject({ e: { title: 'Schule' }, day: 'morgen' });
  });
  it('nachts nach Mitternacht: heute; schon vorbei zählt nicht', () => {
    expect(nextUp(list, new Date(2026, 2, 11, 2, 0))).toMatchObject({ e: { title: 'Schule' }, day: 'heute' });
    expect(nextUp(list, new Date(2026, 2, 11, 8, 0))).toMatchObject({ e: { title: 'Zahnarzt' }, day: 'heute' });
  });
  it('nur Ganztägiges oder nichts', () => {
    expect(nextUp([list[2]!], new Date(2026, 2, 10, 22, 0))).toMatchObject({ e: { title: 'Ausflug' } });
    expect(nextUp([], new Date(2026, 2, 10, 22, 0))).toBeNull();
  });
});
