// Startet einen frischen Server (leere Datenbank im Temp-Ordner), legt Logins an und befuellt Testdaten.
// Liefert die Aufraeum-Funktion zurueck (Playwright ruft sie am Ende auf).
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { E2E_PORT } from '../playwright.config.ts';
import { now } from './clock.ts';

const BASE = `http://localhost:${E2E_PORT}`;
export const AUTH_DIR = join(import.meta.dirname, '.auth', String(E2E_PORT));

async function api(path: string, body: unknown, cookie = '', method = 'POST') {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Origin: BASE, ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return { json: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '' };
}

/** Cookie als Playwright-Anmeldezustand speichern */
function storeAuth(name: string, cookie: string) {
  const [k, v] = cookie.split('=');
  mkdirSync(AUTH_DIR, { recursive: true });
  writeFileSync(
    join(AUTH_DIR, `${name}.json`),
    JSON.stringify({
      cookies: [{ name: k, value: v, domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Lax', expires: -1 }],
      origins: [],
    }),
  );
}

export default async function setup() {
  const data = mkdtempSync(join(tmpdir(), 'kompass-e2e-'));
  // Direkt mit Node starten (TypeScript kann Node selbst): ein einziger Prozess, den kill() sicher beendet
  const server = spawn(process.execPath, ['--import', './scripts/testServer.ts', 'server/index.ts'], {
    env: { ...process.env, DATA_DIR: data, PORT: String(E2E_PORT), NODE_ENV: 'production', KOMPASS_E2E: '1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const code = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server startet nicht')), 30_000);
    server.stdout!.on('data', (b: Buffer) => {
      const m = /Einrichtungscode: (\S+)/.exec(b.toString());
      if (m?.[1]) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
  });

  // Scheitert die Vorbereitung, den Testserver trotzdem beenden (sonst bleibt Port 8790 belegt)
  try {
    const admin = await api('/auth/setup', {
      setupCode: code,
      username: 'nutzer1',
      displayName: 'Nutzer 1',
      password: 'geheim-passwort-1',
    });
    // Verwalter ist „Nutzer 2“: erst mit einem verknüpften Elternteil zählen die übrigen Personen als Kinder (Nutzer 1 und 3 bleiben Kinder wie bisher in den Tests)
    await api(`/users/${(admin.json as { user: { id: string } }).user.id}`, { memberId: 'm-2' }, admin.cookie, 'PATCH');
    await api(
      '/users',
      { username: 'wand', displayName: 'Wand', role: 'display', password: 'wand-passwort-1', memberId: null },
      admin.cookie,
    );
    const wall = await api('/auth/login', { username: 'wand', password: 'wand-passwort-1' });
    storeAuth('admin', admin.cookie);
    storeAuth('wall', wall.cookie);

    // Beispieldaten aus: sie hängen am Wochentag (z. B. montags Ballett 6:30, Nachhilfe 17:15) und legten sich an
    // manchen Tagen über die Termine der Tests – die waren dann nur an diesen Wochentagen rot
    const cals = (await fetch(`${BASE}/api/calendars`, { headers: { Cookie: admin.cookie } }).then((r) => r.json())) as {
      id: string;
      provider: string;
    }[];
    for (const c of cals.filter((x) => x.provider === 'demo')) await api(`/calendars/${c.id}`, { enabled: false }, admin.cookie, 'PATCH');

    // Feiertage aus: sie hängen am Datum und belegen am 25./26.12. usw. eine Ganztags-Zeile – eigene Termine der Tests
    // rutschten dann unter „+N weitere“. Tests, die Feiertage brauchen, schalten sie selbst ein (wand, urlaub).
    await api('/settings', { holidays: { public: false } }, admin.cookie, 'PUT');

    // Ein voller Tag (fuer „+N“ im Monat) und ein Stundenplan
    const day = now();
    for (let h = 7; h < 19; h++) {
      const s = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h);
      await api(
        '/events',
        {
          title: `Termin ${h} mit langem Titel zum Umbrechen`,
          start: s.toISOString(),
          end: new Date(+s + 30 * 60_000).toISOString(),
          allDay: false,
          memberIds: ['m-1'],
        },
        admin.cookie,
      );
    }
    // Mehrtaegig (ab heute 3 Tage): im Monat ein durchgehender Balken statt Eintrag pro Tag
    const in3 = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 3);
    // Gemeinsamer Termin (zwei Personen), ganztags: steht im Monat immer oben
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    await api('/events', { title: 'Ferienlager', start: key(day), end: key(in3), allDay: true, memberIds: ['m-2'] }, admin.cookie);
    await api('/events', { title: 'Gemeinsam', start: key(day), end: key(next), allDay: true, memberIds: ['m-1', 'm-2'] }, admin.cookie);
    const cells = Object.fromEntries([1, 2, 3, 4, 5].map((d) => [`${d}-0`, { subject: 'Mathe', room: 'R 12' }]));
    await api(
      '/timetables/m-3',
      {
        periods: [
          { start: '08:00', end: '08:45' },
          { start: '08:50', end: '09:35' },
        ],
        cells,
      },
      admin.cookie,
      'PUT',
    );
    // Diesen Stand merken: jede Testdatei beginnt damit (helpers.ts → freshData)
    await api('/test/snapshot', {}, admin.cookie);
  } catch (e) {
    server.kill();
    throw e;
  }
  return () => {
    server.kill();
  };
}
