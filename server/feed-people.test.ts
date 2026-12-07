// „Für wen?“ bei Terminen aus Kalender-Links (z. B. Google als iCal-Link): nur in Kompass, Wand-iPad nur mit Eltern-PIN.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarSourcePrivate } from '../shared/types';

const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:spiel@test\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:20261205T183000Z\r\nDTEND:20261205T203000Z\r\nSUMMARY:Fußball\r\nEND:VEVENT\r\nEND:VCALENDAR';
vi.mock('./net.js', async (orig) => ({ ...(await orig<typeof import('./net.ts')>()), fetchIcs: vi.fn(async () => ICS) }));
const { invalidate } = await import('./calendar');
const { getDb } = await import('./store');
const { testApp } = await import('./test-utils');

const feed: CalendarSourcePrivate = {
  id: 'f1', name: 'Google', account: 'google.ics', provider: 'ics', memberId: null, memberIds: [], enabled: true,
  url: 'https://kalender.example/privat.ics', lastSync: null, lastError: null,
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
const game = async () => (await t.call('GET', `/events?${range}`, { cookie: admin })).json.find((x: { origin: string }) => x.origin === 'feed');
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
});
