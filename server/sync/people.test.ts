// „Für wen?“ bei Google-Terminen: nur in Kompass gespeichert, Google bleibt unberührt (simulierter Google-Server)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';
import { getDb } from '../store';
import { testApp } from '../test-utils';
import { clearCache } from './service';

let t: ReturnType<typeof testApp>;
let admin: string;
const calls: string[] = [];
const fakeGoogle = (input: RequestInfo | URL, init?: RequestInit) => {
  calls.push(`${init?.method ?? 'GET'} ${String(input)}`);
  const items = String(input).includes('/events?')
    ? [
        { id: 'g1', summary: 'Fußball', start: { dateTime: '2026-12-05T18:30:00Z' }, end: { dateTime: '2026-12-05T20:30:00Z' } },
        ...[1, 2, 3].map((d) => ({
          id: `t_${d}`,
          recurringEventId: 't',
          summary: 'Training',
          start: { dateTime: `2026-12-0${d}T17:00:00Z` },
          end: { dateTime: `2026-12-0${d}T18:00:00Z` },
        })),
      ]
    : [];
  return Promise.resolve(new Response(JSON.stringify({ items }), { status: 200 }));
};
const account: SyncAccountPrivate = {
  id: 'acc1',
  memberId: 'm-1',
  provider: 'google',
  email: 'nutzer1@example.org',
  defaultCalendarId: 'primary',
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
  calendars: [{ id: 'primary', name: 'Hauptkalender', enabled: true, writable: true }],
  secret: { accessToken: 'gueltig', refreshToken: 'r', expiresAt: Date.now() + 3600_000 },
};

beforeEach(async () => {
  // Feste Uhr: Termine und erlaubtes „Ende“ passen zueinander, egal wann der Test läuft
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-07T12:00:00Z'));
  t = testApp();
  admin = await t.setupAdmin();
  calls.length = 0;
  clearCache();
  vi.stubGlobal('fetch', vi.fn(fakeGoogle));
  getDb().accounts.push(structuredClone(account));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const range = 'from=2026-12-01T00:00:00Z&to=2026-12-08T00:00:00Z';
type Ev = { id: string; origin: string; title: string; series?: string; memberIds: string[] };
const list = async (): Promise<Ev[]> => (await t.call('GET', `/events?${range}`, { cookie: admin })).json;
const remote = async () => (await list()).find((x) => x.origin === 'remote' && x.title === 'Fußball')!;
const trainings = async () => (await list()).filter((x) => x.title === 'Training');
const put = (body: object, cookie = admin) => t.call('PUT', '/sync/events/people', { cookie, body });

describe('Für wen? bei Google-Terminen', () => {
  it('Wahl gilt in Kompass, ohne etwas an Google zu schicken', async () => {
    expect((await remote()).memberIds).toEqual(['m-1']);
    const r = await put({ id: 'acc1:g1', memberIds: ['m-1', 'm-3'], end: '2026-12-05T20:30:00Z' });
    expect(r.status).toBe(200);
    expect((await remote()).memberIds).toEqual(['m-1', 'm-3']);
    expect(calls.filter((c) => !c.startsWith('GET'))).toHaveLength(0);
  });

  it('zurück auf die Person des Kontos ⇒ nichts mehr gespeichert', async () => {
    await put({ id: 'acc1:g1', memberIds: ['m-3'], end: '2026-12-05T20:30:00Z' });
    await put({ id: 'acc1:g1', memberIds: ['m-1'], end: '2026-12-05T20:30:00Z' });
    expect(getDb().eventPeople).toEqual({});
  });

  it('prüft Termin, Personen und Ende', async () => {
    expect((await put({ id: 'anderes:g1', memberIds: ['m-1'], end: '2026-12-05T20:30:00Z' })).status).toBe(400);
    expect((await put({ id: 'acc1:', memberIds: ['m-1'], end: '2026-12-05T20:30:00Z' })).status).toBe(400);
    expect((await put({ id: 'acc1:g1', memberIds: ['m-99'], end: '2026-12-05T20:30:00Z' })).status).toBe(400);
    expect((await put({ id: 'acc1:g1', memberIds: ['m-1'], end: 'kein Datum' })).status).toBe(400);
    expect((await put({ id: 'acc1:g1', end: '2026-12-05T20:30:00Z' })).status).toBe(400);
    expect((await put({ id: 'acc1:g1', memberIds: ['m-3'], end: '9999-01-01T00:00:00Z' })).status).toBe(400); // nie aufgeräumt
    expect((await put({ id: `acc1:${'x'.repeat(400)}`, memberIds: ['m-3'], end: new Date().toISOString() })).status).toBe(400);
    expect((await put({ id: 'acc:g1', memberIds: ['m-3'], end: new Date().toISOString() })).status).toBe(400); // nur Präfix eines Kontos
    expect(getDb().eventPeople).toEqual({});
  });

  it('nur Eltern: das Wand-Display darf nicht zuordnen', async () => {
    const { cookie: wall } = await t.userCookie(admin, 'wand', 'display');
    expect((await put({ id: 'acc1:g1', memberIds: ['m-3'], end: '2026-12-05T20:30:00Z' }, wall)).status).toBe(403);
    expect(getDb().eventPeople).toEqual({});
  });

  it('Konto trennen entfernt seine Zuordnungen', async () => {
    await put({ id: 'acc1:g1', memberIds: ['m-3'], end: '2026-12-05T20:30:00Z' });
    expect((await t.call('DELETE', '/sync/accounts/acc1', { cookie: admin })).status).toBe(200);
    expect(getDb().eventPeople).toEqual({});
  });

  it('Serie: ganze Serie oder nur ein Termin, ohne etwas an Google zu schicken', async () => {
    const [a, b] = await trainings();
    expect(a!.series).toBe('acc1:~t');
    expect((await remote()).series).toBeUndefined();
    expect(
      (await put({ id: a!.id, series: 'acc1:~t', scope: 'series', memberIds: ['m-1', 'm-3'], end: '2026-12-01T18:00:00Z' })).status,
    ).toBe(200);
    expect((await put({ id: b!.id, series: 'acc1:~t', scope: 'one', memberIds: ['m-1'], end: '2026-12-02T18:00:00Z' })).status).toBe(200);
    expect((await trainings()).map((x) => x.memberIds)).toEqual([['m-1', 'm-3'], ['m-1'], ['m-1', 'm-3']]);
    expect(calls.filter((c) => !c.startsWith('GET'))).toHaveLength(0);
    // fremde oder falsch gebaute Serie abgelehnt
    for (const series of ['acc2:~t', 'acc1:t', 'acc1:~']) {
      expect((await put({ id: a!.id, series, scope: 'series', memberIds: ['m-3'], end: '2026-12-01T18:00:00Z' })).status).toBe(400);
    }
  });
});
