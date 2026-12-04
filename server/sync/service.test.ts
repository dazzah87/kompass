// Ende-zu-Ende ueber die echte App mit simuliertem Google-Server (fetch wird ersetzt).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, getDb } from '../store';
import { testApp } from '../test-utils';
import { clearCache, pollOnce } from './service';

let t: ReturnType<typeof testApp>;
let admin: string;
let googleEvents: object[];
const calls: { method: string; url: string; body?: unknown }[] = [];

function fakeGoogle(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input);
  const method = init?.method ?? 'GET';
  calls.push({ method, url, body: init?.body && typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : init?.body });
  const json = (status: number, data: unknown) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(data), { status }));
  if (url.startsWith('https://oauth2.googleapis.com/token')) return json(200, { access_token: 'neu', expires_in: 3600 });
  if (init?.headers && (init.headers as Record<string, string>).Authorization === 'Bearer abgelaufen') return json(401, { error: { message: 'expired' } });
  if (url.includes('/events?')) return json(200, { items: googleEvents });
  if (method === 'POST' || method === 'PATCH') return json(200, { id: 'neu' });
  if (method === 'DELETE') return json(204, null);
  return json(404, {});
}

const account = (over: Partial<SyncAccountPrivate> = {}): SyncAccountPrivate => ({
  id: 'acc1', memberId: 'm-2', provider: 'google', email: 'nutzer@gmail.com', defaultCalendarId: 'primary', lastSync: null, lastError: null,
  calendars: [{ id: 'primary', name: 'Hauptkalender', enabled: true, writable: true }, { id: 'feiertage', name: 'Feiertage', enabled: true, writable: false }],
  secret: { accessToken: 'gueltig', refreshToken: 'r', expiresAt: Date.now() + 3600_000 }, ...over,
});

beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
  calls.length = 0;
  clearCache();
  googleEvents = [{ id: 'g1', summary: 'Zahnarzt', start: { dateTime: '2026-12-04T09:00:00Z' }, end: { dateTime: '2026-12-04T10:00:00Z' } }];
  vi.stubGlobal('fetch', vi.fn(fakeGoogle));
  getDb().accounts.push(account());
});
afterEach(() => vi.unstubAllGlobals());

const range = 'from=2026-12-01T00:00:00Z&to=2026-12-08T00:00:00Z';

describe('Sync mit Google (simuliert)', () => {
  it('zeigt Termine in der Farbe der Person, mit Verweis zum Bearbeiten', async () => {
    const r = await t.call('GET', `/events?${range}`, { cookie: admin });
    const e = r.json.find((x: { origin: string }) => x.origin === 'remote');
    expect(e).toMatchObject({ title: 'Zahnarzt', memberIds: ['m-2'], remote: { accountId: 'acc1', calendarId: 'primary', eventId: 'g1' } });
  });

  it('neuer Termin landet im gewählten Google-Kalender (inkl. Serie)', async () => {
    const r = await t.call('POST', '/sync/events', { cookie: admin, body: { accountId: 'acc1', calendarId: 'primary', title: 'Training', start: '2026-12-07T16:00:00Z', end: '2026-12-07T17:00:00Z', repeat: 'weekly' } });
    expect(r.status).toBe(201);
    const post = calls.find((c) => c.method === 'POST' && c.url.includes('/calendars/primary/events'));
    expect(post?.body).toMatchObject({ summary: 'Training', recurrence: ['RRULE:FREQ=WEEKLY'] });
  });

  it('nur Eltern dürfen Online-Kalender ändern, das Wand-Display nicht', async () => {
    const { cookie: wall } = await t.userCookie(admin, 'wand', 'display');
    const ev = { title: 'x', start: '2026-12-07T16:00:00Z', end: '2026-12-07T17:00:00Z' };
    const ref = { accountId: 'acc1', calendarId: 'primary', eventId: 'g1', recurring: false };
    expect((await t.call('POST', '/sync/events', { cookie: wall, body: { accountId: 'acc1', calendarId: 'primary', ...ev } })).status).toBe(403);
    expect((await t.call('PATCH', '/sync/events', { cookie: wall, body: { ref, ...ev } })).status).toBe(403);
    expect((await t.call('POST', '/sync/events/delete', { cookie: wall, body: { ref, scope: 'one', start: ev.start } })).status).toBe(403);
    expect(calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
  });

  it('schreibt nicht in schreibgeschützte Kalender und nicht in fremde Konten', async () => {
    const ev = { title: 'x', start: '2026-12-07T16:00:00Z', end: '2026-12-07T17:00:00Z' };
    expect((await t.call('POST', '/sync/events', { cookie: admin, body: { accountId: 'acc1', calendarId: 'feiertage', ...ev } })).status).toBe(403);
    expect((await t.call('POST', '/sync/events', { cookie: admin, body: { accountId: 'gibts-nicht', calendarId: 'primary', ...ev } })).status).toBe(404);
  });

  it('löscht ein Vorkommen oder die ganze Serie', async () => {
    const ref = { accountId: 'acc1', calendarId: 'primary', eventId: 'b_20261207', seriesId: 'b', recurring: true };
    await t.call('POST', '/sync/events/delete', { cookie: admin, body: { ref, scope: 'one', start: '2026-12-07T16:00:00Z' } });
    await t.call('POST', '/sync/events/delete', { cookie: admin, body: { ref, scope: 'series', start: '2026-12-07T16:00:00Z' } });
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.url.split('/').pop())).toEqual(['b_20261207', 'b']);
  });

  it('erneuert abgelaufene Tokens automatisch', async () => {
    getDb().accounts[0]!.secret = { accessToken: 'abgelaufen', refreshToken: 'r', expiresAt: Date.now() - 1 };
    await new Promise((r) => setTimeout(r, 400)); // ausstehendes Speichern aus dem Test-Aufbau abwarten
    await t.call('GET', `/events?${range}`, { cookie: admin });
    // zwei Kalender laden parallel, erneuert wird trotzdem nur einmal
    expect(calls.filter((c) => c.url.startsWith('https://oauth2.googleapis.com/token'))).toHaveLength(1);
    expect(getDb().accounts[0]!.secret.accessToken).toBe('neu');
    // und dauerhaft gespeichert (ueberlebt einen Neustart)
    await new Promise((r) => setTimeout(r, 400)); // Speichern ist um 300 ms verzoegert
    expect(readFileSync(join(DATA_DIR, 'db.json'), 'utf8')).toMatch(/"accessToken": "neu"/);
  });

  it('Abgleich erkennt Änderungen von außen (z. B. am Handy eingetragen)', async () => {
    await pollOnce();
    expect(await pollOnce()).toBe(false);
    googleEvents = [...googleEvents, { id: 'g2', summary: 'Neu vom Handy', start: { date: '2026-12-05' }, end: { date: '2026-12-06' } }];
    expect(await pollOnce()).toBe(true);
  });

  it('gibt Zugangsdaten nie heraus und zählt Konten zum 5er-Limit', async () => {
    const list = await t.call('GET', '/sync/accounts', { cookie: admin });
    expect(JSON.stringify(list.json)).not.toMatch(/gueltig|refreshToken|secret/);
    const exp = await t.call('GET', '/admin/export', { cookie: admin });
    expect(JSON.stringify(exp.json)).not.toMatch(/gueltig|"secret"/);
    for (let i = 0; i < 4; i++) await t.call('POST', '/calendars', { cookie: admin, body: { provider: 'ics', url: `https://example.org/${i}.ics`, memberId: 'm-2' } });
    expect((await t.call('POST', '/calendars', { cookie: admin, body: { provider: 'ics', url: 'https://example.org/x.ics', memberId: 'm-2' } })).status).toBe(400);
  });

  it('Person löschen trennt auch ihre Konten', async () => {
    await t.call('DELETE', '/members/m-2', { cookie: admin });
    expect(getDb().accounts).toHaveLength(0);
  });
});
