// „Wer fährt, wer holt ab?“: freiwillig je Termin, am Termin in GET /events sichtbar
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from './store';
import { testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin: string;
const range = 'from=2026-12-14T00:00:00Z&to=2026-12-21T00:00:00Z';
const start = '2026-12-16T15:00:00Z';
const end = '2026-12-16T16:00:00Z';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  t = testApp();
  admin = await t.setupAdmin(); // m-2 = Elternteil, m-1/m-3 = Kinder (Platzhalter)
});
afterEach(() => vi.useRealTimers());

const add = async (body: object) =>
  (await t.call('POST', '/events', { cookie: admin, body: { title: 'Fußball', start, end, memberIds: ['m-3'], ...body } })).json as {
    id: string;
  };
const put = (body: object) => t.call('PUT', '/events/rides', { cookie: admin, body: { end, ...body } });
type Ev = { id: string; title: string; ride?: { to?: string; from?: string } };
const list = async (): Promise<Ev[]> => (await t.call('GET', `/events?${range}`, { cookie: admin })).json;

describe('Fahrdienst', () => {
  it('ohne Eintrag kein Feld, mit Eintrag am Termin sichtbar; leer ⇒ wieder weg', async () => {
    const ev = await add({});
    expect((await list()).find((e) => e.id === ev.id)!.ride).toBeUndefined();
    expect((await put({ id: ev.id, to: 'm-2' })).status).toBe(200);
    expect((await list()).find((e) => e.id === ev.id)!.ride).toEqual({ to: 'm-2' });
    expect((await put({ id: ev.id, to: '', from: '' })).status).toBe(200);
    expect(getDb().eventRides).toEqual({});
  });

  it('bei Serien je einzelner Termin', async () => {
    const ev = await add({ repeat: 'weekly' });
    const [first] = (await list()).filter((e) => e.title === 'Fußball');
    expect(first!.id.startsWith(`${ev.id}:`)).toBe(true);
    expect((await put({ id: first!.id, from: 'm-2' })).status).toBe(200);
    expect((await list()).find((e) => e.id === first!.id)!.ride).toEqual({ from: 'm-2' });
  });

  it('Verwandte dürfen fahren, Kinder nicht; unbekannte Termine und Personen abgelehnt', async () => {
    const ev = await add({});
    expect((await put({ id: ev.id, to: 'm-3' })).status).toBe(400);
    expect((await put({ id: ev.id, to: 'gibt-es-nicht' })).status).toBe(400);
    expect((await put({ id: 'ev-fremd', to: 'm-2' })).status).toBe(400);
    expect((await put({ id: `${ev.id}:2026-12-16T15:00:00Z`, to: 'm-2' })).status).toBe(400); // Einzeltermin ohne Serie
    expect((await put({ id: '__proto__', to: 'm-2' })).status).toBe(400);
    expect((await put({ id: 'acc-fremd:1', to: 'm-2' })).status).toBe(400);
    getDb().members.find((m) => m.id === 'm-1')!.relative = true;
    expect((await put({ id: ev.id, to: 'm-1' })).status).toBe(200);
  });

  it('Ende eigener Termine rechnet der Server (Anfrage zählt nicht); erfundene Serien-Termine abgelehnt', async () => {
    const ev = await add({});
    expect((await put({ id: ev.id, to: 'm-2', end: '2031-01-01T00:00:00Z' })).status).toBe(200);
    expect(Date.parse(getDb().eventRides[ev.id]!.end)).toBe(Date.parse(end));
    const series = await add({ title: 'Schwimmen', repeat: 'weekly' });
    expect((await put({ id: `${series.id}:1`, to: 'm-2' })).status).toBe(400); // „1“ = Jahr 2001
    expect((await put({ id: `${series.id}:2026-12-23T15:00:00.000Z`, to: 'm-2', end: '2031-01-01T00:00:00Z' })).status).toBe(200);
    expect(getDb().eventRides[`${series.id}:2026-12-23T15:00:00.000Z`]!.end).toBe('2026-12-23T16:00:00.000Z');
    getDb().accounts.push({ id: 'acc-1' } as never);
    expect((await put({ id: 'acc-1:x', to: 'm-2', end: '2031-01-01T00:00:00Z' })).status).toBe(400); // Konto: Ende zu weit weg
    expect((await put({ id: 'acc-1:x', to: 'm-2' })).status).toBe(200);
  });

  it('Termin oder Person gelöscht ⇒ Eintrag weg', async () => {
    const ev = await add({});
    await put({ id: ev.id, to: 'm-2' });
    expect((await t.call('DELETE', `/events/${ev.id}`, { cookie: admin })).status).toBe(200);
    expect(getDb().eventRides).toEqual({});
    const ev2 = await add({});
    getDb().members.find((m) => m.id === 'm-1')!.relative = true;
    await put({ id: ev2.id, to: 'm-1' });
    expect((await t.call('DELETE', '/members/m-1', { cookie: admin })).status).toBe(200);
    expect(getDb().eventRides).toEqual({});
  });
});
