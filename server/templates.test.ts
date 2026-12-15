// Vorschläge aus bisherigen Terminen: aus eigenen Terminen (auch älteren) und dem Abgleich-Fenster
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  t = testApp();
  admin = await t.setupAdmin();
});
afterEach(() => vi.useRealTimers());

const add = (title: string, start: string, end: string, extra: object = {}) =>
  t.call('POST', '/events', { cookie: admin, body: { title, start, end, memberIds: ['m-3'], ...extra } });

describe('GET /events/templates', () => {
  it('liefert Titel mit Dauer, Person und Ort – auch aus älteren Terminen', async () => {
    await add('Elternabend', '2026-09-10T17:00:00Z', '2026-09-10T19:00:00Z', { location: 'Schule' });
    await add('Fußball', '2026-12-16T15:00:00Z', '2026-12-16T16:30:00Z', { repeat: 'weekly' });
    const r = await t.call('GET', '/events/templates', { cookie: admin });
    expect(r.status).toBe(200);
    const list = r.json as { title: string; minutes: number; location: string; memberIds: string[]; count: number }[];
    const ball = list.find((x) => x.title === 'Fußball');
    expect(ball).toMatchObject({ minutes: 90, memberIds: ['m-3'] });
    expect(ball!.count).toBeGreaterThan(1); // jede Woche im Fenster
    expect(list.find((x) => x.title === 'Elternabend')).toMatchObject({ minutes: 120, location: 'Schule' });
  });

  it('ohne Anmeldung gesperrt', async () => {
    expect((await t.call('GET', '/events/templates')).status).toBe(401);
  });
});
