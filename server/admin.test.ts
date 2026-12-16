// Nutzerverwaltung (nur Superadmin) und Sicherungs-Export
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { getDb } from './store';
import { ADMIN, testApp } from './test-utils';

const t = testApp();
let admin = '';
beforeAll(async () => {
  admin = await t.setupAdmin();
});
const me = async (cookie: string) => (await t.call('GET', '/me', { cookie })).status;

describe('Logins verwalten', () => {
  it('prüft Benutzername, Rolle und Passwort beim Anlegen', async () => {
    const base = { username: 'nutzer2', displayName: 'Nutzer 2', role: 'member', password: 'nutzer2-passwort-1' };
    expect((await t.call('POST', '/users', { cookie: admin, body: { ...base, username: 'A B' } })).status).toBe(400);
    expect((await t.call('POST', '/users', { cookie: admin, body: { ...base, role: 'root' } })).status).toBe(400);
    expect((await t.call('POST', '/users', { cookie: admin, body: { ...base, password: 'kurz' } })).status).toBe(400);
    expect((await t.call('POST', '/users', { cookie: admin, body: base })).status).toBe(201);
    expect((await t.call('POST', '/users', { cookie: admin, body: base })).json.error).toMatch(/vergeben/);
  });

  it('der letzte Admin kann sich nicht herabstufen; man kann sich nicht selbst löschen', async () => {
    const self = getDb().users.find((u) => u.username === ADMIN.username)!;
    expect((await t.call('PATCH', `/users/${self.id}`, { cookie: admin, body: { role: 'member' } })).json.error).toMatch(
      /Mindestens ein Admin/,
    );
    expect((await t.call('DELETE', `/users/${self.id}`, { cookie: admin })).json.error).toMatch(/nicht selbst/);
    expect(getDb().users.find((u) => u.id === self.id)?.role).toBe('admin');
  });

  it('Passwort zurücksetzen und Löschen beenden alle Sitzungen der Person sofort', async () => {
    const { cookie, user } = await t.userCookie(admin, 'nutzer3', 'member');
    expect(await me(cookie)).toBe(200);
    await t.call('PATCH', `/users/${user.id}`, { cookie: admin, body: { password: 'ganz-neues-passwort-1' } });
    expect(await me(cookie)).toBe(401);
    const again = await t.call('POST', '/auth/login', { body: { username: 'nutzer3', password: 'ganz-neues-passwort-1' } });
    expect(await me(again.cookie!)).toBe(200);
    await t.call('DELETE', `/users/${user.id}`, { cookie: admin });
    expect(await me(again.cookie!)).toBe(401);
  });

  it('„Abmelden“ beim eigenen Login meldet alle Geräte ab, auch dieses', async () => {
    const { cookie, user } = await t.userCookie(admin, 'nutzer8', 'admin');
    const other = await t.call('POST', '/auth/login', { body: { username: 'nutzer8', password: 'nutzer8-passwort-1' } });
    expect(await me(other.cookie!)).toBe(200);
    const r = await t.call('POST', `/users/${user.id}/revoke`, { cookie });
    expect(r.status).toBe(200);
    expect(await me(other.cookie!)).toBe(401);
    expect(await me(cookie)).toBe(401);
    expect(await me(admin)).toBe(200); // andere Logins bleiben angemeldet
  });

  it('Fehler beim Ändern: nichts wird übernommen (Rolle, Name und Geräte bleiben)', async () => {
    const { user } = await t.userCookie(admin, 'nutzer6', 'member');
    const r = await t.call('PATCH', `/users/${user.id}`, {
      cookie: admin,
      body: { displayName: 'Anders', role: 'display', password: 'kurz' },
    });
    expect(r.status).toBe(400);
    const u = getDb().users.find((x) => x.id === user.id)!;
    expect(u).toMatchObject({ role: 'member', displayName: user.displayName });
  });

  it('eigenes Profil legt keine 11. Person an', async () => {
    const { cookie, user } = await t.userCookie(admin, 'nutzer7', 'member');
    const db = getDb();
    const before = db.members;
    db.users.find((x) => x.id === user.id)!.memberId = null;
    db.members = [...before, ...Array.from({ length: Math.max(0, 10 - before.length) }, (_, i) => ({ ...before[0]!, id: `voll-${i}` }))];
    try {
      const r = await t.call('PUT', '/me/profile', { cookie, body: { name: 'Nutzer 7' } });
      expect(r.json.error).toMatch(/Maximal 10/);
      expect(db.members).toHaveLength(10);
    } finally {
      db.members = before;
    }
  });

  it('eine Person kann nur ein Login haben', async () => {
    const m = getDb().members[0]!.id;
    await t.userCookie(admin, 'nutzer4', 'member', { memberId: m });
    const r = await t.call('POST', '/users', {
      cookie: admin,
      body: { username: 'nutzer5', displayName: 'x', role: 'member', password: 'nutzer5-passwort-1', memberId: m },
    });
    expect(r.json.error).toMatch(/schon ein Login/);
  });

  it('Antworten enthalten nie Passwort-Hashes', async () => {
    const r = await t.call('GET', '/users', { cookie: admin });
    expect(JSON.stringify(r.json)).not.toMatch(/scrypt\$|passwordHash/);
  });
});

describe('Sicherungs-Export', () => {
  it('ohne Hashes, Sitzungen und Zugangsdaten verbundener Konten', async () => {
    // Verbundenes Konto mit Geheimnissen direkt anlegen (wie nach erfolgreicher Verbindung)
    getDb().accounts.push({
      id: 'acc-test',
      provider: 'caldav',
      name: 'iCloud',
      memberId: null,
      calendars: [],
      secret: { username: 'nutzer1@example.org', password: 'APP-SPEZIFISCH-GEHEIM', refreshToken: 'REFRESH-GEHEIM' },
    } as never);
    const r = await t.call('GET', '/admin/export', { cookie: admin });
    const text = JSON.stringify(r.json);
    for (const secret of ['scrypt$', 'APP-SPEZIFISCH-GEHEIM', 'REFRESH-GEHEIM', '"hash"', 'passwordHash'])
      expect(text, secret).not.toContain(secret);
    expect(r.json.sessions).toBeUndefined();
    expect(r.json.accounts[0].id).toBe('acc-test');
    const raw = await t.app.request('/api/admin/export', { headers: { cookie: admin } });
    expect(raw.headers.get('content-disposition')).toMatch(/attachment; filename="[a-z0-9-]+-backup-\d{4}-\d{2}-\d{2}\.json"/);
    getDb().accounts = getDb().accounts.filter((a) => a.id !== 'acc-test');
  });

  it('ohne Plex- und Cookidoo-Schlüssel (im Speicher entschlüsselt)', async () => {
    const db = getDb();
    const before = { plex: db.plex, link: db.cookidoo.link };
    db.plex = { url: 'http://plex.local:32400', secret: { accessToken: 'PLEX-GEHEIM' }, connectedAt: '2026-01-01T00:00:00Z' } as never;
    db.cookidoo.link = {
      email: 'nutzer1@example.org',
      secret: { accessToken: 'COOKIDOO-GEHEIM', refreshToken: 'COOKIDOO-REFRESH' },
      connectedAt: '2026-01-01T00:00:00Z',
    } as never;
    try {
      const r = await t.call('GET', '/admin/export', { cookie: admin });
      const text = JSON.stringify(r.json);
      for (const secret of ['PLEX-GEHEIM', 'COOKIDOO-GEHEIM', 'COOKIDOO-REFRESH']) expect(text, secret).not.toContain(secret);
      expect(r.json.plex.url).toBe('http://plex.local:32400');
      expect(r.json.cookidoo.link.email).toBe('nutzer1@example.org');
      expect(getDb().plex?.secret).toEqual({ accessToken: 'PLEX-GEHEIM' }); // Speicher bleibt unverändert
    } finally {
      db.plex = before.plex;
      db.cookidoo.link = before.link;
    }
  });

  it('kein Feld mit Schlüssel-Namen im ganzen Download (fängt auch künftige Konten ab)', async () => {
    const db = getDb();
    const before = { plex: db.plex, link: db.cookidoo.link, accounts: db.accounts };
    db.plex = { url: 'http://plex.local:32400', secret: { accessToken: 'x' }, connectedAt: '2026-01-01T00:00:00Z' } as never;
    db.cookidoo.link = { email: 'nutzer1@example.org', secret: { accessToken: 'x' }, connectedAt: '2026-01-01T00:00:00Z' } as never;
    db.accounts = [
      ...db.accounts,
      { id: 'acc-walk', provider: 'caldav', name: 'x', memberId: null, calendars: [], secret: { password: 'x' } } as never,
    ];
    let r: Awaited<ReturnType<typeof t.call>>;
    try {
      r = await t.call('GET', '/admin/export', { cookie: admin });
    } finally {
      db.plex = before.plex;
      db.cookidoo.link = before.link;
      db.accounts = before.accounts;
    }
    const bad: string[] = [];
    const walk = (v: unknown, path: string) => {
      if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
      else if (v && typeof v === 'object')
        for (const [k, x] of Object.entries(v)) {
          if (/^(secret|password|passwordHash|accessToken|refreshToken|privateKey|token|hash)$/i.test(k)) bad.push(`${path}.${k}`);
          walk(x, `${path}.${k}`);
        }
    };
    walk(r.json, '');
    expect(bad).toEqual([]);
  });

  it('Dateiname trägt das Ortsdatum im Haushalt, nicht das UTC-Datum', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-31T23:30:00Z')); // in Berlin schon 1.1.2027, 0:30 Uhr
    try {
      const raw = await t.app.request('/api/admin/export', { headers: { cookie: admin } });
      expect(raw.headers.get('content-disposition')).toContain('-backup-2027-01-01.json');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Stand der Sicherung', () => {
  it('Sicherungsordner unlesbar ⇒ Abfrage klappt trotzdem und nennt den Fehler', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { tmpdir } = await import('node:os');
    const file = join(mkdtempSync(join(tmpdir(), 'pk-unlesbar-')), 'datei');
    writeFileSync(file, 'x');
    vi.stubEnv('BACKUP_DIR', file);
    const r = await t.call('GET', '/admin/backup', { cookie: admin });
    vi.unstubAllEnvs();
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ configured: true, lastError: expect.stringMatching(/nicht lesbar/), saveError: null });
  });
});
