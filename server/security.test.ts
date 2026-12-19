import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as calendar from './calendar';
import * as syncService from './sync/service';
import { pickForwardedIp, pruneThrottle, resetLoginThrottle, sessionAlive, setupCode } from './auth';
import { fetchIcs, guardedLookup } from './net';
import { getDb } from './store';
import { ADMIN, testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
beforeEach(() => {
  t = testApp();
});

describe('Ersteinrichtung', () => {
  it('Code hat 80 Bit im Format XXXX-XXXX-XXXX-XXXX und ist tolerant bei Schreibweise', async () => {
    expect(setupCode).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
    const r = await t.call('POST', '/auth/setup', { body: { setupCode: setupCode.toLowerCase().replace(/-/g, ' '), ...ADMIN } });
    expect(r.status).toBe(200);
  });

  it('bremst Raten des Codes je Gerät – ein Fremder sperrt die Einrichtung nicht für den Besitzer', async () => {
    const fremd = { 'x-forwarded-for': '192.168.1.66' }; // über den Proxy auf localhost, z. B. tailscale serve
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++)
      statuses.push((await t.call('POST', '/auth/setup', { body: { setupCode: 'falsch', ...ADMIN }, headers: fremd })).status);
    expect(statuses.slice(0, 5).every((s) => s === 403)).toBe(true);
    expect(statuses[5]).toBe(429);
    for (let i = 0; i < 12; i++)
      await t.call('POST', '/auth/setup', {
        body: { setupCode: 'falsch', ...ADMIN },
        headers: { 'x-forwarded-for': `192.168.1.${100 + i}` },
      });
    expect((await t.call('POST', '/auth/setup', { body: { setupCode, ...ADMIN } })).status).toBe(200); // Besitzer am Mac
  });

  it('legt bei gleichzeitigen Anfragen nur EINEN Admin an', async () => {
    const body = { setupCode, ...ADMIN };
    const [a, b] = await Promise.all([
      t.call('POST', '/auth/setup', { body }),
      t.call('POST', '/auth/setup', { body: { ...body, username: 'zweiter' } }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(getDb().users).toHaveLength(1);
  });
});

describe('Login-Bremse', () => {
  it('sperrt nur den betroffenen Benutzer, nicht alle hinter localhost/Tailscale', async () => {
    const admin = await t.setupAdmin();
    await t.userCookie(admin, 'nutzer1', 'member');
    for (let i = 0; i < 6; i++) await t.call('POST', '/auth/login', { body: { username: 'admin', password: 'falsch-falsch' } });
    expect((await t.call('POST', '/auth/login', { body: { username: 'admin', password: ADMIN.password } })).status).toBe(429);
    expect((await t.call('POST', '/auth/login', { body: { username: 'nutzer1', password: 'nutzer1-passwort-1' } })).status).toBe(200);
  });

  it('nimmt hinter einem Proxy den letzten (vertrauenswürdigen) X-Forwarded-For-Eintrag', () => {
    expect(pickForwardedIp('6.6.6.6, 100.64.1.2')).toBe('100.64.1.2');
    expect(pickForwardedIp('100.64.1.2')).toBe('100.64.1.2');
    expect(pickForwardedIp(undefined)).toBeUndefined();
  });

  it('Passwort ändern: aktuelles Passwort lässt sich nicht beliebig oft raten', async () => {
    resetLoginThrottle();
    const admin = await t.setupAdmin();
    const { cookie } = await t.userCookie(admin, 'rater', 'member');
    const change = (current: string) => t.call('PUT', '/me/password', { cookie, body: { current, next: 'rater-passwort-2' } });
    for (let i = 0; i < 5; i++) expect((await change(`falsch-${i}-xxxxx`)).status).toBe(403);
    expect((await change('rater-passwort-1')).status).toBe(429); // selbst das richtige erst nach der Pause
  });

  it('„Neu laden“ der Kalender-Links höchstens alle 30 s', async () => {
    const admin = await t.setupAdmin();
    getDb().calendars.push({
      id: 'k1',
      name: 'Schule',
      url: 'https://example.org/a.ics',
      color: '#cccccc',
      enabled: true,
      memberIds: [],
    } as never);
    getDb().accounts.push({ id: 'a1', provider: 'google', calendars: [] } as never);
    const spy = vi.spyOn(calendar, 'invalidate');
    const stale = vi.spyOn(syncService, 'markStale');
    expect((await t.call('POST', '/calendars/refresh', { cookie: admin })).status).toBe(200);
    const first = spy.mock.calls.length;
    expect(first).toBeGreaterThan(0);
    expect(stale).toHaveBeenCalledWith('a1'); // verbundene Konten gleich mit, nicht erst nach einer Minute
    expect((await t.call('POST', '/calendars/refresh', { cookie: admin })).status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(first); // zweites Antippen gleich danach: nichts neu holen
    expect(stale).toHaveBeenCalledTimes(1);
    spy.mockRestore();
    stale.mockRestore();
  });

  it('räumt alte Zähler auf', async () => {
    for (let i = 0; i < 3; i++) await t.call('POST', '/auth/login', { body: { username: `zufall${i}`, password: 'x' } });
    expect(pruneThrottle(Date.now())).toBeGreaterThan(0);
    expect(pruneThrottle(Date.now() + 60 * 60_000)).toBe(0); // Zufallsnamen: nach 15 Min. weg (echte Konten: ein Tag)
  });
});

describe('Sitzungen', () => {
  it('verlängert bei Nutzung auch das Browser-Cookie', async () => {
    const admin = await t.setupAdmin();
    getDb().sessions[0]!.lastSeenAt = new Date(Date.now() - 60 * 60_000).toISOString();
    const r = await t.call('GET', '/me', { cookie: admin });
    expect(r.cookie).toBe(admin);
    expect((await t.call('GET', '/me', { cookie: admin })).cookie).toBeUndefined(); // nicht bei jedem Aufruf
  });

  it('fremde Seiten können niemanden abmelden (CSRF): Cookie und Sitzung bleiben', async () => {
    const admin = await t.setupAdmin();
    const id = getDb().sessions[0]!.id;
    const r = await t.call('POST', '/auth/logout', { cookie: admin, headers: { 'sec-fetch-site': 'cross-site' } });
    expect(r.status).toBe(403);
    expect(r.cookie).toBeUndefined();
    expect(sessionAlive(id)).toBe(true);
    expect((await t.call('POST', '/auth/logout', { cookie: admin, headers: { 'sec-fetch-site': 'same-origin' } })).status).toBe(200);
    expect(sessionAlive(id)).toBe(false);
  });

  it('widerrufene Sitzung gilt sofort als beendet (Live-Verbindung schließt)', async () => {
    const admin = await t.setupAdmin();
    const id = getDb().sessions[0]!.id;
    expect(sessionAlive(id)).toBe(true);
    await t.call('POST', '/auth/logout', { cookie: admin });
    expect(sessionAlive(id)).toBe(false);
  });

  it('verhindert zwei Logins für dieselbe Person', async () => {
    const admin = await t.setupAdmin();
    const a = await t.userCookie(admin, 'nutzer1', 'member');
    const b = await t.userCookie(admin, 'nutzer2', 'member');
    const r = await t.call('PATCH', `/users/${b.user.id}`, { cookie: admin, body: { memberId: a.user.memberId } });
    expect(r.status).toBe(400);
  });
});

describe('Kalender-Abruf (SSRF / DNS-Rebinding)', () => {
  it('prüft die IP beim Verbindungsaufbau', async () => {
    const err = await new Promise<Error | null>((res) => guardedLookup('localhost', {}, (e) => res(e)));
    expect(err?.message).toMatch(/privates Netz/);
  });

  it('lehnt private Ziele ab – als Name und als IP', async () => {
    await expect(fetchIcs('https://localhost:9/kalender.ics')).rejects.toThrow(/privates Netz/);
    await expect(fetchIcs('https://192.168.1.1/kalender.ics')).rejects.toThrow(/privates Netz/);
    await expect(fetchIcs('https://[::1]/kalender.ics')).rejects.toThrow(/privates Netz/);
  });
});
