import { describe, expect, it } from 'vitest';
import { asEvent, type LooseEvent } from './testEvent';
import type { ReminderUser } from './reminders.ts';
import type { CalendarEvent } from './types.ts';
import { previewDue, weekPreview } from './weekPreview.ts';
import { zonedTime } from './zone.ts';

const TZ = 'Europe/Berlin';
const ev = (title: string, start: string, p: Partial<LooseEvent> = {}): CalendarEvent =>
  asEvent({
    id: title,
    title,
    start,
    end: start,
    allDay: false,
    memberIds: ['m-1'],
    origin: 'local',
    calendarId: null,
    ...p,
  });
const u: ReminderUser = { id: 'u1', memberId: 'm-1', reminders: { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true } };

describe('previewDue', () => {
  const sun = zonedTime('2026-12-06', '18:00', TZ);
  it('Sonntag 18:00 ⇒ Montag der kommenden Woche', () => {
    expect(previewDue(sun - 60_000, sun, TZ)).toBe('2026-12-07');
    expect(previewDue(sun, sun + 60_000, TZ)).toBeNull();
    expect(previewDue(sun - 7 * 86_400_000 - 60_000, sun - 7 * 86_400_000 + 60_000 * 60, TZ)).toBeNull(); // zu lange her
    const sat = zonedTime('2026-12-05', '18:00', TZ);
    expect(previewDue(sat - 60_000, sat, TZ)).toBeNull();
  });
});

describe('weekPreview', () => {
  it('zählt, zeigt die ersten drei, ohne Feiertage und fremde Termine', () => {
    const list = [
      ev('Elternabend', '2026-12-09T18:00:00.000Z'),
      ev('Fußball', '2026-12-07T16:00:00.000Z'),
      ev('Ausflug', '2026-12-10', { allDay: true }),
      ev('Zahnarzt', '2026-12-11T09:30:00.000Z'),
      ev('Feiertag', '2026-12-08', { allDay: true, origin: 'holiday' }),
      ev('Yoga', '2026-12-08T17:00:00.000Z', { memberIds: ['m-2'] }),
      ev('Letzte Woche', '2026-12-04T17:00:00.000Z'),
    ];
    expect(weekPreview(list, u, '2026-12-07', TZ)).toEqual({
      title: 'Deine Woche ab Mo, 07.12.',
      body: '4 Termine · Mo 17:00 Fußball · Mi 19:00 Elternabend · Do Ausflug · +1 weitere',
      url: '/',
      tag: 'woche-2026-12-07',
    });
  });
  it('ruhige Woche', () => {
    expect(weekPreview([], u, '2026-12-07', TZ).body).toBe('Keine Termine – eine ruhige Woche.');
    expect(weekPreview([ev('A', '2026-12-07T16:00:00.000Z')], u, '2026-12-07', TZ).body).toBe('1 Termin · Mo 17:00 A');
  });
});

describe('previewDue mit eigener Uhrzeit', () => {
  it('z. B. Sonntag 9:00', () => {
    const at = zonedTime('2026-12-06', '09:00', TZ);
    expect(previewDue(at - 60_000, at, TZ, '09:00')).toBe('2026-12-07');
    expect(previewDue(at - 60_000, at, TZ, '18:00')).toBeNull();
  });
});
