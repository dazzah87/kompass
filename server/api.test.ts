import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetReports } from './clientErrors.ts';
import { MAX_CALENDARS_PER_MEMBER } from '../shared/types';
import { getDb } from './store.ts';
import { ADMIN, testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin: string;
beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
});

describe('Anmeldung & Rollen', () => {
  it('verlangt Login für Daten und erlaubt Setup nur einmal', async () => {
    expect((await t.call('GET', '/todos')).status).toBe(401);
    expect((await t.call('POST', '/auth/setup', { body: { setupCode: 'x', username: 'b', password: 'xxxxxxxxxxxx' } })).status).toBe(409);
  });

  it('legt für Eltern automatisch eine Person mit Pastellfarbe an', async () => {
    const { user } = await t.userCookie(admin, 'nutzer2', 'member');
    const members = (await t.call('GET', '/members', { cookie: admin })).json;
    const person = members.find((m: { id: string }) => m.id === user.memberId);
    expect(person).toMatchObject({ name: 'nutzer2' });
    expect(members.filter((m: { color: string }) => m.color === person.color)).toHaveLength(1); // Farbe noch frei gewesen
  });

  it('Eltern dürfen keine Konten verwalten, das Display keine Einstellungen', async () => {
    const mama = await t.userCookie(admin, 'mama', 'member');
    const ipad = await t.userCookie(admin, 'ipad', 'display');
    expect((await t.call('GET', '/users', { cookie: mama.cookie })).status).toBe(403);
    const s = await t.call('PUT', '/settings', { cookie: ipad.cookie, body: { theme: 'dark', familyName: 'Hack' } });
    expect(s.json).toMatchObject({ theme: 'dark', familyName: 'Familie' });
    expect((await t.call('POST', '/members', { cookie: ipad.cookie, body: { name: 'x' } })).status).toBe(403);
  });

  it('blockiert Cross-Site-Schreibzugriffe (CSRF)', async () => {
    const r = await t.call('POST', '/todos', { cookie: admin, body: { title: 'x' }, headers: { 'sec-fetch-site': 'cross-site' } });
    expect(r.status).toBe(403);
  });

  it('weist zu große Anfragen ab – auch ohne Größenangabe (gestreamt)', async () => {
    const big = { title: 'x'.repeat(300 * 1024) };
    expect((await t.call('POST', '/todos', { cookie: admin, body: big })).status).toBe(413);
    const stream = new ReadableStream({
      start(ctl) {
        ctl.enqueue(new TextEncoder().encode(JSON.stringify(big)));
        ctl.close();
      },
    });
    const r = await t.app.request('/api/todos', {
      method: 'POST',
      body: stream,
      duplex: 'half',
      headers: { cookie: admin, 'content-type': 'application/json' },
    } as RequestInit);
    expect(r.status).toBe(413);
    expect((await t.call('POST', '/todos', { cookie: admin, body: { title: 'Milch' } })).status).toBe(201);
  });

  it('Foto-Grenze (2 MB) nur für das echte Foto-Hochladen und erst nach der Anmeldung', async () => {
    const mb = 'x'.repeat(1024 * 1024);
    const send = (path: string, method: string, cookie?: string) =>
      t.app.request(`/api${path}`, { method, body: mb, headers: { 'content-type': 'image/jpeg', ...(cookie ? { cookie } : {}) } });
    expect((await send('/irgendwas/photo', 'POST')).status).toBe(413); // ohne Login: kleine Grenze
    expect((await send('/members/m-1/photo', 'PUT')).status).toBe(401); // ohne Login: gar nicht erst lesen
    expect((await send('/members/m-1/photo', 'PUT', admin)).status).not.toBe(413);
  });

  it('Zustand ist ohne Login abrufbar und verrät nichts – Version und Git-Stand nur angemeldet', async () => {
    const r = await t.app.request('/api/health');
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(Object.keys(j).sort()).toEqual(['ok', 'remindersAt', 'startedAt']); // remindersAt: nur eine Uhrzeit, für Prüfungen von außen
    expect(Date.parse(j.startedAt)).toBeLessThanOrEqual(Date.now());
    const me = await (await t.app.request('/api/health', { headers: { cookie: admin } })).json();
    expect(Object.keys(me).sort()).toEqual(['commit', 'date', 'ok', 'remindersAt', 'startedAt', 'version']);
  });

  it('setzt Sicherheits-Header, HSTS nur bei HTTPS', async () => {
    const http = await t.app.request('/api/auth/status');
    expect(http.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    // Foto-Vorschau beim Zuschneiden nutzt eine lokale blob:-Adresse – ohne blob: scheitert jedes Foto
    expect(http.headers.get('content-security-policy')).toMatch(/img-src [^;]*blob:/);
    // Radio im Browser: Streams der Sender (https, leiten auf wechselnde Server weiter) – sonst blockiert default-src jeden Sender
    expect(http.headers.get('content-security-policy')).toContain("media-src 'self' https:");
    expect(http.headers.get('strict-transport-security')).toBeNull();
    const https = await t.app.request('/api/auth/status', { headers: { 'x-forwarded-proto': 'https' } });
    expect(https.headers.get('strict-transport-security')).toMatch(/max-age=\d+/);
  });

  it('API wird nie zwischengespeichert – außer die Route erlaubt es ausdrücklich (Bilder mit fester Kennung)', async () => {
    expect((await t.app.request('/api/auth/status')).headers.get('cache-control')).toBe('no-store');
    // Gegenstück (Cover mit fester Kennung dürfen ein Jahr bleiben): server/addons/music/routes/plex.test.ts
  });

  it('PUBLIC_URL mit https: HSTS und sicheres Cookie auch ohne X-Forwarded-Proto vom Proxy', async () => {
    const before = process.env.PUBLIC_URL;
    process.env.PUBLIC_URL = 'https://kompass.example.ts.net';
    try {
      const r = await t.app.request('/api/auth/status');
      expect(r.headers.get('strict-transport-security')).toMatch(/max-age=\d+/);
      const login = await t.call('POST', '/auth/login', { body: ADMIN });
      expect(login.headers.get('set-cookie') ?? '').toMatch(/;\s*Secure/i);
    } finally {
      if (before === undefined) delete process.env.PUBLIC_URL;
      else process.env.PUBLIC_URL = before;
    }
  });

  it('API-Token funktioniert und ist widerrufbar', async () => {
    await t.userCookie(admin, 'nutzer1', 'member');
    const tok = await t.call('POST', '/auth/token', { body: { username: 'nutzer1', password: 'nutzer1-passwort-1', name: 'Kurzbefehle' } });
    expect(tok.json.token).toMatch(/^pk_/);
    expect((await t.call('POST', '/todos', { token: tok.json.token, body: { title: 'Kaffee', list: 'shopping' } })).status).toBe(201);
    await t.call('DELETE', `/me/sessions/${tok.json.id}`, { token: tok.json.token });
    expect((await t.call('GET', '/todos', { token: tok.json.token })).status).toBe(401);
  });

  it('API-Token verfällt nach einem Jahr ohne Benutzung; Benutzung verlängert', async () => {
    await t.userCookie(admin, 'nutzer2', 'member');
    const tok = await t.call('POST', '/auth/token', { body: { username: 'nutzer2', password: 'nutzer2-passwort-1' } });
    const s = getDb().sessions.find((x) => x.id === tok.json.id)!;
    const days = (iso: string | null) => Math.round((Date.parse(iso!) - Date.now()) / 86400_000);
    expect(days(s.expiresAt)).toBe(365);
    // vor 11 Monaten zuletzt benutzt ⇒ Benutzung jetzt verlängert wieder auf ein Jahr
    s.lastSeenAt = new Date(Date.now() - 330 * 86400_000).toISOString();
    s.expiresAt = new Date(Date.now() + 35 * 86400_000).toISOString();
    expect((await t.call('GET', '/todos', { token: tok.json.token })).status).toBe(200);
    expect(days(s.expiresAt)).toBe(365);
    s.expiresAt = new Date(Date.now() - 1000).toISOString(); // abgelaufen
    expect((await t.call('GET', '/todos', { token: tok.json.token })).status).toBe(401);
  });

  it('bremst Passwort-Raten', async () => {
    let last = 0;
    for (let i = 0; i < 6; i++)
      last = (await t.call('POST', '/auth/login', { body: { username: 'admin', password: 'falsch-falsch' } })).status;
    expect(last).toBe(429);
  });
});

describe('Profil & Assistent', () => {
  it('Profil setzt Farbe der eigenen Person, Assistent wird abgeschlossen', async () => {
    const p = await t.userCookie(admin, 'nutzer2', 'member');
    expect((await t.call('GET', '/me', { cookie: p.cookie })).json.onboardedAt).toBeNull();
    const r = await t.call('PUT', '/me/profile', { cookie: p.cookie, body: { name: 'Nutzer Zwei', color: '#FFA8A4', emoji: '🌸' } });
    expect(r.json.member).toMatchObject({ name: 'Nutzer Zwei', color: '#ffa8a4', emoji: '🌸' });
    expect((await t.call('POST', '/me/onboarded', { cookie: p.cookie })).json.onboardedAt).not.toBeNull();
  });
});

describe('Kalender-Konten', () => {
  it(`erlaubt höchstens ${MAX_CALENDARS_PER_MEMBER} pro Person und gibt die URL nie heraus`, async () => {
    const add = (i: number) =>
      t.call('POST', '/calendars', {
        cookie: admin,
        body: { provider: 'google', account: `konto${i}@gmail.com`, url: `https://calendar.google.com/x${i}.ics`, memberId: 'm-2' },
      });
    for (let i = 0; i < MAX_CALENDARS_PER_MEMBER; i++) expect((await add(i)).status).toBe(201);
    const sixth = await add(9);
    expect(sixth.status).toBe(400);
    const list = await t.call('GET', '/calendars', { cookie: admin });
    expect(JSON.stringify(list.json)).not.toContain('calendar.google.com');
    expect(list.json.find((c: { account: string }) => c.account === 'konto0@gmail.com').name).toBe('konto0@gmail.com');
  });

  it('Name und Link nachträglich ändern – ungültiger Link ändert gar nichts', async () => {
    const made = await t.call('POST', '/calendars', {
      cookie: admin,
      body: { provider: 'ics', account: 'Alt', url: 'https://verein.example/a.ics', memberId: null },
    });
    const id = made.json.id as string;
    const bad = await t.call('PATCH', `/calendars/${id}`, {
      cookie: admin,
      body: { account: 'Neu', name: 'Neu', url: 'ftp://x.example/a.ics' },
    });
    expect(bad.status).toBe(400);
    expect((await t.call('GET', '/calendars', { cookie: admin })).json.find((c: { id: string }) => c.id === id)).toMatchObject({
      account: 'Alt',
      name: 'Alt',
    });
    const r = await t.call('PATCH', `/calendars/${id}`, {
      cookie: admin,
      body: { account: 'Schule', name: 'Schule', url: 'webcal://p01-caldav.icloud.com/published/2/x' },
    });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ account: 'Schule', name: 'Schule', provider: 'icloud', lastError: null });
    expect(JSON.stringify(r.json)).not.toContain('icloud.com/published');
    // leerer Link = alter bleibt
    expect((await t.call('PATCH', `/calendars/${id}`, { cookie: admin, body: { account: 'Schule 2', url: '' } })).json).toMatchObject({
      account: 'Schule 2',
      provider: 'icloud',
    });
    // langer Name (z. B. E-Mail-Adresse) wird wie das Konto ganz übernommen, nicht still gekürzt
    const long = `${'nutzer1.sehr.langer.name'.repeat(2)}@example.com`;
    expect((await t.call('PATCH', `/calendars/${id}`, { cookie: admin, body: { account: long, name: long } })).json).toMatchObject({
      account: long,
      name: long,
    });
    await t.call('DELETE', `/calendars/${id}`, { cookie: admin });
  });

  it('lehnt unsichere Feed-Adressen ab', async () => {
    const r = await t.call('POST', '/calendars', { cookie: admin, body: { provider: 'ics', url: 'http://192.168.0.1/a.ics' } });
    expect(r.status).toBe(400);
  });
});

describe('Termine & Suche', () => {
  it('prüft Termine und findet sie über die Suche (Umlaute egal)', async () => {
    const start = new Date(Date.now() + 86400_000).toISOString();
    const end = new Date(Date.now() + 90000_000).toISOString();
    expect((await t.call('POST', '/events', { cookie: admin, body: { title: 'x', start: end, end: start } })).status).toBe(400);
    expect((await t.call('POST', '/events', { cookie: admin, body: { title: 'Fußball Kind', start, end, memberId: 'm-3' } })).status).toBe(
      201,
    );
    await t.call('POST', '/todos', { cookie: admin, body: { title: 'Fussballschuhe kaufen', list: 'todo' } });
    const r = await t.call('GET', '/search?q=fussball', { cookie: admin });
    expect(r.json.events.map((e: { title: string }) => e.title)).toContain('Fußball Kind');
    expect(r.json.todos.map((x: { title: string }) => x.title)).toEqual(['Fussballschuhe kaufen']);
  });

  it('Person ohne Login (Kind) kann Termine zugeordnet bekommen', async () => {
    const r = await t.call('POST', '/events', {
      cookie: admin,
      body: { title: 'Kinderarzt', allDay: true, start: '2026-12-10', end: '2026-12-11', memberId: 'm-3' },
    });
    expect(r.json.memberIds).toEqual(['m-3']);
  });

  it('Urlaub über dieselben Tage wie ein vorhandener ⇒ ein Eintrag „Urlaub gemeinsam“', async () => {
    const vac = (memberIds: string[]) => ({
      title: 'Urlaub',
      allDay: true,
      start: '2026-12-22',
      end: '2026-12-23',
      memberIds,
      vacation: true,
    });
    const first = await t.call('POST', '/events', { cookie: admin, body: vac(['m-1']) });
    expect(first.status).toBe(201);
    const second = await t.call('POST', '/events', { cookie: admin, body: vac(['m-2']) });
    expect(second.status).toBe(200);
    expect(second.json).toMatchObject({ id: first.json.id, title: 'Urlaub gemeinsam', memberIds: ['m-1', 'm-2'], joined: true });
    expect(getDb().events.filter((e) => e.vacation)).toHaveLength(1);
    // anderer Tag ⇒ eigener Eintrag
    expect(
      (await t.call('POST', '/events', { cookie: admin, body: { ...vac(['m-2']), start: '2026-12-21', end: '2026-12-22' } })).status,
    ).toBe(201);
  });
});

describe('Sicherung', () => {
  it('Export enthält keine Passwort-Hashes oder Sitzungen', async () => {
    const r = await t.call('GET', '/admin/export', { cookie: admin });
    const text = JSON.stringify(r.json);
    expect(text).not.toContain('scrypt$');
    expect(r.json.sessions).toBeUndefined();
    expect(r.json.users[0].username).toBe('admin');
  });
});

describe('Absturz-Meldung aus der App', () => {
  it('schreibt eine Zeile ins Server-Log; nach 10 Meldungen je Sitzung wird gebremst', async () => {
    resetReports();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const r = await t.call('POST', '/client-error', {
      cookie: admin,
      body: { message: 'Boom', view: 'calendar', version: '0.2.0', extra: 'weg' },
    });
    expect(r.status).toBe(200);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toMatch(/^\[app-fehler\] .* · calendar · v0\.2\.0 · Boom$/);
    for (let i = 0; i < 15; i++) await t.call('POST', '/client-error', { cookie: admin, body: { message: 'Schleife' } });
    expect(warn).toHaveBeenCalledTimes(10);
    expect((await t.call('POST', '/client-error', { body: { message: 'x' } })).status).toBe(401); // nur angemeldet
    warn.mockRestore();
  });
});

describe('Person ohne Symbol', () => {
  it('neue Person ohne Symbol ⇒ leer (Tier-Symbol als Ersatz); Symbol setzen und wieder entfernen', async () => {
    const m = (await t.call('POST', '/members', { cookie: admin, body: { name: 'Nutzer 8' } })).json;
    expect(m.emoji).toBe('');
    expect((await t.call('PATCH', `/members/${m.id}`, { cookie: admin, body: { emoji: '🦊' } })).json.emoji).toBe('🦊');
    expect((await t.call('PATCH', `/members/${m.id}`, { cookie: admin, body: { name: 'Nutzer 8' } })).json.emoji).toBe('🦊'); // ohne Feld bleibt es
    expect((await t.call('PATCH', `/members/${m.id}`, { cookie: admin, body: { emoji: '' } })).json.emoji).toBe('');
  });
});

describe('Personentyp „Verwandte“', () => {
  it('optional: anfangs nicht gesetzt; an ⇒ kein Stundenplan; aus ⇒ Feld wieder weg', async () => {
    const m = (await t.call('POST', '/members', { cookie: admin, body: { name: 'Nutzer 9' } })).json;
    expect(m.relative).toBeUndefined();
    expect((await t.call('PATCH', `/members/${m.id}`, { cookie: admin, body: { relative: true } })).json.relative).toBe(true);
    expect((await t.call('PATCH', `/members/${m.id}`, { cookie: admin, body: { name: 'Nutzer 9' } })).json.relative).toBe(true); // ohne Feld bleibt es
    const plan = await t.call('PUT', `/timetables/${m.id}`, { cookie: admin, body: { periods: [], cells: {} } });
    expect(plan.status).toBe(400);
    expect((await t.call('PATCH', `/members/${m.id}`, { cookie: admin, body: { relative: false } })).json).not.toHaveProperty('relative');
    expect((await t.call('PATCH', `/members/${m.id}`, { cookie: admin, body: { relative: 'ja' } })).json).not.toHaveProperty('relative'); // nur true/false zählt
  });
});
