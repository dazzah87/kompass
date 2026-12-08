// „Version je Gerät“: App meldet ihren Stand per Header, Verwaltung → Zustand zeigt ihn (nur Admin).
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb } from './store';
import { testApp } from './test-utils';
import type { SystemStatus } from '../shared/types';

const t = testApp();
let admin = '';
beforeAll(async () => { admin = await t.setupAdmin(); });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1';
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

  it('nur der Verwalter sieht den Zustand', async () => {
    const { cookie } = await t.userCookie(admin, 'nutzer6', 'member');
    expect((await t.call('GET', '/admin/status', { cookie })).status).toBe(403);
  });
});
