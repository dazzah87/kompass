// „Version je Gerät“: App meldet ihren Stand per Header, Verwaltung → Zustand zeigt ihn (nur Admin).
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb } from './store';
import { testApp } from './test-utils';
import type { SystemStatus } from '../shared/types';

const t = testApp();
let admin = '';
beforeAll(async () => {
  admin = await t.setupAdmin();
});
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1';
const status = async () => (await t.call('GET', '/admin/status', { cookie: admin })).json as SystemStatus;

describe('Zustand: Version je Gerät', () => {
  it('merkt den gemeldeten Stand und die Geräteart; ohne Meldung bleibt er leer', async () => {
    const { cookie } = await t.userCookie(admin, 'nutzer4', 'member');
    let me = (await status()).devices.find((d) => d.user === 'nutzer4')!;
    expect(me.app).toBeNull();
    await t.call('GET', '/me', { cookie, headers: { 'x-kompass-app': '0.3.0+7a15a02', 'user-agent': IPHONE } });
    me = (await status()).devices.find((d) => d.user === 'nutzer4')!;
    expect(me).toMatchObject({ app: '0.3.0+7a15a02', device: 'iPhone', role: 'member', current: false });
    // neuer Stand nach Update
    await t.call('GET', '/me', { cookie, headers: { 'x-kompass-app': '0.3.1+bbbbbbb', 'user-agent': IPHONE } });
    expect((await status()).devices.find((d) => d.user === 'nutzer4')!.app).toBe('0.3.1+bbbbbbb');
  });

  it('ungültige Angaben werden ignoriert (nichts Beliebiges in db.json)', async () => {
    const { cookie, user } = await t.userCookie(admin, 'nutzer5', 'member');
    for (const bad of ['<script>', '0.3.0+XYZ', '1.2', `0.3.0+${'a'.repeat(41)}`]) {
      await t.call('GET', '/me', { cookie, headers: { 'x-kompass-app': bad } });
    }
    expect(getDb().sessions.find((s) => s.userId === user.id)!.app).toBeUndefined();
  });

  it('API-Schlüssel erscheinen nicht als Gerät, das eigene Gerät ist markiert, keine Geheimnisse in der Antwort', async () => {
    await t.call('POST', '/me/tokens', { cookie: admin, body: { name: 'Kurzbefehl' } });
    const s = await status();
    expect(s.devices.some((d) => d.current)).toBe(true);
    expect(s.devices.every((d) => getDb().sessions.find((x) => x.id === d.id)!.kind === 'session')).toBe(true);
    expect(JSON.stringify(s)).not.toMatch(/hash|token/i);
    expect(s).toHaveProperty('localBackupAt');
  });

  it('als App oder im Browser (nur gültige Angaben) und ob Erinnerungen an sind', async () => {
    const { cookie, user } = await t.userCookie(admin, 'nutzer7', 'member');
    const me = async () => (await status()).devices.find((d) => d.user === 'nutzer7')!;
    expect(await me()).toMatchObject({ installed: null, push: false });
    await t.call('GET', '/me', { cookie, headers: { 'x-kompass-mode': 'app' } });
    expect((await me()).installed).toBe(true);
    await t.call('GET', '/me', { cookie, headers: { 'x-kompass-mode': '<script>' } });
    expect((await me()).installed).toBe(true);
    await t.call('GET', '/me', { cookie, headers: { 'x-kompass-mode': 'browser' } });
    expect((await me()).installed).toBe(false);
    const session = getDb().sessions.find((x) => x.userId === user.id)!;
    getDb().pushSubs.push({
      id: 'p1',
      userId: user.id,
      sessionId: session.id,
      endpoint: 'https://web.push.apple.com/x',
      p256dh: '',
      auth: '',
      device: 'iPhone',
      createdAt: '',
      lastOkAt: null,
    });
    expect((await me()).push).toBe(true);
    getDb().pushSubs = getDb().pushSubs.filter((p) => p.id !== 'p1');
  });

  it('Hintergrundaufgaben: Erinnerungen immer, Kalender nur mit echten Quellen', async () => {
    const jobs = (await status()).jobs;
    expect(jobs.map((j) => j.key)).toContain('reminders');
    expect(jobs.some((j) => j.key === 'calendars')).toBe(false); // nur der Demo-Kalender
    const at = '2026-12-14T17:00:00.000Z';
    getDb().calendars.push({ ...getDb().calendars[0]!, id: 'c-link', provider: 'ics', enabled: true, lastSync: at });
    expect((await status()).jobs.find((j) => j.key === 'calendars')).toEqual({ key: 'calendars', lastOkAt: at });
    getDb().calendars = getDb().calendars.filter((c) => c.id !== 'c-link');
  });

  it('nur der Verwalter sieht den Zustand', async () => {
    const { cookie } = await t.userCookie(admin, 'nutzer6', 'member');
    expect((await t.call('GET', '/admin/status', { cookie })).status).toBe(403);
  });
});
