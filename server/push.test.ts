// Erinnerungen Ende-zu-Ende: Geraet anmelden, Termin anlegen, Minute pruefen, Nachricht wie ein iPhone entschluesseln.
import { beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { sendTo, setRetryDelays, setSender } from './push/send.ts';
import { checkReminders, getLastPause, resetPause } from './push/service.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, flush, getDb } from './store.ts';
import { testApp } from './test-utils';
import { decrypt, phone } from './test-push.ts';

// Ruhezeit des Rechners simulieren: sonst liefert pmset auf einem echten Mac eine Zahl statt null
vi.mock('./macSleep.ts', () => ({ macSleepMinutes: async () => null }));

const t = testApp();
let admin = '';
let parent = { cookie: '', user: { id: '', memberId: '' } };
const sent: { url: string; headers: Record<string, string>; body: Buffer }[] = [];
let status = 201;
setSender(async (url, init) => {
  sent.push({ url, headers: init.headers as Record<string, string>, body: Buffer.from(init.body as Uint8Array) });
  return { status };
});

beforeAll(async () => {
  admin = await t.setupAdmin();
  parent = await t.userCookie(admin, 'eltern1', 'member');
  // ohne Beispieltermine: sonst fällt z. B. „Englisch-Nachhilfe“ (Mo 17:15) je nach Uhrzeit des Testlaufs in die geprüfte Minute
  for (const c of getDb().calendars) if (c.provider === 'demo') c.enabled = false;
});

describe('Erinnerungen', () => {
  it('liefert den oeffentlichen Schluessel (immer derselbe)', async () => {
    const a = await t.call('GET', '/push/key', { cookie: parent.cookie });
    const b = await t.call('GET', '/push/key', { cookie: admin });
    expect(Buffer.from(a.json.publicKey, 'base64url')).toHaveLength(65);
    expect(b.json.publicKey).toBe(a.json.publicKey);
  });

  it('meldet ein Geraet an, ersetzt es bei erneuter Anmeldung und zeigt keine Geheimnisse', async () => {
    const p = phone();
    const ua = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' };
    expect((await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: p.sub, headers: ua })).status).toBe(201);
    const again = await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: p.sub, headers: ua });
    expect(again.json.device).toBe('iPhone');
    const list = await t.call('GET', '/push/subscriptions', { cookie: parent.cookie });
    expect(list.json).toEqual([again.json]);
    expect(JSON.stringify(list.json)).not.toContain(p.sub.endpoint);
    expect((await t.call('GET', '/push/subscriptions', { cookie: admin })).json).toEqual([]);
  });

  it('Kind löst am Wand-iPad eine Belohnung ein ⇒ Eltern-Handys bekommen Bescheid (das Wand-iPad nicht)', async () => {
    getDb().pushSubs = [];
    const p = phone();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: p.sub });
    const wall = (await t.userCookie(admin, 'wand-belohnung', 'display')).cookie;
    await t.call('PUT', '/settings', { cookie: admin, body: { todos: { rewards: true } } });
    const kid = (await t.call('POST', '/members', { cookie: admin, body: { name: 'Nutzer 3' } })).json.id as string;
    getDb().starTotals[kid] = 30;
    const eis = (await t.call('POST', '/rewards', { cookie: admin, body: { title: 'Eis essen', icon: '🍦', cost: 20 } })).json.id as string;
    sent.length = 0;
    expect((await t.call('POST', `/rewards/${eis}/redeem`, { cookie: wall, body: { memberId: kid } })).status).toBe(201);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const msg = decrypt(sent[0]!.body, p);
    expect(msg.title).toBe('🍦 Nutzer 3 hat eine Belohnung eingelöst');
    expect(msg.body).toMatch(/^„Eis essen“/);
  });

  it('lehnt fremde Adressen und kaputte Schluessel ab', async () => {
    const p = phone();
    for (const body of [
      { ...p.sub, endpoint: 'https://127.0.0.1/x' },
      { ...p.sub, endpoint: 'http://web.push.apple.com/x' },
      { ...p.sub, keys: { ...p.sub.keys, auth: 'AAAA' } },
      { ...p.sub, keys: { ...p.sub.keys, p256dh: Buffer.alloc(65, 3).toString('base64url') } },
      { ...p.sub, keys: { ...p.sub.keys, p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url') } }, // nicht auf der Kurve
      { endpoint: p.sub.endpoint },
    ])
      expect((await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body })).status).toBe(400);
  });

  it('ein unbrauchbarer Geräteschlüssel lässt den Versand scheitern, aber nichts abstürzen', async () => {
    const p = phone();
    const bad = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
    const sub = {
      id: 'kaputt',
      userId: parent.user.id,
      sessionId: '',
      endpoint: p.sub.endpoint,
      p256dh: bad,
      auth: p.sub.keys.auth,
      device: 'iPhone',
      createdAt: '',
      lastOkAt: null,
    };
    await expect(sendTo(sub, { title: 't', body: 'b', tag: 't' } as never)).resolves.toBe('rejected');
  });

  it('erinnert 15 Min. vorher – nur eigene/Familien-Termine – und die Nachricht laesst sich entschluesseln', async () => {
    getDb().pushSubs = [];
    const p = phone();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: p.sub });
    const start = new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 3 * 3600_000);
    const at = start.getTime() - 15 * 60_000;
    const mk = (title: string, memberIds: string[]) =>
      t.call('POST', '/events', {
        cookie: admin,
        body: {
          title,
          start: start.toISOString(),
          end: new Date(start.getTime() + 3600_000).toISOString(),
          allDay: false,
          memberIds,
          location: 'Praxis',
        },
      });
    await mk('Zahnarzt', [parent.user.memberId]);
    // Termin des anderen Elternteils (Kinder zaehlen bei „Meine“ mit – s. push-todos.test.ts)
    const other = (await t.userCookie(admin, 'eltern9', 'member')).user.memberId;
    await mk('Fremd', [other]);
    sent.length = 0;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    expect(await checkReminders(at)).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe(p.sub.endpoint);
    expect(sent[0]!.headers.authorization).toMatch(/^vapid t=.+, k=/);
    expect(sent[0]!.headers['content-encoding']).toBe('aes128gcm');
    const msg = decrypt(sent[0]!.body, p);
    expect(msg.title).toBe('Zahnarzt');
    expect(msg.body).toMatch(/^in 15 Min\. · \d\d:\d\d Uhr · Praxis$/);
    // dieselbe Minute nicht nochmal
    expect(await checkReminders(at)).toBe(0);
    expect(await checkReminders(at + 60_000)).toBe(0);
    expect(sent).toHaveLength(1);
    expect(getDb().pushSubs[0]!.lastOkAt).not.toBeNull();
    // Uhr springt 5 Min. zurück (Zeitabgleich): dieselbe Erinnerung kommt nicht ein zweites Mal
    for (let m = -5; m <= 2; m++) expect(await checkReminders(at + 60_000 + m * 60_000)).toBe(0);
    expect(sent).toHaveLength(1);
    expect(getDb().remindersCheckedAt).toBe(new Date(at + 3 * 60_000).toISOString());
  });

  it('Uhr mehr als 1 Std. zurückgestellt: alte Prüfzeit war falsch, ab jetzt wird neu gezählt', async () => {
    getDb().pushSubs = [];
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    const now = Date.now();
    getDb().remindersCheckedAt = new Date(now + 2 * 3600_000).toISOString(); // stand 2 Std. vor
    expect(await checkReminders(now)).toBe(0);
    expect(getDb().remindersCheckedAt).toBe(new Date(now).toISOString());
  });

  it('Prüfung scheitert (z. B. kaputte Daten): die Minute wird in der nächsten Runde nachgeholt statt übersprungen', async () => {
    getDb().pushSubs = [];
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    const start = new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 5 * 3600_000);
    const at = start.getTime() - 15 * 60_000;
    await t.call('POST', '/events', {
      cookie: admin,
      body: {
        title: 'Nachholen',
        start: start.toISOString(),
        end: new Date(start.getTime() + 3600_000).toISOString(),
        allDay: false,
        memberIds: [parent.user.memberId],
      },
    });
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    const todos = getDb().todos;
    (getDb() as { todos: unknown }).todos = null; // lässt die Aufgaben-Erinnerungen werfen
    sent.length = 0;
    try {
      await expect(checkReminders(at)).rejects.toThrow();
    } finally {
      getDb().todos = todos;
    }
    expect(getDb().remindersCheckedAt).toBe(new Date(at - 60_000).toISOString());
    expect(await checkReminders(at + 60_000)).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it('Kalender ohne jeden Stand (Abruf scheitert nach Neustart): Erinnerungen der übrigen kommen, der Ausfall wird gemeldet', async () => {
    getDb().pushSubs = [];
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    const start = new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 7 * 3600_000);
    const at = start.getTime() - 15 * 60_000;
    const ev = await t.call('POST', '/events', {
      cookie: admin,
      body: {
        title: 'Trotzdem',
        start: start.toISOString(),
        end: new Date(start.getTime() + 3600_000).toISOString(),
        allDay: false,
        memberIds: [parent.user.memberId],
      },
    });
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
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    sent.length = 0;
    try {
      await expect(checkReminders(at)).rejects.toThrow(/Kalender nicht geladen.*verein\.ics/);
      expect(sent).toHaveLength(1); // „Trotzdem“ ist raus
      expect(getDb().remindersCheckedAt).toBe(new Date(at).toISOString()); // nicht doppelt
    } finally {
      getDb().calendars = getDb().calendars.filter((c) => c.id !== 'weg');
      getDb().events = getDb().events.filter((e) => e.id !== (ev.json as { id: string }).id);
    }
  });

  it('Kalender ausgeschaltet: keine Termin-Erinnerung, ein kaputter Kalender meldet keinen Fehler', async () => {
    getDb().pushSubs = [];
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    const start = new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 9 * 3600_000);
    const at = start.getTime() - 15 * 60_000;
    const ev = await t.call('POST', '/events', {
      cookie: admin,
      body: {
        title: 'Aus',
        start: start.toISOString(),
        end: new Date(start.getTime() + 3600_000).toISOString(),
        allDay: false,
        memberIds: [parent.user.memberId],
      },
    });
    getDb().calendars.push({
      id: 'weg2',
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
    getDb().settings.features.calendar = false;
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    sent.length = 0;
    try {
      expect(await checkReminders(at)).toBe(0);
      expect(sent).toHaveLength(0);
    } finally {
      getDb().settings.features.calendar = true;
      getDb().calendars = getDb().calendars.filter((c) => c.id !== 'weg2');
      getDb().events = getDb().events.filter((e) => e.id !== (ev.json as { id: string }).id);
    }
  });

  it('Push-Dienst kurz gestört: die Erinnerung wird erneut versucht statt still verloren', async () => {
    getDb().pushSubs = [];
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    const start = new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 7 * 3600_000);
    const at = start.getTime() - 15 * 60_000;
    await t.call('POST', '/events', {
      cookie: admin,
      body: {
        title: 'Erneut',
        start: start.toISOString(),
        end: new Date(start.getTime() + 3600_000).toISOString(),
        allDay: false,
        memberIds: [parent.user.memberId],
      },
    });
    getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
    const tries: number[] = [];
    setRetryDelays([0, 0]);
    setSender(async () => {
      tries.push(1);
      return { status: tries.length < 3 ? 503 : 201 };
    });
    try {
      expect(await checkReminders(at)).toBe(1);
      await vi.waitFor(() => expect(tries).toHaveLength(3)); // laufen neben der Runde
      await vi.waitFor(() => expect(getDb().pushSubs[0]!.lastOkAt).not.toBeNull());
    } finally {
      setSender(async (url, init) => {
        sent.push({ url, headers: init.headers as Record<string, string>, body: Buffer.from(init.body as Uint8Array) });
        return { status };
      });
    }
  });

  it('Mac schlief: verpasste Erinnerungen werden gezählt und gemeldet (nur ältere als 15 Min., die nicht nachgeholt werden)', async () => {
    getDb().pushSubs = [];
    resetPause();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    // Wochenvorschau aus: fällt das 8-Std.-Fenster auf Sonntag 18 Uhr, käme sie sonst als zweite Nachricht dazu (je nach Testtag rot)
    const me = getDb().users.find((u) => u.memberId === parent.user.memberId)!;
    const weekly = me.reminders.weekly;
    me.reminders.weekly = false;
    onTestFinished(() => {
      me.reminders.weekly = weekly;
    });
    const base = Math.ceil(Date.now() / 60_000) * 60_000 + 30 * 86_400_000;
    const mk = (title: string, h: number) =>
      t.call('POST', '/events', {
        cookie: admin,
        body: {
          title,
          start: new Date(base + h * 3600_000).toISOString(),
          end: new Date(base + (h + 1) * 3600_000).toISOString(),
          allDay: false,
          memberIds: [parent.user.memberId],
        },
      });
    await mk('Verpasst 1', 2);
    await mk('Verpasst 2', 4);
    await mk('Nachgeholt', 8 + 0.2); // Erinnerung 7 Min. vor Ende der Pause ⇒ wird nachgeholt, nicht verpasst
    // Mac schlief 8 Std. (Prüfung zuletzt um base, nächste um base + 8 Std.)
    getDb().remindersCheckedAt = new Date(base).toISOString();
    sent.length = 0;
    expect(await checkReminders(base + 8 * 3600_000)).toBe(1); // nur „Nachgeholt“
    expect(getLastPause()).toMatchObject({
      missed: 2,
      from: new Date(base).toISOString(),
      to: new Date(base + 8 * 3600_000).toISOString(),
    });
    const h = await t.call('GET', '/push/health', { cookie: parent.cookie });
    expect(h.json).toMatchObject({ pause: { missed: 2 }, devices: 1 });
    expect(h.json.sleepMinutes).toBeNull(); // Ruhezeit oben simuliert (unbekannt)
    // kurze Lücke (normale Minute) ändert nichts
    expect(await checkReminders(base + 8 * 3600_000 + 60_000)).toBe(0);
    expect(getLastPause()!.missed).toBe(2);
  });

  it('Vorlauf und Umfang einstellbar; unbekannte Werte werden Standard', async () => {
    const r = await t.call('PUT', '/me/reminders', { cookie: parent.cookie, body: { lead: 60, scope: 'all' } });
    expect(r.json.reminders).toEqual({ lead: 60, scope: 'all', weekly: true, weeklyAt: '18:00', trips: true });
    expect(r.json.passwordHash).toBeUndefined();
    expect(
      (await t.call('PUT', '/me/reminders', { cookie: parent.cookie, body: { lead: 3, weekly: false, weeklyAt: '18:00' } })).json.reminders,
    ).toEqual({ lead: 15, scope: 'mine', weekly: false, weeklyAt: '18:00', trips: true });
  });

  it('Testnachricht; abgelaufenes Geraet (410) wird entfernt', async () => {
    sent.length = 0;
    expect((await t.call('POST', '/push/test', { cookie: parent.cookie })).json).toEqual({ sent: 1, total: 1 });
    status = 410;
    expect((await t.call('POST', '/push/test', { cookie: parent.cookie })).json).toEqual({ sent: 0, total: 1 });
    status = 201;
    expect(getDb().pushSubs).toEqual([]);
    expect((await t.call('POST', '/push/test', { cookie: parent.cookie })).status).toBe(400);
  });

  it('Netzfehler laesst das Geraet bestehen', async () => {
    const p = phone();
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: p.sub });
    setSender(async () => {
      throw new Error('offline');
    });
    expect((await t.call('POST', '/push/test', { cookie: parent.cookie })).json).toEqual({ sent: 0, total: 1 });
    expect(getDb().pushSubs).toHaveLength(1);
    setSender(async () => ({ status: 500 }));
    expect((await t.call('POST', '/push/test', { cookie: parent.cookie })).json.sent).toBe(0);
    expect(getDb().pushSubs).toHaveLength(1);
  });

  it('nur eigene Geraete abmelden; Export ohne Schluessel; Login loeschen entfernt Geraete', async () => {
    const id = getDb().pushSubs[0]!.id;
    expect((await t.call('DELETE', `/push/subscriptions/${id}`, { cookie: admin })).status).toBe(404);
    const exp = await t.call('GET', '/admin/export', { cookie: admin });
    expect(exp.json.vapid).toBeUndefined();
    expect(exp.json.pushSubs).toBeUndefined();
    expect((await t.call('DELETE', `/push/subscriptions/${id}`, { cookie: parent.cookie })).status).toBe(200);
    await t.call('POST', '/push/subscriptions', { cookie: parent.cookie, body: phone().sub });
    await t.call('DELETE', `/users/${parent.user.id}`, { cookie: admin });
    expect(getDb().pushSubs).toEqual([]);
  });

  it('hoechstens 10 Geraete pro Login', async () => {
    for (let i = 0; i < 10; i++)
      expect((await t.call('POST', '/push/subscriptions', { cookie: admin, body: phone().sub })).status).toBe(201);
    expect((await t.call('POST', '/push/subscriptions', { cookie: admin, body: phone().sub })).status).toBe(400);
  });
});

describe('Erinnerungen enden mit der Anmeldung des Geräts', () => {
  const login = async (username: string) =>
    (await t.call('POST', '/auth/login', { body: { username, password: `${username}-passwort-1` } })).cookie!;
  const devices = () => getDb().pushSubs.map((s) => s.device);

  it('Abmelden am iPhone beendet dessen Erinnerungen, andere Geräte bleiben', async () => {
    getDb().pushSubs = [];
    const { cookie: ipad } = await t.userCookie(admin, 'eltern3', 'member');
    const iphone = await login('eltern3');
    await t.call('POST', '/push/subscriptions', { cookie: ipad, body: phone().sub, headers: { 'user-agent': 'Macintosh Mobile' } });
    await t.call('POST', '/push/subscriptions', { cookie: iphone, body: phone().sub, headers: { 'user-agent': 'iPhone' } });
    await t.call('POST', '/auth/logout', { cookie: iphone });
    expect((await t.call('GET', '/push/subscriptions', { cookie: ipad })).json.map((d: { device: string }) => d.device)).toEqual(['iPad']);
  });

  it('Passwort ändern meldet andere Geräte ab – auch deren Erinnerungen', async () => {
    getDb().pushSubs = [];
    const { cookie: here } = await t.userCookie(admin, 'eltern4', 'member');
    const lost = await login('eltern4');
    await t.call('POST', '/push/subscriptions', { cookie: lost, body: phone().sub, headers: { 'user-agent': 'iPhone' } });
    expect(devices()).toEqual(['iPhone']);
    expect(
      (await t.call('PUT', '/me/password', { cookie: here, body: { current: 'eltern4-passwort-1', next: 'eltern4-passwort-2' } })).status,
    ).toBe(200);
    sent.length = 0;
    expect((await t.call('POST', '/push/test', { cookie: here })).status).toBe(400);
    expect(sent).toHaveLength(0);
    expect(devices()).toEqual([]);
  });

  it('Rolle „Wand-Display“ entfernt die Geräte', async () => {
    getDb().pushSubs = [];
    const { cookie, user } = await t.userCookie(admin, 'eltern5', 'member');
    await t.call('POST', '/push/subscriptions', { cookie, body: phone().sub });
    await t.call('PATCH', `/users/${user.id}`, { cookie: admin, body: { role: 'display' } });
    expect(getDb().pushSubs).toEqual([]);
  });

  it('ohne Geräte schreibt die Minuten-Prüfung nichts auf die Platte', async () => {
    getDb().pushSubs = [];
    flush();
    const before = readFileSync(join(DATA_DIR, 'db.json'), 'utf8');
    await checkReminders(Date.now() + 60_000);
    await new Promise((r) => setTimeout(r, 400));
    expect(readFileSync(join(DATA_DIR, 'db.json'), 'utf8')).toBe(before);
  });
});
