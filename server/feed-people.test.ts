// „Für wen?“ bei Terminen aus Kalender-Links (z. B. Google als iCal-Link): nur in Kompass, Wand-iPad nur mit Eltern-PIN.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarSourcePrivate } from '../shared/types';

const ICS =
  'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:spiel@test\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:20261205T183000Z\r\nDTEND:20261205T203000Z\r\nSUMMARY:Fußball\r\nEND:VEVENT\r\n' +
  'BEGIN:VEVENT\r\nUID:training@test\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:20261201T170000Z\r\nDTEND:20261201T180000Z\r\nRRULE:FREQ=DAILY;COUNT=5\r\nSUMMARY:Training\r\nEND:VEVENT\r\nEND:VCALENDAR';
vi.mock('./net.js', async (orig) => ({ ...(await orig<typeof import('./net.ts')>()), fetchIcs: vi.fn(async () => ICS) }));
const { invalidate } = await import('./calendar');
const { getDb } = await import('./store');
const { testApp } = await import('./test-utils');

const feed: CalendarSourcePrivate = {
  id: 'f1',
  name: 'Google',
  account: 'google.ics',
  provider: 'ics',
  memberId: null,
  memberIds: [],
  enabled: true,
  url: 'https://kalender.example/privat.ics',
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
};
let t: ReturnType<typeof testApp>;
let admin: string;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-07T12:00:00Z'));
  t = testApp();
  admin = await t.setupAdmin();
  getDb().calendars = [structuredClone(feed)];
  invalidate('f1');
});
afterEach(() => vi.useRealTimers());

const range = 'from=2026-12-01T00:00:00Z&to=2026-12-08T00:00:00Z';
type Ev = { id: string; origin: string; title: string; end: string; series?: string; peopleScope?: string; memberIds: string[] };
const all = async (): Promise<Ev[]> => (await t.call('GET', `/events?${range}`, { cookie: admin })).json;
const game = async () => (await all()).find((x) => x.origin === 'feed' && x.title === 'Fußball')!;
const trainings = async () => (await all()).filter((x) => x.title === 'Training');
const put = (body: object, cookie = admin) => t.call('PUT', '/sync/events/people', { cookie, body });

describe('Für wen? bei Kalender-Links', () => {
  it('ganze Familie ⇒ gewählt Elternteil + Kind; zurück auf „Alle“ ⇒ nichts gespeichert', async () => {
    const e = await game();
    expect(e.memberIds).toEqual([]);
    expect((await put({ id: e.id, memberIds: ['m-1', 'm-3'], end: e.end })).status).toBe(200);
    expect((await game()).memberIds).toEqual(['m-1', 'm-3']);
    expect((await put({ id: e.id, memberIds: [], end: e.end })).status).toBe(200);
    expect(getDb().eventPeople).toEqual({});
  });

  it('Wand-iPad: ohne Eltern-PIN abgelehnt', async () => {
    const e = await game();
    const { cookie: wall } = await t.userCookie(admin, 'wand', 'display');
    getDb().parentPin = 'gesetzt'; // irgendeine PIN ⇒ Wand ist gesperrt
    const r = await put({ id: e.id, memberIds: ['m-3'], end: e.end }, wall);
    expect(r.status).toBe(403);
    expect(r.json.pin).toBe(true);
    expect(getDb().eventPeople).toEqual({});
  });

  it('Link löschen entfernt seine Zuordnungen; unbekannte Quelle abgelehnt', async () => {
    const e = await game();
    await put({ id: e.id, memberIds: ['m-3'], end: e.end });
    expect((await put({ id: 'f2:x:1', memberIds: ['m-3'], end: e.end })).status).toBe(400);
    expect((await put({ id: 'f1:beliebig', memberIds: ['m-3'], end: e.end })).status).toBe(400); // keine Termin-Kennung
    expect((await t.call('DELETE', '/calendars/f1', { cookie: admin })).status).toBe(200);
    expect(getDb().eventPeople).toEqual({});
  });

  it('Serie: nur dieser Termin oder ganze Serie', async () => {
    const [a, b, c] = await trainings();
    expect(a!.series).toBe('f1:training@test');
    expect((await game()).series).toBeUndefined(); // Einzeltermin
    expect((await put({ id: a!.id, series: a!.series, scope: 'series', memberIds: ['m-1', 'm-3'], end: a!.end })).status).toBe(200);
    expect((await trainings()).map((x) => x.memberIds)).toEqual(Array(5).fill(['m-1', 'm-3']));
    expect((await trainings()).every((x) => x.peopleScope === 'series')).toBe(true); // öffnet wieder mit „Ganze Serie“
    expect((await put({ id: b!.id, series: b!.series, scope: 'one', memberIds: ['m-2'], end: b!.end })).status).toBe(200);
    expect((await trainings()).map((x) => x.memberIds[0])).toEqual(['m-1', 'm-2', 'm-1', 'm-1', 'm-1']);
    expect((await trainings()).map((x) => x.peopleScope)).toEqual(['series', undefined, 'series', 'series', 'series']);
    // ganze Serie neu ⇒ auch der einzeln geänderte folgt
    await put({ id: c!.id, series: c!.series, scope: 'series', memberIds: ['m-3'], end: c!.end });
    expect((await trainings()).map((x) => x.memberIds)).toEqual(Array(5).fill(['m-3']));
  });

  it('Serie muss zum Termin gehören', async () => {
    const [a] = await trainings();
    for (const series of ['f1:anders@test', 'f1:', 'f2:training@test', 'f1']) {
      expect((await put({ id: a!.id, series, scope: 'series', memberIds: ['m-3'], end: a!.end })).status).toBe(400);
    }
    expect((await put({ id: a!.id, scope: 'series', memberIds: ['m-3'], end: a!.end })).status).toBe(400);
    expect(getDb().eventPeople).toEqual({});
  });

  it('„Ganze Serie“ ohne andere Personen bleibt gewählt (öffnet nicht wieder mit „Nur dieser Termin“)', async () => {
    const [a] = await trainings();
    expect(a!.peopleScope).toBeUndefined();
    expect((await put({ id: a!.id, series: a!.series, scope: 'series', memberIds: [], end: a!.end })).status).toBe(200);
    expect((await trainings()).map((x) => x.peopleScope)).toEqual(Array(5).fill('series'));
  });
});
