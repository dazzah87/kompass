// Ausfälle bei Erinnerungen sichtbar machen: Zustellung scheitert dauerhaft, Prüfung scheitert, Wochenvorschau wird nachgeholt.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { addDay, localDay, weekday, zonedTime } from '../shared/zone.ts';
import { TZ } from './config.ts';
import { resetPushFailures, setRetryDelays, setSender } from './push/send.ts';
import { checkReminders, getCheckError, runCheck, startReminders } from './push/service.ts';
import { getDb } from './store.ts';
import { testApp } from './test-utils';
import { phone } from './test-push.ts';

vi.mock('./macSleep.ts', () => ({ macSleepMinutes: async () => null }));
// Laden der Termine für die Wochenvorschau (7 Tage) gezielt scheitern lassen
let failWeek = false;
let failAll = false;
vi.mock('./calendar.ts', async (orig) => {
  const real = await orig<typeof import('./calendar.ts')>();
  return {
    ...real,
    getEvents: async (from: Date, to: Date) => {
      if (failAll || (failWeek && +to - +from >= 6 * 86_400_000)) throw new Error('Kalender kaputt');
      return real.getEvents(from, to);
    },
  };
});

afterEach(() => {
  failAll = false;
  vi.clearAllTimers();
  vi.useRealTimers();
});

const t = testApp();
let admin = '';
let parent = { cookie: '', user: { id: '', memberId: '' } };
let status = 201;
let sent = 0;
setSender(async () => {
  sent++;
  return { status };
});
setRetryDelays([0, 0]);

beforeAll(async () => {
  admin = await t.setupAdmin();
  parent = await t.userCookie(admin, 'eltern1', 'member');
  for (const c of getDb().calendars) if (c.provider === 'demo') c.enabled = false;
});

describe('Zustellung scheitert dauerhaft', () => {
  it('403 ⇒ Gerät steht unter „failing“ und in der Geräteliste, bis wieder etwas ankommt', async () => {
    getDb().pushSubs = [];
    resetPushFailures();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    status = 403;
    expect((await t.call('POST', '/push/test', { cookie: parent.cookie })).json.sent).toBe(0);
    const h = await t.call('GET', '/push/health', { cookie: admin });
    expect(h.json.failing).toEqual([
      expect.objectContaining({
        device: expect.any(String),
        owner: expect.any(String),
        reason: 'Push-Dienst antwortet 403',
        kind: 'rejected',
        count: 1,
      }),
    ]);
    const since = h.json.failing[0].since as string;
    expect((await t.call('GET', '/push/subscriptions', { cookie: parent.cookie })).json[0].failedSince).toBe(since);
    // erneut gescheitert: „seit“ bleibt der erste Fehlschlag
    await t.call('POST', '/push/test', { cookie: parent.cookie });
    expect((await t.call('GET', '/push/health', { cookie: admin })).json.failing[0]).toMatchObject({ since, count: 2 });
    // Dienst gestört (503): gilt als vorübergehend – der Hinweis wartet die Schonfrist ab (shared/health.ts)
    status = 503;
    await t.call('POST', '/push/test', { cookie: parent.cookie });
    expect((await t.call('GET', '/push/health', { cookie: admin })).json.failing[0]).toMatchObject({ kind: 'unreachable', count: 3 });
    // noch keine Stunde gestört: die Geräteliste zeigt (wie der Hinweis) noch keinen Fehler
    expect((await t.call('GET', '/push/subscriptions', { cookie: parent.cookie })).json[0].failedSince).toBeNull();
    status = 201;
    expect((await t.call('POST', '/push/test', { cookie: parent.cookie })).json.sent).toBe(1);
    expect((await t.call('GET', '/push/health', { cookie: admin })).json.failing).toEqual([]);
    expect((await t.call('GET', '/push/subscriptions', { cookie: parent.cookie })).json[0].failedSince).toBeNull();
  });
  it('unbrauchbarer Geräteschlüssel ⇒ „abgelehnt“ ohne Versand (nicht „Dienst nicht erreichbar“)', async () => {
    getDb().pushSubs = [];
    resetPushFailures();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    getDb().pushSubs[0]!.p256dh = 'AAAA';
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const before = sent;
    expect((await t.call('POST', '/push/test', { cookie: parent.cookie })).json.sent).toBe(0);
    warn.mockRestore();
    expect(sent).toBe(before);
    expect((await t.call('GET', '/push/health', { cookie: admin })).json.failing[0]).toMatchObject({
      kind: 'rejected',
      reason: expect.stringMatching(/^Geräteschlüssel unbrauchbar/),
    });
    getDb().pushSubs = [];
    resetPushFailures();
  });
});

describe('Prüfung scheitert', () => {
  it('Fehler wird mit Beginn gemerkt, wiederholt nicht neu datiert und von einer geklappten Runde gelöscht', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await runCheck(async () => {
      throw new Error('kaputt 1');
    });
    const first = getCheckError()!;
    expect(first.message).toBe('kaputt 1');
    await runCheck(async () => {
      throw new Error('kaputt 2');
    });
    expect(getCheckError()).toEqual({ since: first.since, message: 'kaputt 2', kind: 'other' });
    expect((await t.call('GET', '/push/health', { cookie: admin })).json.checkError).toEqual({
      since: first.since,
      message: 'kaputt 2',
      kind: 'other',
    });
    await runCheck(async () => 0);
    expect(getCheckError()).toBeNull();
    warn.mockRestore();
  });

  it('hängende Runde: Zeitlimit meldet sie, keine zweite Runde daneben, danach geht es weiter; /api/health zeigt die letzte geklappte', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await runCheck(async () => 0);
    const okAt = (await t.call('GET', '/health')).json.remindersAt;
    expect(okAt).toBeTruthy();
    let release = () => {};
    const hung = new Promise<void>((done) => {
      release = done;
    });
    await runCheck(() => hung, 20);
    expect(getCheckError()?.message).toMatch(/länger als/);
    let second = 0;
    await runCheck(async () => {
      second++;
    });
    expect(second).toBe(0); // vorige Runde läuft noch
    expect(getCheckError()?.message).toMatch(/hängt noch/);
    expect((await t.call('GET', '/health')).json.remindersAt).toBe(okAt);
    release();
    await hung;
    await new Promise((r) => setTimeout(r, 0));
    await runCheck(async () => {
      second++;
    });
    expect(second).toBe(1);
    expect(getCheckError()).toBeNull();
    warn.mockRestore();
  });

  it('Wochenvorschau: scheitert das Laden der Woche, holt die nächste Runde sie nach (statt sie zu verlieren)', async () => {
    getDb().pushSubs = [];
    resetPushFailures();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    await t.call('PUT', '/me/reminders', { cookie: parent.cookie, body: { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00' } });
    let day = addDay(localDay(Date.now(), TZ), 7);
    while (weekday(day) !== 7) day = addDay(day, 1);
    const at = zonedTime(day, '18:00', TZ);
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    failWeek = true;
    sent = 0;
    try {
      await expect(checkReminders(at)).rejects.toThrow('Kalender kaputt');
    } finally {
      failWeek = false;
    }
    expect(sent).toBe(0);
    expect(getDb().remindersCheckedAt).toBe(new Date(at - 60_000).toISOString());
    expect(await checkReminders(at + 60_000)).toBe(1);
    expect(sent).toBe(1);
  });
  it('der minütliche Zeitgeber geht über runCheck: ein Fehler der echten Prüfung erreicht den Hinweis (E3)', async () => {
    getDb().pushSubs = [];
    resetPushFailures();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    await t.call('PUT', '/me/reminders', { cookie: parent.cookie, body: { lead: 15, scope: 'mine' } });
    getDb().remindersCheckedAt = null;
    await runCheck(async () => 0);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers({ now: Date.now(), toFake: ['setTimeout', 'Date'] });
    failAll = true;
    startReminders();
    await vi.advanceTimersByTimeAsync(63_000);
    expect(getCheckError()?.message).toBe('Kalender kaputt');
    failAll = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(getCheckError()).toBeNull();
    warn.mockRestore();
  });
});
