import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from './types.ts';
import { deviceName, dueReminders, eventWindow, isPushEndpoint, MAX_CATCH_UP_MS, normalizeReminders, reminderMessage, type ReminderUser } from './reminders.ts';

const ev = (p: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'e1', title: 'Zahnarzt', start: '2026-03-10T13:30:00.000Z', end: '2026-03-10T14:00:00.000Z', allDay: false,
  memberIds: ['m-1'], origin: 'local', calendarId: null, ...p,
});
const user = (p: Partial<ReminderUser> = {}): ReminderUser => ({ id: 'u1', memberId: 'm-1', reminders: { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00' }, ...p });
const T = Date.parse('2026-03-10T13:15:00.000Z'); // 15 Min. vor Beginn

describe('dueReminders', () => {
  it('meldet genau im Minutenfenster (from, to]', () => {
    expect(dueReminders([ev({})], [user()], T - 60_000, T)).toHaveLength(1);
    expect(dueReminders([ev({})], [user()], T, T + 60_000)).toHaveLength(0); // schon gemeldet
    expect(dueReminders([ev({})], [user()], T - 120_000, T - 60_000)).toHaveLength(0); // noch nicht
  });

  it('beachtet Vorlauf 0 (zum Beginn)', () => {
    const begin = Date.parse('2026-03-10T13:30:00.000Z');
    expect(dueReminders([ev({})], [user({ reminders: { lead: 0, scope: 'mine', weekly: true, weeklyAt: '18:00' } })], begin - 60_000, begin)).toHaveLength(1);
  });

  it('nur eigene und Familien-Termine, ausser „alle“', () => {
    const other = ev({ memberIds: ['m-2'] });
    expect(dueReminders([other], [user()], T - 60_000, T)).toHaveLength(0);
    expect(dueReminders([ev({ memberIds: [] })], [user()], T - 60_000, T)).toHaveLength(1);
    expect(dueReminders([other], [user({ reminders: { lead: 15, scope: 'all', weekly: true, weeklyAt: '18:00' } })], T - 60_000, T)).toHaveLength(1);
    expect(dueReminders([other], [user({ memberId: null })], T - 60_000, T)).toHaveLength(1);
  });

  it('keine Ganztags-, Feiertags- oder Geburtstags-Termine', () => {
    for (const p of [{ allDay: true }, { origin: 'holiday' as const }, { origin: 'birthday' as const }, { start: 'kaputt' }])
      expect(dueReminders([ev(p)], [user()], T - 60_000, T)).toHaveLength(0);
  });

  it('holt nach einer Pause hoechstens 15 Minuten nach', () => {
    expect(dueReminders([ev({})], [user()], T - 3_600_000, T + MAX_CATCH_UP_MS - 1)).toHaveLength(1);
    expect(dueReminders([ev({})], [user()], T - 3_600_000, T + MAX_CATCH_UP_MS)).toHaveLength(0);
  });

  it('denselben Termin aus zwei Kalendern nur einmal', () => {
    expect(dueReminders([ev({}), ev({ id: 'e2', calendarId: 'c2' })], [user(), user({ id: 'u2' })], T - 60_000, T)).toHaveLength(2);
  });
});

describe('eventWindow', () => {
  it('laedt nach langer Pause nur die nachholbaren 15 Min., vorne bis zum laengsten Vorlauf', () => {
    const now = Date.UTC(2026, 2, 10, 12);
    const w = eventWindow(now - 7 * 86_400_000, now);
    expect(now - w.from.getTime()).toBe(MAX_CATCH_UP_MS + 60_000);
    expect(w.to.getTime() - now).toBe(180 * 60_000);
    expect(eventWindow(now - 60_000, now).from.getTime()).toBe(now - 120_000);
  });
});

describe('reminderMessage', () => {
  it('nennt Abstand, Uhrzeit und Ort', () => {
    expect(reminderMessage(ev({ location: 'Praxis' }), T, 'Europe/Berlin')).toEqual({ title: 'Zahnarzt', body: 'in 15 Min. · 14:30 Uhr · Praxis', url: '/', tag: 'e1' });
    expect(reminderMessage(ev({}), T - 105 * 60_000, 'Europe/Berlin').body).toBe('in 2 Std. · 14:30 Uhr');
    expect(reminderMessage(ev({}), T - 75 * 60_000, 'Europe/Berlin').body).toBe('in 1 Std. 30 Min. · 14:30 Uhr');
    expect(reminderMessage(ev({ title: '' }), T + 15 * 60_000, 'Europe/Berlin')).toMatchObject({ title: 'Termin', body: 'jetzt · 14:30 Uhr' });
  });
});

describe('normalizeReminders', () => {
  it('setzt unbekannte Werte auf Standard', () => {
    expect(normalizeReminders(undefined)).toEqual({ lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00' });
    expect(normalizeReminders({ lead: 7, scope: 'x' })).toEqual({ lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00' });
    expect(normalizeReminders({ lead: 60, scope: 'all' })).toEqual({ lead: 60, scope: 'all', weekly: true, weeklyAt: '18:00' });
  });
});

describe('isPushEndpoint', () => {
  it('erlaubt nur die Push-Dienste von Apple, Google, Mozilla und Microsoft', () => {
    for (const ok of ['https://web.push.apple.com/QaB1', 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x'])
      expect(isPushEndpoint(ok), ok).toBe(true);
    for (const no of ['http://web.push.apple.com/x', 'https://web.push.apple.com.evil.de/x', 'https://evil.de/web.push.apple.com', 'https://web.push.apple.com:8443/x',
      'https://a:b@web.push.apple.com/x', 'https://127.0.0.1/x', 'kaputt', 42, `https://web.push.apple.com/${'x'.repeat(1000)}`])
      expect(isPushEndpoint(no), String(no)).toBe(false);
  });
});

describe('deviceName', () => {
  it('erkennt gaengige Geraete', () => {
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone');
    expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit Mobile/15E148')).toBe('iPad');
    expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('Mac');
    expect(deviceName('Mozilla/5.0 (Linux; Android 15)')).toBe('Android');
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0)')).toBe('Windows');
    expect(deviceName('curl')).toBe('Gerät');
  });
});

describe('normalizeReminders: Uhrzeit der Wochenvorschau', () => {
  it('nur gültige HH:MM', () => {
    expect(normalizeReminders({ weeklyAt: '09:30' }).weeklyAt).toBe('09:30');
    expect(normalizeReminders({ weeklyAt: '9:30' }).weeklyAt).toBe('18:00');
    expect(normalizeReminders({ weeklyAt: '24:00' }).weeklyAt).toBe('18:00');
  });
});

describe('concerns: Kinder zählen für Eltern auch bei „Meine“', () => {
  it('Termin des Kindes ja, des anderen Elternteils nein', () => {
    const u: ReminderUser = { id: 'u1', memberId: 'm-1', reminders: { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00' } };
    const kids = new Set(['m-3']);
    expect(dueReminders([ev({ memberIds: ['m-3'] })], [u], T - 60_000, T, kids)).toHaveLength(1);
    expect(dueReminders([ev({ memberIds: ['m-2'] })], [u], T - 60_000, T, kids)).toHaveLength(0);
    expect(dueReminders([ev({ memberIds: ['m-3'] })], [u], T - 60_000, T)).toHaveLength(0); // ohne Kinder-Liste wie bisher
  });
});
