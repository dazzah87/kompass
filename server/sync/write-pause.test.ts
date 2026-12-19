// Speichern in Google/Outlook während einer Pause (Anbieter bremst): der letzte gute Stand bleibt, die Pause zählt weiter.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';
import { getDb } from '../store';
import { testApp } from '../test-utils';
import { FIRST_PAUSE_MS } from './backoff';
import { clearCache, pollOnce, remoteEvents } from './service';

let t: ReturnType<typeof testApp>;
let admin: string;
let throttleReads = false;
const reads: number[] = [];

const json = (status: number, data: unknown) => Promise.resolve(new Response(JSON.stringify(data), { status }));
function fakeGoogle(input: RequestInfo | URL, init?: RequestInit) {
  const url = String(input);
  const method = init?.method ?? 'GET';
  if (method === 'POST') return json(200, { id: 'neu' });
  if (url.includes('/events?')) {
    reads.push(Date.now());
    if (throttleReads) return json(429, { error: { message: 'Rate Limit Exceeded' } });
    return json(200, {
      items: [{ id: 'g1', summary: 'Zahnarzt', start: { dateTime: '2026-12-04T09:00:00Z' }, end: { dateTime: '2026-12-04T10:00:00Z' } }],
    });
  }
  return json(404, {});
}

const account: SyncAccountPrivate = {
  id: 'acc1',
  memberId: 'm-2',
  provider: 'google',
  email: 'nutzer@gmail.com',
  defaultCalendarId: 'primary',
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
  calendars: [{ id: 'primary', name: 'Hauptkalender', enabled: true, writable: true }],
  secret: { accessToken: 'gueltig', refreshToken: 'r', expiresAt: Date.now() + 3600_000 },
};
const from = new Date('2026-12-01'),
  to = new Date('2026-12-08');
const titles = async () => (await remoteEvents(from, to)).map((e) => e.title);
const body = { accountId: 'acc1', calendarId: 'primary', title: 'Training', start: '2026-12-05T16:00:00Z', end: '2026-12-05T17:00:00Z' };

beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
  clearCache();
  throttleReads = false;
  reads.length = 0;
  vi.stubGlobal('fetch', vi.fn(fakeGoogle));
  getDb().accounts.push(structuredClone(account));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('Speichern klappt, Lesen wird gebremst: bekannte Termine bleiben sichtbar (samt Erinnerungen)', async () => {
  expect(await titles()).toEqual(['Zahnarzt']);
  throttleReads = true;
  await pollOnce(); // Pause beginnt
  expect((await t.call('POST', '/sync/events', { cookie: admin, body })).status).toBe(201);
  expect(await titles()).toEqual(['Zahnarzt']);
});

it('nach dem Speichern wird sofort neu gefragt (der neue Termin soll erscheinen), die Pause verdoppelt sich aber weiter', async () => {
  await titles();
  throttleReads = true;
  const t0 = Date.now();
  const at = vi.spyOn(Date, 'now').mockReturnValue(t0);
  await pollOnce(); // erste Pause: 2 Min.
  expect((await t.call('POST', '/sync/events', { cookie: admin, body })).status).toBe(201);
  const before = reads.length;
  await titles(); // trotz laufender Pause einmal gefragt – erneut gebremst ⇒ nächste Pause 4 Min.
  expect(reads.length).toBe(before + 1);
  at.mockReturnValue(t0 + FIRST_PAUSE_MS + 60_000);
  await pollOnce();
  expect(reads.length).toBe(before + 1); // 3 Min. später noch in der verdoppelten Pause
  at.mockReturnValue(t0 + 2 * FIRST_PAUSE_MS + 1000);
  await pollOnce();
  expect(reads.length).toBe(before + 2);
});
