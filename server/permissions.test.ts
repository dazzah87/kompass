// Rechte-Matrix: JEDE API-Route mit JEDER Rolle. Kommt eine neue Route dazu, schlaegt der Test fehl,
// bis sie hier eingetragen ist – so kann keine Route versehentlich ohne Rechtepruefung online gehen.
import { beforeAll, describe, expect, it } from 'vitest';
import { testApp } from './test-utils';

/** public = ohne Login · any = jede Anmeldung (auch Wand-Display) · manage = Eltern + Admin · admin = nur Superadmin */
/** wall = alle Logins, das Wand-iPad (Kinder) aber nur mit Eltern-PIN */
type Level = 'public' | 'any' | 'wall' | 'manage' | 'admin';

const ROUTES: Record<string, Level> = {
  'GET /api/health': 'public',
  'GET /api/auth/status': 'public',
  'POST /api/auth/setup': 'public',
  'POST /api/auth/login': 'public',
  'POST /api/auth/token': 'public',
  'POST /api/auth/logout': 'public',
  'GET /api/me': 'any',
  'PUT /api/me/profile': 'manage',
  'POST /api/me/onboarded': 'any',
  'POST /api/client-error': 'any',
  'GET /api/holidays/health': 'manage',
  'GET /api/push/health': 'manage', // Absturz melden (Wand-iPad auch), landet nur im Server-Log
  'PUT /api/me/password': 'manage',
  'GET /api/me/sessions': 'any',
  'DELETE /api/me/sessions/:id': 'manage',
  'POST /api/me/tokens': 'manage',
  'PUT /api/me/reminders': 'manage',
  'GET /api/push/key': 'manage', // Erinnerungen: nur Eltern (das Wand-Display braucht keine)
  'GET /api/push/subscriptions': 'manage',
  'POST /api/push/subscriptions': 'manage',
  'DELETE /api/push/subscriptions/:id': 'manage',
  'POST /api/push/test': 'manage',
  'GET /api/users': 'admin',
  'POST /api/users': 'admin',
  'PATCH /api/users/:id': 'admin',
  'DELETE /api/users/:id': 'admin',
  'POST /api/users/:id/revoke': 'admin',
  'GET /api/admin/export': 'admin',
  'GET /api/settings': 'any',
  'PUT /api/settings': 'any', // Wand-Display: nur Design (eigener Test in api.test.ts)
  'POST /api/usage': 'any', // Bereich geöffnet (zählt als benutzt) – auch Wand-iPad und Kinder
  'GET /api/members': 'any',
  'POST /api/members': 'manage',
  'PATCH /api/members/:id': 'manage',
  'DELETE /api/members/:id': 'manage',
  'PUT /api/members/:id/leave': 'admin',
  'GET /api/members/:id/photo': 'any',
  'PUT /api/members/:id/photo': 'manage',
  'DELETE /api/members/:id/photo': 'manage',
  'GET /api/album/:id': 'any',
  'POST /api/album': 'manage',
  'DELETE /api/album/:id': 'manage',
  'GET /api/calendars': 'any',
  'POST /api/calendars': 'manage',
  'PATCH /api/calendars/:id': 'manage',
  'DELETE /api/calendars/:id': 'manage',
  'POST /api/calendars/test': 'manage',
  'POST /api/calendars/refresh': 'any',
  'GET /api/events': 'any',
  'POST /api/events': 'wall', // Wand-iPad nur mit Eltern-PIN (oder Schalter „Kinder dürfen anlegen“)
  'PATCH /api/events/:id': 'wall',
  'POST /api/events/:id/skip': 'wall',
  'DELETE /api/events/:id/skip/:date': 'wall',
  'DELETE /api/events/:id': 'wall',
  'GET /api/sync/status': 'any',
  'GET /api/sync/accounts': 'any',
  'GET /api/sync/oauth/:provider/start': 'manage',
  'GET /api/sync/oauth/:provider/callback': 'manage',
  'POST /api/sync/caldav': 'manage',
  'PATCH /api/sync/accounts/:id': 'manage',
  'POST /api/sync/accounts/:id/refresh': 'manage',
  'DELETE /api/sync/accounts/:id': 'manage',
  'POST /api/sync/events': 'manage', // Online-Kalender aendern nur Eltern
  'PATCH /api/sync/events': 'manage',
  'POST /api/sync/events/delete': 'manage',
  'PUT /api/sync/events/people': 'wall', // „Für wen?“ bei Online-Terminen (nur in Kompass)
  'GET /api/events/templates': 'any', // Vorschläge aus bisherigen Terminen (Neuer Termin)
  'PUT /api/events/rides': 'wall', // „Wer fährt, wer holt ab?“ (nur in Kompass)
  'GET /api/timetables': 'any',
  'PUT /api/timetables/:memberId': 'manage',
  'DELETE /api/timetables/:memberId': 'manage',
  'GET /api/todos': 'any',
  'GET /api/todos/stars': 'any', // Sterne fuer „Mein Tag“ – auch am Wand-Display
  'GET /api/todos/settled': 'manage', // Vorschlag „Sitzt schon?“ nur Eltern
  'POST /api/todos/stars/:memberId/seen': 'any', // Feier am Wand-Display gesehen
  'POST /api/todos/stars/:memberId/reset': 'manage', // Sterne auf 0 nur Eltern
  'POST /api/todos': 'wall',
  'PATCH /api/todos/:id': 'any', // abhaken
  'DELETE /api/todos/:id': 'manage', // Wand-Display darf abhaken, aber nicht loeschen
  'GET /api/rewards': 'any',
  'POST /api/rewards': 'manage', // Belohnungen legen nur Eltern fest
  'PATCH /api/rewards/:id': 'manage',
  'DELETE /api/rewards/:id': 'manage',
  'POST /api/rewards/:id/redeem': 'any', // einlösen auch am Wand-iPad
  'DELETE /api/redemptions/:id': 'any', // Wand-iPad nur kurz danach (in der Route geprüft)
  'PATCH /api/redemptions/:id': 'manage', // erfüllt abhaken nur Eltern
  'GET /api/pin': 'any',
  'PUT /api/pin': 'manage', // PIN festlegen nur Eltern (am eigenen Gerät)
  'DELETE /api/pin': 'manage',
  'POST /api/pin/unlock': 'any',
  'POST /api/pin/reset-lock': 'manage', // Sperre nach Fehlversuchen heben nur Eltern (am eigenen Gerät)
  'POST /api/pin/lock': 'any',
  'POST /api/pin/extend': 'any', // verlängert nur einen laufenden Eltern-Modus dieser Sitzung
  'GET /api/home/logo/:id': 'any', // Bereich „Musik“ – nur, wenn eingeschaltet (sonst 404)
  'GET /api/home/onair/:id': 'any',
  'GET /api/home/news/:id': 'any',
  'GET /api/home/mitschrift': 'admin',
  'GET /api/cookidoo': 'manage', // Einkaufsliste ⇄ Cookidoo nur Eltern
  'GET /api/cookidoo/badge': 'any', // nur Zustand fürs Schild über der Einkaufsliste, ohne Konto/Fehlertext
  'POST /api/cookidoo/connect': 'manage',
  'POST /api/cookidoo/sync': 'manage',
  'DELETE /api/cookidoo': 'manage',
  'GET /api/plex': 'manage', // Plex-Musik: Verbindung zum Plex-Server nur Eltern, nie der Schlüssel
  'POST /api/plex/connect': 'manage',
  'DELETE /api/plex': 'manage',
  'GET /api/home/plex': 'any', // Plex-Musik wie das Radio für alle (nur mit Musik)
  'GET /api/home/plex/browse/:kind': 'any',
  'GET /api/home/plex/open/:kind/:id': 'any',
  'GET /api/home/plex/search': 'any',
  'GET /api/home/plex/cover/:key': 'any',
  'GET /api/home/plex/stream/:id': 'any',
  'GET /api/contacts': 'any',
  'POST /api/contacts': 'manage',
  'PATCH /api/contacts/:id': 'manage',
  'DELETE /api/contacts/:id': 'manage',
  'POST /api/todos/clear-done': 'wall', // aufräumen: am Wand-iPad nur mit Eltern-PIN
  'GET /api/search': 'any',
  'GET /api/admin/backup': 'admin',
  'GET /api/problems': 'manage', // Sicherung darin nur für Admins (server/problems.ts)
  'GET /api/admin/status': 'admin',
  'GET /api/geo': 'any', // Karte im Termin – auch am Wand-Display
  'GET /api/geo/tile/:z/:x/:y': 'any',
  'GET /api/tts': 'any', // Vorlesen in „Mein Tag“ – vor allem am Wand-iPad
  'GET /api/tts/status': 'any',
  'GET /api/stream': 'any',
};

const t = testApp();
const cookies: Record<'anon' | 'display' | 'member' | 'admin', string | undefined> = {
  anon: undefined,
  display: '',
  member: '',
  admin: '',
};
beforeAll(async () => {
  cookies.admin = await t.setupAdmin();
  cookies.member = (await t.userCookie(cookies.admin, 'eltern2', 'member')).cookie;
  cookies.display = (await t.userCookie(cookies.admin, 'wand', 'display')).cookie;
});

const appRoutes = () => [
  ...new Set(
    t.app.routes.filter((r) => r.method !== 'ALL' && r.path.startsWith('/api/') && r.path !== '/api/*').map((r) => `${r.method} ${r.path}`),
  ),
];
const fill = (p: string) =>
  p
    .replace('/api', '')
    .replace(':provider', 'google')
    .replace(':date', '2026-12-04')
    .replace(':slot', 'dinner')
    .replace(/:[a-zA-Z]+/g, 'unbekannt');

/** Abgewiesen wegen Rolle (nicht wegen falscher Eingabe)? */
async function denied(route: string, who: keyof typeof cookies) {
  const [method = '', path = ''] = route.split(' ');
  const r = await t.call(method, fill(path), { cookie: cookies[who], body: method === 'GET' || method === 'DELETE' ? undefined : {} });
  // „Nur mit Eltern-PIN“ (pin: true) zählt als abgewiesen – das Wand-iPad ohne Eltern-Modus
  return (
    (r.status === 401 && r.json?.error === 'Nicht angemeldet') ||
    (r.status === 403 && (r.json?.error === 'Keine Berechtigung' || r.json?.pin === true))
  );
}

describe('Rechte-Matrix', () => {
  it('jede Route ist eingetragen (neue Route ⇒ hier entscheiden, wer sie darf)', () => {
    expect(appRoutes().filter((r) => !ROUTES[r])).toEqual([]);
    expect(Object.keys(ROUTES).filter((r) => !appRoutes().includes(r))).toEqual([]);
  });

  const expectDenied: Record<Level, (keyof typeof cookies)[]> = {
    public: [],
    any: ['anon'],
    wall: ['anon', 'display'],
    manage: ['anon', 'display'],
    admin: ['anon', 'display', 'member'],
  };
  // Abmelden und Live-Verbindung nicht aufrufen (beendet Sitzungen bzw. bleibt offen) – ohne Login trotzdem pruefen
  const skipCall = new Set(['POST /api/auth/logout']);

  for (const [route, level] of Object.entries(ROUTES)) {
    if (skipCall.has(route)) continue;
    const roles = route === 'GET /api/stream' ? (['anon'] as const) : (['anon', 'display', 'member', 'admin'] as const);
    it(`${route} → ${level}`, async () => {
      for (const who of roles) {
        expect(await denied(route, who), `${who} bei ${route}`).toBe(expectDenied[level].includes(who));
      }
    });
  }
});
