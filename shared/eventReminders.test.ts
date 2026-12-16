import { describe, expect, it } from 'vitest';
import { beginOf, leadsFor, MAX_EVENT_LEAD, parseEventReminders } from './eventReminders.ts';

describe('parseEventReminders', () => {
  it('nur erlaubte Werte je Art, sortiert, ohne Doppelte, höchstens zwei', () => {
    expect(parseEventReminders([60, 15, 60, 5], false)).toEqual([5, 15]);
    expect(parseEventReminders([360, 900], true)).toEqual([360, 900]);
    expect(parseEventReminders([360], false)).toBeUndefined(); // ganztags-Wert bei Uhrzeit
    expect(parseEventReminders([15], true)).toBeUndefined();
  });

  it('[] = keine, kein Feld/null = wie eingestellt', () => {
    expect(parseEventReminders([], false)).toEqual([]);
    expect(parseEventReminders(undefined, false)).toBeUndefined();
    expect(parseEventReminders(null, true)).toBeUndefined();
    expect(parseEventReminders('15', false)).toBeUndefined();
  });

  it('längster Vorlauf: zwei Tage vorher 18 Uhr', () => {
    expect(MAX_EVENT_LEAD).toBe(1800);
  });
});

describe('leadsFor', () => {
  const local = (reminders?: number[], allDay = false) => ({ allDay, origin: 'local', local: { reminders } });
  it('eigene Wahl vor dem Login, [] heißt keine', () => {
    expect(leadsFor(local([30, 1440]), 15)).toEqual([30, 1440]);
    expect(leadsFor(local([]), 15)).toEqual([]);
    expect(leadsFor(local(), 15)).toEqual([15]);
  });
  it('ganztags nur mit eigener Wahl; Online-Termine immer wie im Login', () => {
    expect(leadsFor(local(undefined, true), 15)).toEqual([]);
    expect(leadsFor(local([360], true), 15)).toEqual([360]);
    expect(leadsFor({ allDay: false, origin: 'feed', local: { reminders: [] } }, 15)).toEqual([15]);
  });
  it('kaputter gespeicherter Wert ⇒ wie eingestellt statt Absturz der Prüfrunde', () => {
    for (const bad of [{}, '15', [7], null])
      expect(leadsFor({ allDay: false, origin: 'local', local: { reminders: bad } }, 15)).toEqual([15]);
  });
});

describe('beginOf', () => {
  it('ganztags: Mitternacht in der Ortszeit (auch zur Sommerzeit)', () => {
    expect(new Date(beginOf({ start: '2026-12-10', allDay: true }, 'Europe/Berlin')).toISOString()).toBe('2026-12-09T23:00:00.000Z');
    expect(new Date(beginOf({ start: '2026-07-10', allDay: true }, 'Europe/Berlin')).toISOString()).toBe('2026-07-09T22:00:00.000Z');
    expect(beginOf({ start: '2026-07-10T08:00:00.000Z', allDay: false }, 'Europe/Berlin')).toBe(Date.parse('2026-07-10T08:00:00.000Z'));
  });
});
