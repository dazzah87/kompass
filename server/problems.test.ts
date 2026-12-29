// Hinweise als Server-Modul: Grund der Störung festgehalten, Liste fertig vom Server, Sicherung nur für Admins.
import { beforeEach, describe, expect, it } from 'vitest';
import { errorKind } from './errorKind.ts';
import { SyncError } from './sync/adapter.ts';
import { getDb } from './store.ts';
import { testApp } from './test-utils.ts';
import { STALE_MS } from '../shared/problems.ts';

describe('errorKind', () => {
  it('aus dem Fehler-Objekt, nicht aus dem Text', () => {
    expect(errorKind(new SyncError('Text egal', 401, true))).toBe('reconnect');
    expect(errorKind(new SyncError('Zugang abgelaufen – bitte neu verbinden', 500))).toBe('other'); // Text allein zählt nicht
    expect(errorKind(Object.assign(new Error('x'), { status: 404 }))).toBe('notFound');
    expect(errorKind(Object.assign(new Error('x'), { status: 403 }))).toBe('denied');
    expect(errorKind(Object.assign(new Error('getaddrinfo ENOTFOUND'), { code: 'ENOTFOUND' }))).toBe('network');
    expect(errorKind(new TypeError('fetch failed'))).toBe('network');
    expect(errorKind(new Error('Das ist kein gültiger iCal-Feed'))).toBe('other');
    expect(errorKind('kein Fehler-Objekt')).toBe('other');
  });
});

describe('GET /problems', () => {
  let t: ReturnType<typeof testApp>,
    admin = '';
  beforeEach(async () => {
    t = testApp();
    admin = await t.setupAdmin();
    getDb().settings.holidays.school = false;
  });

  it('Kalender-Link mit gespeichertem Grund: fertiger Hinweis in Alltagssprache', async () => {
    const old = new Date(Date.now() - STALE_MS - 60_000).toISOString();
    getDb().calendars.push({
      id: 'x',
      name: 'Schule',
      account: 'schule.ics',
      provider: 'ics',
      memberId: null,
      memberIds: [],
      enabled: true,
      url: 'https://schule.example/k.ics',
      lastSync: old,
      lastError: 'getaddrinfo ENOTFOUND schule.example',
      lastErrorKind: 'network',
    });
    const r = await t.call('GET', '/problems', { cookie: admin });
    expect(r.status).toBe(200);
    expect(r.json).toEqual([
      {
        id: 'cal:x',
        action: 'look',
        title: '„schule.ics“ lädt nicht',
        detail: 'Server nicht erreichbar, Kompass versucht es von selbst weiter',
      },
    ]);
    expect(JSON.stringify(r.json)).not.toContain('schule.example/k.ics'); // Link bleibt geheim
  });

  it('Konto: „neu verbinden“ nur nach dem gespeicherten Grund', async () => {
    const acc = {
      id: 'a1',
      memberId: 'm-2',
      provider: 'google' as const,
      email: 'nutzer1@example.org',
      calendars: [],
      defaultCalendarId: null,
      lastSync: new Date().toISOString(),
      lastError: 'Zugang abgelaufen – bitte neu verbinden',
      lastErrorKind: 'reconnect' as const,
      secret: {},
    };
    getDb().accounts.push(acc);
    expect((await t.call('GET', '/problems', { cookie: admin })).json).toMatchObject([
      { id: 'acc:a1', action: 'reconnect', provider: 'google' },
    ]);
    acc.lastErrorKind = 'other' as never;
    expect((await t.call('GET', '/problems', { cookie: admin })).json).toEqual([]); // frischer Abgleich, kein Zugangsproblem ⇒ noch Schonfrist
  });

  it('nur Eltern; Sicherung (Speichern klappt nicht …) sehen nur Admins', async () => {
    const member = (await t.userCookie(admin, 'nutzer2', 'member')).cookie;
    const wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
    expect((await t.call('GET', '/problems', { cookie: wall })).status).toBe(403);
    expect((await t.call('GET', '/problems', { cookie: member })).status).toBe(200);
    expect((await t.call('GET', '/problems')).status).toBe(401);
  });
});
