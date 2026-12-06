// Stärkere Schlüssel (OWASP): neue Hashes mit N=2^17; alte (N=2^15) gelten weiter und werden beim nächsten
// erfolgreichen Login bzw. Entsperren still erneuert. Falsche Eingaben erneuern nichts.
import { randomBytes, scryptSync } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword, hashQueue, needsRehash, setHashTestCost, verifyPassword } from './passwords.ts';
import { resetLoginThrottle } from './auth.ts';
import { getDb } from './store.ts';
import { ADMIN, testApp } from './test-utils.ts';

/** So hat Kompass bis 0.2 gehasht (N=2^15, r=8, p=1) */
function oldHash(pw: string) {
  const salt = randomBytes(16);
  const key = scryptSync(pw.normalize('NFKC'), salt, 64, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return ['scrypt', 2 ** 15, 8, 1, salt.toString('base64'), key.toString('base64')].join('$');
}

beforeEach(() => setHashTestCost()); // hier die echten Werte
afterEach(() => setHashTestCost({ N: 2 ** 10, r: 8, p: 1 }));

describe('Passwort-Hashes nach OWASP', () => {
  it('neu: scrypt N=2^17, r=8, p=1 – braucht kein Erneuern', async () => {
    const h = await hashPassword('richtig-richtig');
    expect(h).toMatch(/^scrypt\$131072\$8\$1\$/);
    expect(needsRehash(h)).toBe(false);
    expect(await verifyPassword('richtig-richtig', h)).toBe(true);
  });

  it('alt (N=2^15) bleibt gültig, ist aber zum Erneuern markiert', async () => {
    const h = oldHash('richtig-richtig');
    expect(await verifyPassword('richtig-richtig', h)).toBe(true);
    expect(await verifyPassword('falsch-falsch', h)).toBe(false);
    expect(needsRehash(h)).toBe(true);
    expect(needsRehash('kaputt')).toBe(true);
  });

  it('manipulierte Werte (riesig, kein Zweierpotenz, Müll) ⇒ nie gültig, ohne Speicher zu verbrauchen', async () => {
    const [, , r, p, s, k] = oldHash('x').split('$');
    for (const N of [2 ** 24, 30000, 0, -1, 'abc']) expect(await verifyPassword('x', ['scrypt', N, r, p, s, k].join('$'))).toBe(false);
    expect(await verifyPassword('x', ['scrypt', 2 ** 15, 99, p, s, k].join('$'))).toBe(false);
    expect(await verifyPassword('x', ['scrypt', 2 ** 15, r, p, s, ''].join('$'))).toBe(false);
  });
});

describe('viele Versuche gleichzeitig', () => {
  it('höchstens 2 Berechnungen (je 128 MiB) gleichzeitig, der Rest wartet – und alle kommen dran', async () => {
    const all = Promise.all(Array.from({ length: 5 }, (_, i) => hashPassword(`passwort-${i}-xyz`)));
    expect(hashQueue()).toEqual({ running: 2, waiting: 3 });
    expect(await all).toHaveLength(5);
    expect(hashQueue()).toEqual({ running: 0, waiting: 0 });
  });
});

describe('Erneuern beim Login und bei der Eltern-PIN', () => {
  it('Login mit altem Hash: klappt und speichert danach den starken Hash; falsches Passwort ändert nichts', async () => {
    resetLoginThrottle();
    const t = testApp();
    await t.setupAdmin();
    const user = getDb().users.find((u) => u.username === ADMIN.username)!;
    const old = oldHash(ADMIN.password);
    user.passwordHash = old;
    expect((await t.call('POST', '/auth/login', { body: { ...ADMIN, password: 'falsch-falsch-1' } })).status).toBe(401);
    expect(user.passwordHash).toBe(old);
    expect((await t.call('POST', '/auth/login', { body: ADMIN })).status).toBe(200);
    expect(user.passwordHash).toMatch(/^scrypt\$131072\$/);
    expect((await t.call('POST', '/auth/login', { body: ADMIN })).status).toBe(200); // neuer Hash passt
  });

  it('PIN mit altem Hash: Entsperren klappt und erneuert den Hash', async () => {
    resetLoginThrottle();
    const t = testApp();
    const admin = await t.setupAdmin();
    const wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
    getDb().parentPin = oldHash('4711');
    const unlock = (pin: string) => t.call('POST', '/pin/unlock', { cookie: wall, body: { pin } });
    expect((await unlock('0000')).status).toBe(401);
    expect(getDb().parentPin).toMatch(/^scrypt\$32768\$/);
    expect((await unlock('4711')).status).toBe(200);
    expect(getDb().parentPin).toMatch(/^scrypt\$131072\$/);
    expect((await unlock('4711')).status).toBe(200);
  });
});
