// Aufgaben-Erinnerungen und Wochenvorschau Ende-zu-Ende: anlegen, Minute pruefen, Nachricht wie ein iPhone entschluesseln.
import { beforeAll, describe, expect, it } from 'vitest';
import { addDay, localDay, weekday, zonedTime } from '../shared/zone.ts';
import { setSender } from './push/send.ts';
import { checkReminders } from './push/service.ts';
import { decrypt, phone } from './test-push.ts';
import { TZ } from './config.ts';
import { getDb } from './store.ts';
import { testApp } from './test-utils';

const t = testApp();
let admin = '';
let parent = { cookie: '', user: { id: '', memberId: '' } };
const sent: Buffer[] = [];
setSender(async (_url, init) => {
  sent.push(Buffer.from(init.body as Uint8Array));
  return { status: 201 };
});
const dev = phone();

beforeAll(async () => {
  admin = await t.setupAdmin();
  parent = await t.userCookie(admin, 'eltern1', 'member');
  await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: dev.sub });
});

describe('Aufgaben mit Erinnerung', () => {
  it('prüft die Eingabe passend zur Wiederholung', async () => {
    const mk = (b: object) => t.call('POST', '/todos', { cookie: parent.cookie, body: { title: 'X', list: 'chores', ...b } });
    expect((await mk({ repeat: 'weekly', remind: { time: '18:00', weekday: 2 } })).json.remind).toEqual({ time: '18:00', weekday: 2 });
    expect((await mk({ repeat: 'weekly', remind: { time: '18:00' } })).json.remind).toBeNull();
    expect((await mk({ repeat: 'daily', remind: { time: '25:00' } })).json.remind).toBeNull();
    // Wiederholung geaendert: unpassende Erinnerung entfaellt
    const w = (await mk({ repeat: 'weekly', remind: { time: '18:00', weekday: 2 } })).json;
    expect((await t.call('PATCH', `/todos/${w.id}`, { cookie: parent.cookie, body: { repeat: 'monthly' } })).json.remind).toBeNull();
    expect(
      (await t.call('PATCH', `/todos/${w.id}`, { cookie: parent.cookie, body: { remind: { time: '07:30', monthDay: 3 } } })).json.remind,
    ).toEqual({ time: '07:30', monthDay: 3 });
    expect((await t.call('PATCH', `/todos/${w.id}`, { cookie: parent.cookie, body: { remind: null } })).json.remind).toBeNull();
  });

  it('Wand-Display kann keine Erinnerung setzen', async () => {
    const { cookie } = await t.userCookie(admin, 'wand1', 'display');
    await t.call('PUT', '/settings', { cookie: admin, body: { wall: { kidsCreate: true } } }); // Kinder dürfen anlegen
    expect(
      (await t.call('POST', '/todos', { cookie, body: { title: 'Y', list: 'chores', repeat: 'daily', remind: { time: '18:00' } } })).json
        .remind,
    ).toBeNull();
    const id = getDb().todos.find((x) => x.title === 'Y')!.id;
    const r = await t.call('PATCH', `/todos/${id}`, { cookie, body: { remind: { time: '18:00' } } });
    expect(r.json.pin).toBe(true); // Ändern am Wand-iPad nur mit Eltern-PIN
    expect(getDb().todos.find((x) => x.id === id)!.remind).toBeNull();
  });

  it('erinnert zur Uhrzeit, solange offen – entschlüsselbar wie am iPhone', async () => {
    getDb().todos = [];
    const day = localDay(Date.now() + 86_400_000, TZ);
    const at = zonedTime(day, '19:30', TZ);
    await t.call('POST', '/todos', {
      cookie: parent.cookie,
      body: { title: 'Müll rausbringen', list: 'chores', memberId: parent.user.memberId, repeat: 'daily', remind: { time: '19:30' } },
    });
    sent.length = 0;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    expect(await checkReminders(at)).toBe(1);
    expect(decrypt(sent[0]!, dev)).toMatchObject({ title: '☑︎ Müll rausbringen', body: 'Noch offen (seit 19:30 Uhr)', url: '/#/chores' }); // eigene Aufgabe: ohne Namen
    getDb().todos[0]!.done = true;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    expect(await checkReminders(at)).toBe(0); // erledigt ⇒ keine Erinnerung
  });

  it('Aufgaben bzw. Listen ausgeschaltet: keine Erinnerung, Einträge bleiben; wieder an ⇒ erinnert wieder', async () => {
    getDb().todos = [];
    const day = localDay(Date.now() + 3 * 86_400_000, TZ);
    const at = zonedTime(day, '18:15', TZ);
    await t.call('POST', '/todos', {
      cookie: parent.cookie,
      body: { title: 'Blumen gießen', list: 'chores', memberId: parent.user.memberId, repeat: 'daily', remind: { time: '18:15' } },
    });
    await t.call('POST', '/todos', {
      cookie: parent.cookie,
      body: { title: 'Arzt anrufen', list: 'todo', memberId: parent.user.memberId, repeat: 'daily', remind: { time: '18:15' } },
    });
    const check = async () => {
      sent.length = 0;
      getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
      return checkReminders(at);
    };
    expect(await check()).toBe(2);
    await t.call('PUT', '/settings', { cookie: admin, body: { features: { chores: false } } });
    expect(await check()).toBe(1);
    expect(decrypt(sent[0]!, dev)).toMatchObject({ title: '☑︎ Arzt anrufen' });
    await t.call('PUT', '/settings', { cookie: admin, body: { features: { lists: false } } });
    expect(await check()).toBe(0);
    expect(getDb().todos).toHaveLength(2);
    await t.call('PUT', '/settings', { cookie: admin, body: { features: { chores: true, lists: true } } });
    expect(await check()).toBe(2);
  });

  it('gestern erledigt, heute kein Gerät offen: die tägliche Aufgabe öffnet sich trotzdem und erinnert', async () => {
    getDb().todos = [];
    const day = localDay(Date.now() + 2 * 86_400_000, TZ);
    const at = zonedTime(day, '07:30', TZ);
    await t.call('POST', '/todos', {
      cookie: parent.cookie,
      body: { title: 'Zähne putzen', list: 'chores', memberId: parent.user.memberId, repeat: 'daily', remind: { time: '07:30' } },
    });
    Object.assign(getDb().todos[0]!, { done: true, doneAt: new Date(zonedTime(addDay(day, -1), '19:00', TZ)).toISOString() });
    sent.length = 0;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    expect(await checkReminders(at)).toBe(1);
  });
});

describe('Kinder-Aufgaben', () => {
  it('erreichen Eltern auch mit „Meine“ – Aufgaben des anderen Elternteils nicht', async () => {
    await t.call('PUT', '/me/reminders', { cookie: parent.cookie, body: { lead: 15, scope: 'mine', weekly: false } });
    const linked = new Set(getDb().users.map((u) => u.memberId));
    const kid = getDb().members.find((m) => !linked.has(m.id))!.id;
    const other = (await t.userCookie(admin, 'eltern2', 'member')).user.memberId;
    getDb().todos = [];
    const day = localDay(Date.now() + 86_400_000, TZ);
    const at = zonedTime(day, '07:15', TZ);
    for (const [title, memberId] of [
      ['Zähne putzen', kid],
      ['Steuer', other],
    ] as const)
      await t.call('POST', '/todos', {
        cookie: parent.cookie,
        body: { title, list: 'chores', memberId, repeat: 'daily', remind: { time: '07:15' } },
      });
    sent.length = 0;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    await checkReminders(at);
    expect(sent.map((b) => decrypt(b, dev))).toMatchObject([
      { title: '☑︎ Zähne putzen', body: `Noch offen (seit 07:15 Uhr) · für ${getDb().members.find((m) => m.id === kid)!.name}` },
    ]);
    await t.call('PUT', '/me/reminders', { cookie: parent.cookie, body: { lead: 15, scope: 'mine', weekly: true } });
  });
});

describe('Wochenvorschau', () => {
  const nextSunday = () => {
    const d = localDay(Date.now(), TZ);
    return addDay(d, 7 - weekday(d) || 7);
  };

  it('kommt Sonntag 18 Uhr mit den Terminen der Woche; abschaltbar', async () => {
    getDb().todos = [];
    const sun = nextSunday();
    const mon = addDay(sun, 1);
    await t.call('POST', '/events', {
      cookie: parent.cookie,
      body: {
        title: 'Elternabend',
        start: new Date(zonedTime(addDay(mon, 2), '19:00', TZ)).toISOString(),
        end: new Date(zonedTime(addDay(mon, 2), '20:00', TZ)).toISOString(),
        allDay: false,
        memberIds: [parent.user.memberId],
      },
    });
    const at = zonedTime(sun, '18:00', TZ);
    sent.length = 0;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    await checkReminders(at);
    const msgs = sent.map((b) => decrypt(b, dev));
    const week = msgs.find((m) => m.tag === `woche-${mon}`);
    expect(week.title).toBe(`Deine Woche ab Mo, ${mon.slice(8)}.${mon.slice(5, 7)}.`);
    expect(week.body).toMatch(/^\d+ Termine · Mo /); // Inhalt im Detail: shared/weekPreview.test.ts

    await t.call('PUT', '/me/reminders', { cookie: parent.cookie, body: { lead: 15, scope: 'mine', weekly: false } });
    sent.length = 0;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    await checkReminders(at);
    expect(sent.map((b) => decrypt(b, dev)).filter((m) => m.tag?.startsWith('woche-'))).toEqual([]);
  });

  it('eigene Uhrzeit: Sonntag 9:00 statt 18:00', async () => {
    const sun = nextSunday();
    await t.call('PUT', '/me/reminders', { cookie: parent.cookie, body: { lead: 15, scope: 'mine', weekly: true, weeklyAt: '09:00' } });
    const tags = async (hhmm: string) => {
      const at = zonedTime(sun, hhmm, TZ);
      sent.length = 0;
      getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
      await checkReminders(at);
      return sent.map((b) => decrypt(b, dev).tag).filter((x: string) => x?.startsWith('woche-'));
    };
    expect(await tags('09:00')).toEqual([`woche-${addDay(sun, 1)}`]);
    expect(await tags('18:00')).toEqual([]);
  });

  it('fehlt ein Kalender ganz, verspricht die Vorschau keine ruhige Woche, sondern nennt ihn', async () => {
    await t.call('PUT', '/me/reminders', { cookie: parent.cookie, body: { lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00' } });
    getDb().calendars.push({
      id: 'weg',
      name: 'Verein',
      account: 'verein.ics',
      provider: 'ics',
      memberId: null,
      memberIds: [],
      enabled: true,
      url: 'https://kalender.invalid/verein.ics',
      lastSync: null,
      lastError: null,
      lastErrorKind: null,
    });
    const at = zonedTime(nextSunday(), '18:00', TZ);
    sent.length = 0;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    try {
      await expect(checkReminders(at)).rejects.toThrow(/Kalender nicht geladen.*verein\.ics/);
      const week = sent.map((b) => decrypt(b, dev)).find((m) => m.tag?.startsWith('woche-'));
      expect(week.body).toMatch(/ · Ohne verein\.ics \(nicht geladen\)$/);
    } finally {
      getDb().calendars = getDb().calendars.filter((c) => c.id !== 'weg');
    }
  });
});
