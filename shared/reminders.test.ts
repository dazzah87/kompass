import { describe, expect, it } from 'vitest';
import { asEvent, type LooseEvent } from './testEvent';
import type { CalendarEvent } from './types.ts';
import {
  deviceName,
  sessionLabel,
  sessionName,
  dueReminders,
  eventWindow,
  forKids,
  isPushEndpoint,
  MAX_CATCH_UP_MS,
  normalizeReminders,
  reminderMessage,
  type ReminderUser,
} from './reminders.ts';

const ev = (p: Partial<LooseEvent>): CalendarEvent =>
  asEvent({
    id: 'e1',
    title: 'Zahnarzt',
    start: '2026-03-10T13:30:00.000Z',
    end: '2026-03-10T14:00:00.000Z',
    allDay: false,
    memberIds: ['m-1'],
    origin: 'local',
    calendarId: null,
    ...p,
  });
const user = (p: Partial<ReminderUser> = {}): ReminderUser => ({
  id: 'u1',
  memberId: 'm-1',
  reminders: { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true },
  ...p,
});
const T = Date.parse('2026-03-10T13:15:00.000Z'); // 15 Min. vor Beginn

describe('dueReminders', () => {
  it('meldet genau im Minutenfenster (from, to]', () => {
    expect(dueReminders([ev({})], [user()], T - 60_000, T)).toHaveLength(1);
    expect(dueReminders([ev({})], [user()], T, T + 60_000)).toHaveLength(0); // schon gemeldet
    expect(dueReminders([ev({})], [user()], T - 120_000, T - 60_000)).toHaveLength(0); // noch nicht
  });

  it('beachtet Vorlauf 0 (zum Beginn)', () => {
    const begin = Date.parse('2026-03-10T13:30:00.000Z');
    expect(
      dueReminders(
        [ev({})],
        [user({ reminders: { lead: 0, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true } })],
        begin - 60_000,
        begin,
      ),
    ).toHaveLength(1);
  });

  it('nur eigene und Familien-Termine, ausser „alle“', () => {
    const other = ev({ memberIds: ['m-2'] });
    expect(dueReminders([other], [user()], T - 60_000, T)).toHaveLength(0);
    expect(dueReminders([ev({ memberIds: [] })], [user()], T - 60_000, T)).toHaveLength(1);
    expect(
      dueReminders([other], [user({ reminders: { lead: 15, scope: 'all', weekly: true, weeklyAt: '18:00', trips: true } })], T - 60_000, T),
    ).toHaveLength(1);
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
    expect(w.to.getTime() - now).toBe((1800 + 60) * 60_000); // längste Erinnerung je Termin: 2 Tage vorher 18 Uhr;
    expect(eventWindow(now - 60_000, now).from.getTime()).toBe(now - 120_000);
  });
});

describe('forKids', () => {
  const members = [
    { id: 'm-1', name: 'Nutzer 1' },
    { id: 'm-3', name: 'Nutzer 3' },
    { id: 'm-4', name: 'Nutzer 4' },
    { id: 'm-5', name: 'Nutzer 5' },
  ];
  const kids = new Set(['m-3', 'm-4', 'm-5']);
  it('nennt nur Kinder, Eltern-Termine bleiben ohne Namen', () => {
    expect(forKids(['m-1', 'm-3'], kids, members)).toBe('für Nutzer 3');
    expect(forKids(['m-3', 'm-4'], kids, members)).toBe('für Nutzer 3 und Nutzer 4');
    expect(forKids(['m-3', 'm-4', 'm-5'], kids, members)).toBe('für Nutzer 3, Nutzer 4 und Nutzer 5');
    expect(forKids(['m-1'], kids, members)).toBeUndefined();
    expect(forKids([null], kids, members)).toBeUndefined(); // Aufgabe „für alle“
    expect(forKids([], kids, members)).toBeUndefined(); // Termin der ganzen Familie
  });
});

describe('reminderMessage', () => {
  it('nennt Abstand, Uhrzeit und Ort', () => {
    expect(reminderMessage(ev({ location: 'Praxis' }), T, 'Europe/Berlin')).toEqual({
      title: 'Zahnarzt',
      body: 'in 15 Min. · 14:30 Uhr · Praxis',
      url: '/',
      tag: 'e1',
    });
    expect(reminderMessage(ev({}), T - 105 * 60_000, 'Europe/Berlin').body).toBe('in 2 Std. · 14:30 Uhr');
    expect(reminderMessage(ev({ location: 'Praxis' }), T, 'Europe/Berlin', 'für Nutzer 3').body).toBe(
      'in 15 Min. · 14:30 Uhr · für Nutzer 3 · Praxis',
    );
    expect(reminderMessage(ev({}), T - 75 * 60_000, 'Europe/Berlin').body).toBe('in 1 Std. 30 Min. · 14:30 Uhr');
    expect(reminderMessage(ev({ title: '' }), T + 15 * 60_000, 'Europe/Berlin')).toMatchObject({
      title: 'Termin',
      body: 'jetzt · 14:30 Uhr',
    });
  });
});

describe('normalizeReminders', () => {
  it('setzt unbekannte Werte auf Standard', () => {
    expect(normalizeReminders(undefined)).toEqual({ lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true });
    expect(normalizeReminders({ lead: 7, scope: 'x' })).toEqual({ lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true });
    expect(normalizeReminders({ lead: 60, scope: 'all' })).toEqual({
      lead: 60,
      scope: 'all',
      weekly: true,
      weeklyAt: '18:00',
      trips: true,
    });
  });
});

describe('isPushEndpoint', () => {
  it('erlaubt nur die Push-Dienste von Apple, Google, Mozilla und Microsoft', () => {
    for (const ok of [
      'https://web.push.apple.com/QaB1',
      'https://fcm.googleapis.com/fcm/send/x',
      'https://updates.push.services.mozilla.com/wpush/v2/x',
      'https://wns2-par02p.notify.windows.com/w/?token=x',
    ])
      expect(isPushEndpoint(ok), ok).toBe(true);
    for (const no of [
      'http://web.push.apple.com/x',
      'https://web.push.apple.com.evil.de/x',
      'https://evil.de/web.push.apple.com',
      'https://web.push.apple.com:8443/x',
      'https://a:b@web.push.apple.com/x',
      'https://127.0.0.1/x',
      'kaputt',
      42,
      `https://web.push.apple.com/${'x'.repeat(1000)}`,
    ])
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
    expect(normalizeReminders({ weeklyAt: '09:30', trips: true }).weeklyAt).toBe('09:30');
    expect(normalizeReminders({ weeklyAt: '9:30', trips: true }).weeklyAt).toBe('18:00');
    expect(normalizeReminders({ weeklyAt: '24:00', trips: true }).weeklyAt).toBe('18:00');
  });
});

describe('concerns: Kinder zählen für Eltern auch bei „Meine“', () => {
  it('Termin des Kindes ja, des anderen Elternteils nein', () => {
    const u: ReminderUser = {
      id: 'u1',
      memberId: 'm-1',
      reminders: { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true },
    };
    const kids = new Set(['m-3']);
    expect(dueReminders([ev({ memberIds: ['m-3'] })], [u], T - 60_000, T, kids)).toHaveLength(1);
    expect(dueReminders([ev({ memberIds: ['m-2'] })], [u], T - 60_000, T, kids)).toHaveLength(0);
    expect(dueReminders([ev({ memberIds: ['m-3'] })], [u], T - 60_000, T)).toHaveLength(0); // ohne Kinder-Liste wie bisher
  });
});

describe('Erinnerung je Termin (B8)', () => {
  const own = (reminders: number[], p: Partial<LooseEvent> = {}) => ev({ local: { reminders } as CalendarEvent['local'], ...p });
  it('eigene Vorläufe statt des Logins – jeder zu seinem Zeitpunkt', () => {
    const e = own([30, 1440]);
    const begin = Date.parse(e.start);
    expect(dueReminders([e], [user()], T - 60_000, T)).toHaveLength(0); // 15 Min. (Login) gilt hier nicht
    expect(dueReminders([e], [user()], begin - 31 * 60_000, begin - 30 * 60_000)).toHaveLength(1);
    expect(dueReminders([e], [user()], begin - 1441 * 60_000, begin - 1440 * 60_000)).toHaveLength(1);
  });

  it('„Keine“: keine Erinnerung, auch nicht die des Logins', () => {
    expect(dueReminders([own([])], [user()], T - 60_000, T)).toHaveLength(0);
  });

  it('ganztags am Vorabend 18 Uhr Ortszeit – ohne eigene Wahl wie bisher nie', () => {
    const day = own([360], { start: '2026-03-11', end: '2026-03-12', allDay: true });
    const at = Date.parse('2026-03-10T17:00:00.000Z'); // 18:00 in Berlin
    expect(dueReminders([day], [user()], at - 60_000, at, undefined, undefined, 'Europe/Berlin')).toHaveLength(1);
    expect(dueReminders([day], [user()], at, at + 60_000, undefined, undefined, 'Europe/Berlin')).toHaveLength(0);
    const plain = ev({ start: '2026-03-11', end: '2026-03-12', allDay: true });
    expect(
      dueReminders(
        [plain],
        [user({ reminders: { lead: 0, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true } })],
        at - 86_400_000,
        at + 86_400_000,
        undefined,
        Infinity,
        'Europe/Berlin',
      ),
    ).toHaveLength(0);
  });

  it('nur an die Betroffenen', () => {
    expect(dueReminders([own([15], { memberIds: ['m-2'] })], [user()], T - 60_000, T)).toHaveLength(0);
  });

  it('Fenster reicht bis zum längsten Vorlauf (2 Tage vorher 18 Uhr)', () => {
    const now = Date.parse('2026-03-10T12:00:00.000Z');
    expect(eventWindow(now - 60_000, now).to.getTime()).toBeGreaterThanOrEqual(now + 1800 * 60_000);
  });

  it('Text: weiter voraus mit Tag, ganztags „ganztägig“', () => {
    expect(reminderMessage(ev({}), T - 1425 * 60_000, 'Europe/Berlin').body).toBe('morgen · 14:30 Uhr');
    const day = ev({ start: '2026-03-11', end: '2026-03-12', allDay: true, location: 'Schule' });
    expect(reminderMessage(day, Date.parse('2026-03-10T17:00:00.000Z'), 'Europe/Berlin').body).toBe('morgen · ganztägig · Schule');
    expect(reminderMessage(day, Date.parse('2026-03-09T17:00:00.000Z'), 'Europe/Berlin').body).toBe('übermorgen · ganztägig · Schule');
    expect(reminderMessage(ev({ start: '2026-03-14', allDay: true }), Date.parse('2026-03-10T17:00:00.000Z'), 'Europe/Berlin').body).toBe(
      'Samstag · ganztägig',
    );
  });
});

describe('sessionName', () => {
  it('zeigt das Gerät statt des Browser-Texts', () => {
    expect(sessionName('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15')).toBe('iPhone');
    expect(sessionName('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36')).toBe('Browser');
    expect(sessionName('')).toBe('Browser');
  });
});

describe('sessionLabel', () => {
  it('gemeldetes Gerät vor gespeichertem Namen, alte Browser-Texte lesbar', () => {
    expect(sessionLabel({ name: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKi', device: 'iPad' })).toBe('iPad');
    expect(sessionLabel({ name: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) App' })).toBe('iPhone');
    expect(sessionLabel({ name: 'iPhone', device: 'Gerät' })).toBe('iPhone');
  });
});
