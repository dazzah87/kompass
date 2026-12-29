// Konten verbinden/verwalten – ohne Netz: alles, was VOR einem Anbieter-Aufruf geprueft werden muss
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MAX_CALENDARS_PER_MEMBER } from '../shared/types';
import { getDb } from './store';
import { testApp } from './test-utils';

const t = testApp();
let admin = '';
beforeAll(async () => {
  admin = await t.setupAdmin();
  process.env.GOOGLE_CLIENT_ID = 'test-id';
  process.env.GOOGLE_CLIENT_SECRET = 'test-secret';
});
afterAll(() => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
});

const raw = (path: string) => t.app.request(`/api${path}`, { headers: { cookie: admin }, redirect: 'manual' });
const syncMsg = (r: Response) => decodeURIComponent(new URL(r.headers.get('location')!, 'http://x').hash.split('sync=')[1] ?? '');

describe('Google/Microsoft verbinden (OAuth)', () => {
  it('nicht eingerichteter Anbieter: verständliche Meldung statt Weiterleitung', async () => {
    const r = await t.call('GET', '/sync/oauth/microsoft/start', { cookie: admin });
    expect(r.status).toBe(400);
    expect(r.json.error).toMatch(/nicht eingerichtet/);
  });

  it('Rückkehr ohne gültigen state wird abgelehnt – kein Konto, kein Anbieter-Aufruf', async () => {
    const before = getDb().accounts.length;
    for (const q of ['', '?state=erfunden&code=x', '?code=x']) {
      expect(syncMsg(await raw(`/sync/oauth/google/callback${q}`))).toMatch(/abgelaufen/);
    }
    expect(syncMsg(await raw('/sync/oauth/google/callback?error=access_denied'))).toMatch(/abgebrochen/);
    expect(getDb().accounts.length).toBe(before);
  });

  it('state gilt nur für den Anbieter, für den er erzeugt wurde, und nur einmal', async () => {
    const start = await raw('/sync/oauth/google/start');
    expect(start.status).toBe(302);
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
    expect(state.length).toBeGreaterThanOrEqual(32);
    // Mit dem Google-state bei Microsoft zurueckkommen -> abgelehnt und verbraucht
    expect(syncMsg(await raw(`/sync/oauth/microsoft/callback?state=${state}&code=x`))).toMatch(/abgelaufen/);
    expect(syncMsg(await raw(`/sync/oauth/google/callback?state=${state}&code=x`))).toMatch(/abgelaufen/);
  });
});

describe('Google verbinden scheitert unterwegs', () => {
  const state = async () => new URL((await raw('/sync/oauth/google/start')).headers.get('location')!).searchParams.get('state')!;
  it('Netzfehler ⇒ „nicht erreichbar“, Programmfehler ⇒ allgemeine Meldung; das Original steht im Protokoll', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      vi.stubGlobal('fetch', async () => {
        throw new TypeError('fetch failed');
      });
      expect(syncMsg(await raw(`/sync/oauth/google/callback?state=${await state()}&code=x`))).toMatch(/nicht erreichbar/);
      vi.stubGlobal('fetch', async () => {
        throw new TypeError("Cannot read properties of undefined (reading 'x')");
      });
      expect(syncMsg(await raw(`/sync/oauth/google/callback?state=${await state()}&code=x`))).toBe('Verbindung fehlgeschlagen');
      expect(warn).toHaveBeenCalledWith(
        '[sync] Verbinden google:',
        expect.objectContaining({ message: expect.stringMatching(/Cannot read/) }),
      );
    } finally {
      vi.unstubAllGlobals();
      warn.mockRestore();
    }
  });
});

describe('iCloud/CalDAV verbinden', () => {
  const post = (b: object) => t.call('POST', '/sync/caldav', { cookie: admin, body: b });
  it('prüft Eingaben vor jedem Netzzugriff', async () => {
    expect((await post({ email: '', password: 'x' })).status).toBe(400);
    expect((await post({ email: 'nutzer1@example.org', password: '' })).status).toBe(400);
    expect((await post({ email: 'nutzer1@example.org', password: 'x', serverUrl: 'http://example.org' })).json.error).toMatch(/https/);
  });
  it('Server im Heimnetz wird abgelehnt (auch versteckt als IPv6) – Zugangsdaten werden nicht gespeichert', async () => {
    for (const serverUrl of ['https://192.168.1.10/dav', 'https://[::ffff:127.0.0.1]/dav', 'https://127.1/']) {
      const r = await post({ email: 'nutzer1@example.org', password: 'geheim-123', serverUrl });
      expect(r.status, serverUrl).toBeGreaterThanOrEqual(400);
      expect(JSON.stringify(r.json)).not.toContain('geheim-123');
    }
    expect(getDb().accounts.some((a) => a.secret.password === 'geheim-123')).toBe(false);
  });
});

describe('Konten verwalten', () => {
  it('Umhängen auf eine Person mit vollem Kalender-Kontingent wird abgelehnt', async () => {
    const full = getDb().members[0]!.id;
    const other = getDb().members[1]!.id;
    for (let i = 0; i < MAX_CALENDARS_PER_MEMBER; i++) {
      getDb().accounts.push({
        id: `voll-${i}`,
        provider: 'caldav',
        email: 'x',
        memberId: full,
        calendars: [],
        defaultCalendarId: null,
        lastSync: null,
        lastError: null,
        secret: {},
      } as never);
    }
    getDb().accounts.push({
      id: 'wandert',
      provider: 'caldav',
      email: 'y',
      memberId: other,
      calendars: [],
      defaultCalendarId: null,
      lastSync: null,
      lastError: null,
      secret: { password: 'p' },
    } as never);
    const r = await t.call('PATCH', '/sync/accounts/wandert', { cookie: admin, body: { memberId: full } });
    expect(r.json.error).toMatch(/Maximal/);
    expect(getDb().accounts.find((a) => a.id === 'wandert')!.memberId).toBe(other);
    // Gleiche Person erneut setzen ist erlaubt
    expect((await t.call('PATCH', '/sync/accounts/wandert', { cookie: admin, body: { memberId: other } })).status).toBe(200);
  });

  it('Antworten enthalten nie Zugangsdaten', async () => {
    const list = await t.call('GET', '/sync/accounts', { cookie: admin });
    expect(JSON.stringify(list.json)).not.toMatch(/"secret"|"password"|refreshToken|accessToken/);
    const patched = await t.call('PATCH', '/sync/accounts/wandert', { cookie: admin, body: {} });
    expect(JSON.stringify(patched.json)).not.toMatch(/"secret"|"password"/);
  });

  it('Standard-Kalender muss beschreibbar sein', async () => {
    const acc = getDb().accounts.find((a) => a.id === 'wandert')!;
    acc.calendars = [{ id: 'nur-lesen', name: 'Feiertage', color: '#ffffff', writable: false, enabled: true }] as never;
    expect(
      (await t.call('PATCH', '/sync/accounts/wandert', { cookie: admin, body: { defaultCalendarId: 'nur-lesen' } })).json.error,
    ).toMatch(/nicht beschreibbar/);
  });
});

describe('Termine in Online-Kalendern ändern', () => {
  it('Verweise mit Zeilenumbruch/Steuerzeichen werden abgelehnt (kein Einschleusen in den iCal-Text)', async () => {
    const ev = { title: 'X', start: '2026-12-04T09:00:00Z', end: '2026-12-04T10:00:00Z', allDay: false, memberIds: [] };
    for (const ref of [
      { accountId: 'a', calendarId: 'c', eventId: 'x\r\nATTENDEE:mailto:fremd@example.org' },
      { accountId: 'a', calendarId: 'c', eventId: 'x', href: 'x.ics\n' },
      { accountId: 'a', calendarId: 'c', eventId: 'x', etag: 1 },
      // wäre in der Adresse beim Anbieter ein Schritt nach oben (…/events/.. = der ganze Kalender)
      { accountId: 'a', calendarId: 'c', eventId: '..' },
      { accountId: 'a', calendarId: 'c', eventId: 'x', seriesId: '.' },
    ]) {
      const r = await t.call('PATCH', '/sync/events', { cookie: admin, body: { ...ev, ref } });
      expect(r.status).toBe(400);
      expect(r.json.error).toBe('Verweis fehlt');
    }
  });
});
