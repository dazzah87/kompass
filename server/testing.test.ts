// Rücksetzen für Oberflächen-Tests gibt es nur im Testbetrieb und nur für Admins.
import { afterEach, describe, expect, it } from 'vitest';
import { getDb } from './store.ts';
import { testApp } from './test-utils.ts';

afterEach(() => {
  delete process.env.KOMPASS_E2E;
});

describe('Test-Rücksetzen', () => {
  it('im echten Betrieb gibt es die Routen nicht', async () => {
    const t = testApp();
    const admin = await t.setupAdmin();
    expect((await t.call('POST', '/test/snapshot', { cookie: admin })).status).toBe(404);
    expect((await t.call('POST', '/test/reset', { cookie: admin })).status).toBe(404);
  });
  it('im Testbetrieb: Stand merken und zurücksetzen (Anmeldungen bleiben), nur Admins', async () => {
    process.env.KOMPASS_E2E = '1';
    const t = testApp();
    const admin = await t.setupAdmin();
    const wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
    expect((await t.call('POST', '/test/reset', { cookie: admin })).status).toBe(409); // noch nichts gemerkt
    await t.call('POST', '/test/snapshot', { cookie: admin });
    await t.call('POST', '/todos', { cookie: admin, body: { title: 'Rest aus einem Test', list: 'todo', memberId: null } });
    expect((await t.call('POST', '/test/reset', { cookie: wall })).status).toBe(403);
    expect((await t.call('POST', '/test/reset', { cookie: admin })).status).toBe(200);
    expect(getDb().todos.some((x) => x.title === 'Rest aus einem Test')).toBe(false);
    expect((await t.call('GET', '/me', { cookie: admin })).status).toBe(200); // weiter angemeldet
  });
});
