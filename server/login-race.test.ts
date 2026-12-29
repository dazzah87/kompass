// Gleichzeitig: Während ein Passwort (langsam) geprüft oder berechnet wird, ändert jemand anderes den Login.
// Es zählt immer der Stand danach – sonst bliebe z. B. ein fremdes Gerät trotz Zurücksetzen angemeldet.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashPassword, setHashTestCost } from './passwords.ts';
import { getDb } from './store.ts';
import { ADMIN, testApp } from './test-utils.ts';
import { resetLoginThrottle } from './throttle.ts';

/** Läuft genau einmal am Ende der nächsten Prüfung bzw. Berechnung, bevor der Server mit dem Ergebnis weitermacht */
const then = vi.hoisted(() => ({ verify: null as (() => void) | null, hash: null as (() => void) | null }));
vi.mock('./passwords.ts', async (orig) => {
  const real = await orig<typeof import('./passwords.ts')>();
  const once = (kind: 'verify' | 'hash') => {
    const f = then[kind];
    then[kind] = null;
    f?.();
  };
  return {
    ...real,
    verifyPassword: (pw: string, stored: string) => real.verifyPassword(pw, stored).finally(() => once('verify')),
    hashPassword: (pw: string) => real.hashPassword(pw).finally(() => once('hash')),
  };
});

let t: ReturnType<typeof testApp>;
let admin = '';
beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
  resetLoginThrottle();
});
const userOf = (name: string) => getDb().users.find((u) => u.username === name)!;

const reset = () => {
  userOf(ADMIN.username).passwordHash = 'scrypt$neu';
};

describe('Login während einer Änderung', () => {
  const login = (path: string) => t.call('POST', path, { body: { username: ADMIN.username, password: ADMIN.password } });

  it.each(['/auth/login', '/auth/token'])('%s: Passwort inzwischen zurückgesetzt ⇒ altes gilt nicht mehr, keine Sitzung', async (path) => {
    const before = getDb().sessions.length;
    then.verify = reset;
    const r = await login(path);
    expect(r.status).toBe(401);
    expect(getDb().sessions).toHaveLength(before);
  });
  it('Login inzwischen gelöscht ⇒ keine Sitzung', async () => {
    const before = getDb().sessions.length;
    then.verify = () => {
      getDb().users = [];
    };
    const r = await login('/auth/login');
    expect(r.status).toBe(401);
    expect(getDb().sessions).toHaveLength(before);
  });
});

describe('Alter Hash wird beim Login erneuert', () => {
  const old = () => {
    userOf(ADMIN.username).passwordHash = oldHash;
  };
  let oldHash = '';
  beforeEach(async () => {
    setHashTestCost({ N: 2 ** 9, r: 8, p: 1 });
    oldHash = await hashPassword(ADMIN.password);
    setHashTestCost({ N: 2 ** 10, r: 8, p: 1 });
    old();
  });
  const login = () => t.call('POST', '/auth/login', { body: { username: ADMIN.username, password: ADMIN.password } });
  it('zwei Logins gleichzeitig: beide klappen', async () => {
    expect((await Promise.all([login(), login()])).map((r) => r.status)).toEqual([200, 200]);
    expect(userOf(ADMIN.username).passwordHash).not.toBe(oldHash);
  });
  it('währenddessen zurückgesetzt ⇒ keine Sitzung', async () => {
    const before = getDb().sessions.length;
    then.hash = reset;
    expect((await login()).status).toBe(401);
    expect(getDb().sessions).toHaveLength(before);
  });
});

describe('Passwort ändern während einer Änderung', () => {
  const change = () => t.call('PUT', '/me/password', { cookie: admin, body: { current: ADMIN.password, next: 'mein-neues-passwort-1' } });
  it.each([
    ['verify', 403],
    ['hash', 409],
  ] as const)('inzwischen zurückgesetzt (%s) ⇒ das zurückgesetzte bleibt', async (when, status) => {
    then[when] = reset;
    expect((await change()).status).toBe(status);
    expect(userOf(ADMIN.username).passwordHash).toBe('scrypt$neu');
  });
  it('dieses Gerät inzwischen abgemeldet ⇒ nichts ändern', async () => {
    const old = userOf(ADMIN.username).passwordHash;
    then.hash = () => {
      getDb().sessions = [];
    };
    expect((await change()).status).toBe(409);
    expect(userOf(ADMIN.username).passwordHash).toBe(old);
  });
});

describe('Logins verwalten, zwei Anfragen gleichzeitig', () => {
  const body = { username: 'nutzer2', displayName: 'Nutzer 2', role: 'member', password: 'nutzer2-passwort-1' };
  it('derselbe Benutzername entsteht nur einmal, ohne übrige Person', async () => {
    const persons = getDb().members.length;
    const all = await Promise.all([1, 2].map(() => t.call('POST', '/users', { cookie: admin, body })));
    expect(all.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(getDb().users.filter((u) => u.username === 'nutzer2')).toHaveLength(1);
    expect(getDb().members).toHaveLength(persons + 1);
  });
  it('dieselbe Person bekommt nur ein Login', async () => {
    const memberId = getDb().members[0]!.id;
    for (const u of getDb().users) u.memberId = null;
    const all = await Promise.all(
      ['nutzer2', 'nutzer3'].map((username) => t.call('POST', '/users', { cookie: admin, body: { ...body, username, memberId } })),
    );
    expect(all.map((r) => r.status).sort()).toEqual([201, 400]);
  });
  it('zwei Admins stufen sich gleichzeitig herab ⇒ einer bleibt', async () => {
    const { user } = await t.userCookie(admin, 'nutzer2', 'admin');
    const ids = [user.id as string, userOf(ADMIN.username).id];
    const all = await Promise.all(
      ids.map((id) => t.call('PATCH', `/users/${id}`, { cookie: admin, body: { role: 'member', password: 'ein-neues-passwort-1' } })),
    );
    // Wer zuerst fertig ist, entscheidet die Rechenzeit: Stuft sich der Aufrufende selbst zuerst herab, ist die zweite
    // Anfrage nicht mehr erlaubt (403), sonst wäre er der letzte Admin (400). Beides ist richtig.
    const [first, second] = all.map((r) => r.status).sort();
    expect(first).toBe(200);
    expect([400, 403]).toContain(second);
    expect(getDb().users.filter((u) => u.role === 'admin')).toHaveLength(1);
  });
  it('Login während des Änderns gelöscht ⇒ nicht gefunden', async () => {
    const { user } = await t.userCookie(admin, 'nutzer2', 'member');
    then.hash = () => {
      getDb().users = getDb().users.filter((u) => u.id !== user.id);
    };
    const r = await t.call('PATCH', `/users/${user.id}`, { cookie: admin, body: { password: 'ein-neues-passwort-1' } });
    expect(r.status).toBe(404);
  });
  it('wer ändert, wurde währenddessen abgemeldet oder herabgestuft ⇒ nichts geschieht', async () => {
    for (const gone of [() => (getDb().sessions = []), () => (userOf(ADMIN.username).role = 'member')]) {
      then.hash = gone;
      const { sessions } = getDb();
      expect((await t.call('POST', '/users', { cookie: admin, body })).status).toBe(403);
      getDb().sessions = sessions;
    }
    expect(getDb().users).toHaveLength(1);
  });
});
