// Test-Harness: frische Datenbank in einem Temp-Ordner + App ohne Netzwerk-Server.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { resetLoginThrottle, setupCode } from './auth.ts';
import { getDb, initStore, nowIso } from './store.ts';

export const ADMIN = { username: 'admin', password: 'admin-passwort-1' };

export function testApp() {
  initStore(mkdtempSync(join(tmpdir(), 'kompass-test-')));
  resetLoginThrottle();
  // Kein Netz in Tests: frischer, leerer Feiertags-Speicher verhindert Abrufe bei OpenHolidays
  getDb().holidayCache = { publicRegion: getDb().settings.holidays.region, schoolRegions: getDb().settings.holidays.schoolRegions, fetchedAt: nowIso(), from: '2000-01-01', to: '2100-12-31', items: [] };
  const app = createApp({ serveWeb: false });

  /** Anfrage mit optionalem Cookie/Token. Liefert Status, JSON und gesetztes Cookie. */
  async function call(method: string, path: string, opts: { body?: unknown; cookie?: string; token?: string; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { ...opts.headers };
    if (opts.body !== undefined) headers['content-type'] = 'application/json';
    if (opts.cookie) headers.cookie = opts.cookie;
    if (opts.token) headers.authorization = `Bearer ${opts.token}`;
    const res = await app.request(`/api${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
    const setCookie = res.headers.get('set-cookie')?.split(';')[0];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const json: any = await res.json().catch(() => null);
    return { status: res.status, json, cookie: setCookie, headers: res.headers };
  }

  /** Superadmin anlegen und dessen Cookie zurueckgeben */
  async function setupAdmin() {
    const r = await call('POST', '/auth/setup', { body: { setupCode, ...ADMIN, displayName: 'Admin' } });
    if (r.status !== 200) throw new Error(`Setup fehlgeschlagen: ${JSON.stringify(r.json)}`);
    return r.cookie!;
  }

  /** Login als neuer Benutzer (vom Admin angelegt) */
  async function userCookie(adminCookie: string, username: string, role: 'admin' | 'member' | 'display', extra: Record<string, unknown> = {}) {
    const password = `${username}-passwort-1`;
    const created = await call('POST', '/users', { cookie: adminCookie, body: { username, displayName: username, role, password, ...extra } });
    if (created.status !== 201) throw new Error(JSON.stringify(created.json));
    const login = await call('POST', '/auth/login', { body: { username, password } });
    return { cookie: login.cookie!, user: created.json };
  }

  return { app, call, setupAdmin, userCookie };
}
