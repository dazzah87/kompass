// Geräte-Anmeldung für Erinnerungen: die Grenze je Login greift, bevor etwas verändert wird
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb } from './store.ts';
import { testApp } from './test-utils';
import { phone } from './test-push.ts';
import { MAX_DEVICES_PER_USER } from './routes/push.ts';

const t = testApp();
let admin = '';

beforeAll(async () => {
  admin = await t.setupAdmin();
});

describe('Geräte für Erinnerungen anmelden', () => {
  it('Grenze erreicht: Anmeldung abgelehnt, das gleiche Gerät eines anderen Logins bleibt angemeldet', async () => {
    const full = await t.userCookie(admin, 'eltern-voll', 'member');
    const other = await t.userCookie(admin, 'eltern-anders', 'member');
    for (let i = 0; i < MAX_DEVICES_PER_USER; i++) {
      expect((await t.call('POST', '/push/subscriptions', { cookie: full.cookie, body: phone().sub })).status).toBe(201);
    }
    const shared = phone();
    expect((await t.call('POST', '/push/subscriptions', { cookie: other.cookie, body: shared.sub })).status).toBe(201);
    const res = await t.call('POST', '/push/subscriptions', { cookie: full.cookie, body: shared.sub });
    expect(res.status).toBe(400);
    expect(
      getDb()
        .pushSubs.filter((s) => s.endpoint === shared.sub.endpoint)
        .map((s) => s.userId),
    ).toEqual([other.user.id]);
  });

  it('gleiches Gerät meldet sich mit vollem Login erneut an: wird ersetzt, nicht abgelehnt', async () => {
    const u = await t.userCookie(admin, 'eltern-neu', 'member');
    const subs = Array.from({ length: MAX_DEVICES_PER_USER }, () => phone().sub);
    for (const sub of subs) await t.call('POST', '/push/subscriptions', { cookie: u.cookie, body: sub });
    expect((await t.call('POST', '/push/subscriptions', { cookie: u.cookie, body: subs[0] })).status).toBe(201);
    expect(getDb().pushSubs.filter((s) => s.userId === u.user.id)).toHaveLength(MAX_DEVICES_PER_USER);
  });
});
