import { describe, expect, it } from 'vitest';
import { asEvent, type LooseEvent } from './testEvent';
import { clash, conflictIds, conflictsFor } from './conflicts.ts';
import type { CalendarEvent } from './types.ts';

const ev = (id: string, from: string, to: string, memberIds: string[], p: Partial<LooseEvent> = {}): CalendarEvent =>
  asEvent({
    id,
    title: id,
    start: `2026-03-10T${from}:00.000Z`,
    end: `2026-03-10T${to}:00.000Z`,
    allDay: false,
    memberIds,
    origin: 'local',
    calendarId: null,
    ...p,
  });

describe('clash', () => {
  it('ueberlappend + gemeinsame Person', () => {
    expect(clash(ev('a', '10:00', '11:00', ['m1']), ev('b', '10:30', '11:30', ['m1', 'm2']))).toBe(true);
    expect(clash(ev('a', '10:00', '11:00', ['m1']), ev('b', '11:00', '12:00', ['m1']))).toBe(false); // direkt danach
    expect(clash(ev('a', '10:00', '11:00', ['m1']), ev('b', '10:30', '11:30', ['m2']))).toBe(false); // andere Person
    expect(clash(ev('a', '10:00', '11:00', []), ev('b', '10:30', '11:30', ['m1']))).toBe(false); // Familie: kein Konflikt
  });
});

describe('conflictsFor', () => {
  const day = [
    ev('yoga', '17:00', '18:00', ['m2']),
    ev('feier', '00:00', '00:00', ['m2'], { allDay: true }),
    ev('fe', '17:00', '18:00', ['m2'], { origin: 'holiday' }),
  ];
  it('findet nur echte Termine derselben Person', () => {
    expect(conflictsFor(ev('neu', '17:30', '18:30', ['m2']), day).map((e) => e.id)).toEqual(['yoga']);
    expect(conflictsFor(ev('neu', '17:30', '18:30', ['m2'], { allDay: true }), day)).toEqual([]);
  });
  it('der bearbeitete Termin selbst (auch als Serie) zaehlt nicht', () => {
    expect(conflictsFor(ev('neu', '17:30', '18:30', ['m2']), day, { id: 'yoga' })).toEqual([]);
    expect(
      conflictsFor(
        ev('neu', '17:30', '18:30', ['m2']),
        [ev('yoga:2026-03-10', '17:00', '18:00', ['m2'], { local: { id: 'L' } as never })],
        { localId: 'L' },
      ),
    ).toEqual([]);
  });
});

describe('conflictIds', () => {
  it('markiert beide Seiten, nicht denselben Termin aus zwei Kalendern', () => {
    const list = [
      ev('a', '10:00', '12:00', ['m1']),
      ev('b', '11:00', '11:30', ['m1']),
      ev('c', '13:00', '14:00', ['m1']),
      ev('d', '13:00', '14:00', ['m1'], { title: 'c' }),
    ];
    expect([...conflictIds(list)].sort()).toEqual(['a', 'b']);
  });
});
