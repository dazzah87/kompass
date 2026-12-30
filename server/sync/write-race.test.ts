// Abruf und Speichern überschneiden sich: eine Antwort, die vor dem Speichern abgefragt wurde, verdrängt den neuen Stand nicht.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';
import { getDb } from '../store';
import { testApp } from '../test-utils';
import { clearCache, pollOnce, remoteEvents } from './service';

let t: ReturnType<typeof testApp>;
let admin: string;
/** Termine beim Anbieter; `hold` hält die nächste Antwort zurück (Inhalt steht da schon fest) */
let items: { id: string; summary: string; start: object; end: object }[] = [];
let hold: Promise<void> | null = null;
let reads = 0;
let failReads = false;

const item = (id: string, summary: string) => ({
  id,
  summary,
  start: { dateTime: new Date(Date.now() + 86_400_000).toISOString() },
  end: { dateTime: new Date(Date.now() + 90_000_000).toISOString() },
});
const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status });
async function fakeGoogle(input: RequestInfo | URL, init?: RequestInit) {
  if (init?.method === 'POST') {
    items = [...items, item('neu', 'Training')];
    return json(200, { id: 'neu' });
  }
  if (!String(input).includes('/events?')) return json(404, {});
  reads++;
  if (failReads) return json(400, {}); // kein 429/5xx: die lösten eine Pause aus
  const answer = json(200, { items });
  const wait = hold;
  hold = null;
  await wait;
  return answer;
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
const titles = async () =>
  (await remoteEvents(new Date(), new Date(Date.now() + 7 * 86_400_000))).map((e) => e.title).toSorted((a, b) => a.localeCompare(b));
const create = () =>
  t.call('POST', '/sync/events', {
    cookie: admin,
    body: { accountId: 'acc1', calendarId: 'primary', title: 'Training', start: '2026-12-05T16:00:00Z', end: '2026-12-05T17:00:00Z' },
  });
/** Startet `read`, speichert währenddessen einen Termin und lässt dann erst die alte Antwort ankommen */
async function saveDuring(read: () => Promise<unknown>, meanwhile = async () => {}) {
  let release = () => {};
  hold = new Promise((r) => (release = r));
  const before = reads;
  const running = read();
  await vi.waitFor(() => expect(reads).toBe(before + 1));
  expect((await create()).status).toBe(201);
  await meanwhile();
  release();
  await running;
}

beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
  clearCache();
  items = [item('g1', 'Zahnarzt')];
  hold = null;
  reads = 0;
  failReads = false;
  vi.stubGlobal('fetch', vi.fn(fakeGoogle));
  getDb().accounts.push(structuredClone(account));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('Abgleich lief schon, als gespeichert wurde: der neue Termin steht trotzdem sofort da', async () => {
  await pollOnce();
  await saveDuring(pollOnce);
  expect(await titles()).toEqual(['Training', 'Zahnarzt']);
});

it('Ansicht wurde gerade geladen: sie bekommt den Stand nach dem Speichern', async () => {
  let shown: string[] = [];
  await saveDuring(async () => (shown = await titles()));
  expect(shown).toEqual(['Training', 'Zahnarzt']);
});

it('Anbieter fällt direkt danach aus: der alte Stand bleibt sichtbar statt leer', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  await saveDuring(titles, async () => void (failReads = true));
  expect(await titles()).toEqual(['Zahnarzt']);
  failReads = false;
  expect(await titles()).toEqual(['Training', 'Zahnarzt']); // gilt nicht als frisch
});

it('Konto währenddessen entfernt: die Antwort wird nicht mehr abgelegt und nicht erneut gefragt', async () => {
  const n = reads;
  await saveDuring(titles, async () => {
    expect((await t.call('DELETE', '/sync/accounts/acc1', { cookie: admin })).status).toBe(200);
  });
  expect(reads).toBe(n + 1);
});
