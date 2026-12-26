// Erinnerung am Vorabend einer Dienstreise Ende-zu-Ende: Reise anlegen, 18-Uhr-Minute prüfen, Nachricht wie ein iPhone entschlüsseln.
import { beforeAll, describe, expect, it } from 'vitest';
import { zonedTime } from '../shared/zone.ts';
import { setSender } from './push/send.ts';
import { checkReminders } from './push/service.ts';
import { decrypt, phone } from './test-push.ts';
import { TZ } from './config.ts';
import { getDb } from './store.ts';
import { testApp } from './test-utils';

const t = testApp();
const sent: Buffer[] = [];
setSender(async (_url, init) => {
  sent.push(Buffer.from(init.body as Uint8Array));
  return { status: 201 };
});
const home = phone(),
  away = phone();
let admin = '';

beforeAll(async () => {
  admin = await t.setupAdmin(); // Elternteil m-2
  const other = await t.userCookie(admin, 'eltern1', 'admin', { memberId: 'm-1' }); // Elternteil m-1; m-3 bleibt Kind
  for (const c of getDb().calendars) if (c.provider === 'demo') c.enabled = false;
  await t.call('PATCH', '/members/m-3', { cookie: admin, body: { birthday: '2022-05-20' } });
  await t.call('POST', '/push/subscriptions', { cookie: other.cookie, body: home.sub });
  await t.call('POST', '/push/subscriptions', { cookie: admin, body: away.sub });
});

/** Um 18:00 prüfen (Vorgabe Di 16.3.2027, kein Sonntag: keine Wochenvorschau) und die Nachrichten je Gerät lesen */
async function sixPm(day = '2027-03-16') {
  sent.length = 0;
  const at = zonedTime(day, '18:00', TZ);
  getDb().remindersCheckedAt = new Date(at - 60_000).toISOString();
  await checkReminders(at);
  return sent
    .map((b) => {
      try {
        return { to: 'home', ...decrypt(b, home) };
      } catch {
        return { to: 'away', ...decrypt(b, away) };
      }
    })
    .filter((m) => m.tag?.startsWith('reise-'));
}

describe('Erinnerung vor einer Dienstreise', () => {
  it('ohne Reise morgen: nichts', async () => {
    expect(await sixPm()).toEqual([]);
  });

  it('Reise beginnt morgen: nur wer da bleibt bekommt „Morgen bist du allein“', async () => {
    await t.call('POST', '/events', {
      cookie: admin,
      body: { title: 'Tagung Leipzig', start: '2027-03-17', end: '2027-03-20', allDay: true, memberIds: ['m-2'] },
    });
    const msgs = await sixPm();
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ to: 'home', title: 'Morgen bist du allein', body: 'Nutzer 2: Tagung Leipzig bis Fr 19.3.' });
  });
});

describe('„Name in Ort“ als Dienstreise', () => {
  it('GET /events kennzeichnet nur den Termin eines Elternteils, nicht den des Kindes', async () => {
    const add = (title: string, memberId: string) =>
      t.call('POST', '/events', {
        cookie: admin,
        body: { title, start: '2027-01-13', end: '2027-01-16', allDay: true, memberIds: [memberId] },
      });
    await add('Nutzer 2 in HH', 'm-2');
    // so kommt er oft aus Google: mit Uhrzeit über mehrere Tage
    await t.call('POST', '/events', {
      cookie: admin,
      body: {
        title: 'Nutzer 2 in Köln',
        start: '2027-01-13T07:00:00.000Z',
        end: '2027-01-15T17:00:00.000Z',
        allDay: false,
        memberIds: ['m-2'],
      },
    });
    const kid = getDb().members.find((m) => m.id === 'm-3')!.name;
    await add(`${kid} in HH`, 'm-3');
    const res = await t.call('GET', '/events?from=2027-01-12T00:00:00Z&to=2027-01-17T00:00:00Z', { cookie: admin });
    const events = res.json as { title: string; trip?: true }[];
    expect(events.find((e) => e.title === 'Nutzer 2 in HH')?.trip).toBe(true);
    expect(events.find((e) => e.title === 'Nutzer 2 in Köln')?.trip).toBe(true);
    expect(events.find((e) => e.title === `${kid} in HH`)).toBeDefined();
    expect(events.find((e) => e.title === `${kid} in HH`)?.trip).toBeUndefined();
  });

  it('Ort mitten im Familien-Urlaub: kein Kennzeichen (GET /events)', async () => {
    const add = (title: string, start: string, end: string, memberIds: string[]) =>
      t.call('POST', '/events', { cookie: admin, body: { title, start, end, allDay: true, memberIds } });
    await add('Urlaub', '2027-08-02', '2027-08-14', []);
    await add('Nutzer 2 in Rom', '2027-08-04', '2027-08-07', ['m-2']);
    const res = await t.call('GET', '/events?from=2027-08-01T00:00:00Z&to=2027-08-20T00:00:00Z', { cookie: admin });
    const rome = (res.json as { title: string; trip?: true }[]).find((e) => e.title === 'Nutzer 2 in Rom');
    expect(rome).toBeDefined();
    expect(rome!.trip).toBeUndefined();
  });

  // Am Vorabend wird nur ein Tag geladen – entscheiden muss trotzdem die ganze Reise
  it('Hinweis am Vorabend: Abreise am Samstag vor dem Urlaub ⇒ keiner; Reise über den Urlaub hinaus ⇒ Hinweis', async () => {
    const add = (title: string, start: string, end: string, memberIds: string[]) =>
      t.call('POST', '/events', { cookie: admin, body: { title, start, end, allDay: true, memberIds } });
    await add('Urlaub', '2027-07-12', '2027-07-24', []); // Mo–Fr, zwei Wochen
    await add('Nutzer 2 in Rom', '2027-07-10', '2027-07-26', ['m-2']);
    expect(await sixPm('2027-07-09')).toEqual([]);
    await add('Urlaub', '2027-09-06', '2027-09-18', []);
    await add('Nutzer 2 in Köln', '2027-09-16', '2027-09-22', ['m-2']); // Do im Urlaub bis Di danach
    expect((await sixPm('2027-09-15')).map((m) => m.body)).toEqual(['Nutzer 2: Nutzer 2 in Köln bis Di 21.9.']);
  });
});
