// Outlook-Abgleich Ende-zu-Ende über die echte App mit simuliertem Microsoft-Server (fetch wird ersetzt).
// Gegenstück zu service.test.ts (Google): Abgleich, Tokens, Schreiben über die Routen – echte Konten sind nicht erreichbar.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';
import { getDb } from '../store';
import { testApp } from '../test-utils';
import { clearCache, pollOnce, remoteEvents } from './service';

const TOKEN_URL = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
const DAY = 86400_000;
let t: ReturnType<typeof testApp>;
let admin: string;
let graphEvents: Record<string, unknown>[];
let tokenAnswer: { status: number; body: Record<string, unknown> };
const calls: { method: string; url: string; body?: unknown }[] = [];

const json = (status: number, data: unknown) => Promise.resolve(new Response(status === 204 ? null : JSON.stringify(data), { status }));
function fakeGraph(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input),
    method = init?.method ?? 'GET';
  const body = typeof init?.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : init?.body;
  calls.push({ method, url, body });
  if (url === TOKEN_URL) return json(tokenAnswer.status, tokenAnswer.body);
  if ((init?.headers as Record<string, string> | undefined)?.Authorization === 'Bearer abgelaufen')
    return json(401, { error: { message: 'expired' } });
  if (url.includes('/calendarView?')) {
    if (!url.includes('/calendars/cal1/')) return json(200, { value: [] }); // Feiertags-Kalender: leer
    // wie Graph: nur Termine im gefragten Zeitraum, Zeiten in UTC ohne „Z“
    const q = new URL(url).searchParams;
    const lo = Date.parse(q.get('startDateTime')!),
      hi = Date.parse(q.get('endDateTime')!);
    const at = (e: Record<string, unknown>) => Date.parse(`${(e.start as { dateTime: string }).dateTime}Z`);
    return json(200, { value: graphEvents.filter((e) => at(e) >= lo && at(e) < hi) });
  }
  if (method === 'GET' && url.includes('/me/events/')) return json(200, { bodyPreview: '' });
  if (method === 'POST') return json(201, { id: 'neu' });
  if (method === 'PATCH') return json(200, {});
  if (method === 'DELETE') return json(204, null);
  return json(404, {});
}

const soon = (days: number, h: number) =>
  new Date(Date.now() + days * DAY).toISOString().slice(0, 11) + `${String(h).padStart(2, '0')}:00:00.0000000`;
const ev = (id: string, subject: string, extra: Record<string, unknown> = {}) => ({
  id,
  subject,
  isAllDay: false,
  start: { dateTime: soon(1, 9) },
  end: { dateTime: soon(1, 10) },
  ...extra,
});
const account = (over: Partial<SyncAccountPrivate> = {}): SyncAccountPrivate => ({
  id: 'ms1',
  memberId: 'm-2',
  provider: 'microsoft',
  email: 'nutzer@outlook.com',
  defaultCalendarId: 'cal1',
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
  calendars: [
    { id: 'cal1', name: 'Hauptkalender', enabled: true, writable: true },
    { id: 'ferien', name: 'Feiertage', enabled: true, writable: false },
  ],
  secret: { accessToken: 'gueltig', refreshToken: 'r-alt', expiresAt: Date.now() + 3600_000 },
  ...over,
});
const tokenCalls = () => calls.filter((c) => c.url === TOKEN_URL);
const week = () => remoteEvents(new Date(Date.now() - DAY), new Date(Date.now() + 7 * DAY));

beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
  calls.length = 0;
  clearCache();
  graphEvents = [ev('o1', 'Elternabend')];
  tokenAnswer = { status: 200, body: { access_token: 'neu', refresh_token: 'r-neu', expires_in: 3600 } };
  vi.stubGlobal('fetch', vi.fn(fakeGraph));
  getDb().accounts.push(account());
});
afterEach(() => vi.unstubAllGlobals());

describe('Outlook-Abgleich (simuliert)', () => {
  it('Termine erscheinen bei der Person des Kontos, ganztägig am richtigen Tag, Serien mit Kennung', async () => {
    const day = new Date(Date.now() + 2 * DAY).toISOString().slice(0, 10);
    const next = new Date(Date.now() + 3 * DAY).toISOString().slice(0, 10);
    graphEvents.push(
      {
        id: 'o2',
        subject: 'Schulfest',
        isAllDay: true,
        start: { dateTime: `${day}T00:00:00.0000000` },
        end: { dateTime: `${next}T00:00:00.0000000` },
      },
      ev('o3', 'Fußball', { type: 'occurrence', seriesMasterId: 'serie1' }),
    );
    const list = await week();
    const by = (id: string) => list.find((e) => e.id === `ms1:${id}`)!;
    expect(by('o1')).toMatchObject({
      title: 'Elternabend',
      memberIds: ['m-2'],
      calendarName: 'nutzer@outlook.com',
      remote: { accountId: 'ms1', calendarId: 'cal1', eventId: 'o1' },
    });
    expect(by('o2')).toMatchObject({ allDay: true, start: day, end: next });
    expect(by('o3')).toMatchObject({ series: 'ms1:~serie1', remote: { seriesId: 'serie1', recurring: true } });
  });

  it('erkennt Änderungen von außen: neu, verschoben und abgesagt', async () => {
    await pollOnce();
    expect(await pollOnce()).toBe(false); // nichts geändert ⇒ kein Neuladen auf allen Geräten
    graphEvents.push(ev('o2', 'Neu am Handy'));
    expect(await pollOnce()).toBe(true);
    graphEvents[0] = ev('o1', 'Elternabend', { start: { dateTime: soon(1, 11) }, end: { dateTime: soon(1, 12) } });
    expect(await pollOnce()).toBe(true);
    graphEvents[0] = ev('o1', 'Elternabend', { isCancelled: true });
    expect(await pollOnce()).toBe(true);
    expect((await week()).map((e) => e.title)).toEqual(['Neu am Handy']); // Abgesagtes verschwindet
    expect(getDb().accounts[0]!.lastError).toBeNull();
  });

  it('Abgleich läuft nie doppelt: ein zweiter Aufruf während einer Runde wartet auf diese', async () => {
    const a = pollOnce();
    expect(pollOnce()).toBe(a);
    await a;
    const b = pollOnce(); // danach wieder eine neue Runde
    expect(b).not.toBe(a);
    await b;
  });

  it('abgelaufener Zugang: erneuert bei Microsoft und übernimmt den neuen Refresh-Token', async () => {
    getDb().accounts[0]!.secret = { accessToken: 'abgelaufen', refreshToken: 'r-alt', expiresAt: Date.now() - 1 };
    await pollOnce();
    expect(tokenCalls()).toHaveLength(1); // zwei Kalender, trotzdem nur einmal erneuert
    expect(String(tokenCalls()[0]!.body)).toContain('refresh_token=r-alt');
    expect(getDb().accounts[0]!.secret).toMatchObject({ accessToken: 'neu', refreshToken: 'r-neu' });
    // Gegenprobe: ohne neuen Refresh-Token bleibt der alte
    tokenAnswer = { status: 200, body: { access_token: 'neu2', expires_in: 3600 } };
    getDb().accounts[0]!.secret.expiresAt = Date.now() - 1;
    await pollOnce();
    expect(getDb().accounts[0]!.secret).toMatchObject({ accessToken: 'neu2', refreshToken: 'r-neu' });
  });

  it('Zugang abgelehnt (401), obwohl er noch gültig schien: einmal erneuern und wiederholen', async () => {
    getDb().accounts[0]!.secret.accessToken = 'abgelaufen';
    expect((await week()).map((e) => e.title)).toContain('Elternabend');
    expect(tokenCalls()).toHaveLength(1);
  });

  it('Zugang widerrufen (invalid_grant): „neu verbinden“ am Konto, andere Konten laufen weiter', async () => {
    getDb().accounts.push(
      account({
        id: 'ms2',
        memberId: null,
        email: 'zweit@outlook.com',
        calendars: [{ id: 'cal2', name: 'Schule', enabled: true, writable: true }],
      }),
    );
    getDb().accounts[0]!.secret.expiresAt = Date.now() - 1;
    tokenAnswer = { status: 400, body: { error: 'invalid_grant', error_description: 'AADSTS70000' } };
    await pollOnce();
    const [broken, other] = getDb().accounts;
    expect(broken!.lastError).toMatch(/neu verbinden/);
    expect(other!.lastError).toBeNull();
    expect((await t.call('GET', '/sync/accounts', { cookie: admin })).json.find((a: { id: string }) => a.id === 'ms1').lastError).toMatch(
      /neu verbinden/,
    );
  });

  it('Graph gestört (503): Fehler am Konto, letzter Stand bleibt; danach verschwindet der Fehler wieder', async () => {
    await week();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => json(503, { error: { message: 'Service unavailable' } })),
    );
    await pollOnce();
    const acc = getDb().accounts[0]!;
    expect(acc.lastError).toMatch(/^Anbieter hat gerade eine Störung – Kompass pausiert den Abgleich bis/);
    expect((await week()).map((e) => e.title)).toContain('Elternabend');
    vi.stubGlobal('fetch', vi.fn(fakeGraph));
    const later = Date.now() + 2 * 60_000; // nach der ersten Pause (2 Min.)
    vi.spyOn(Date, 'now').mockReturnValue(later);
    try {
      await pollOnce();
      expect(acc.lastError).toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe('Outlook über die App schreiben (simuliert)', () => {
  const when = { start: '2026-12-07T16:00:00Z', end: '2026-12-07T17:00:00Z' };

  it('anlegen, ändern, löschen landen bei Graph – danach wird neu geladen', async () => {
    await week();
    const n = calls.length;
    const created = await t.call('POST', '/sync/events', {
      cookie: admin,
      body: { accountId: 'ms1', calendarId: 'cal1', title: 'Training', ...when, repeat: 'weekly', writeId: 'formular-1234567890ab' },
    });
    expect(created.status).toBe(201);
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      url: 'https://graph.microsoft.com/v1.0/me/calendars/cal1/events',
      body: { subject: 'Training', transactionId: 'formular-1234567890ab' },
    });
    const ref = { accountId: 'ms1', calendarId: 'cal1', eventId: 'occ1', seriesId: 'serie1', recurring: true };
    expect((await t.call('PATCH', '/sync/events', { cookie: admin, body: { ref, title: 'Training (Halle)', ...when } })).status).toBe(200);
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({
      url: 'https://graph.microsoft.com/v1.0/me/events/occ1',
      body: { subject: 'Training (Halle)' },
    });
    expect((await t.call('POST', '/sync/events/delete', { cookie: admin, body: { ref, scope: 'series', start: when.start } })).status).toBe(
      200,
    );
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => new URL(c.url).pathname)).toEqual(['/v1.0/me/events/serie1']);
    // Zwischenspeicher geleert: der nächste Abruf fragt Graph wirklich
    const before = calls.length;
    await week();
    expect(calls.length).toBeGreaterThan(before);
    expect(before).toBeGreaterThan(n);
  });

  it('schreibt nicht in schreibgeschützte Outlook-Kalender', async () => {
    const r = await t.call('POST', '/sync/events', {
      cookie: admin,
      body: { accountId: 'ms1', calendarId: 'ferien', title: 'x', ...when },
    });
    expect(r.status).toBe(403);
    expect(calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
  });
});
