// API: Online-Kalender verbinden (Google/Microsoft per OAuth, iCloud per CalDAV) und verwalten.
import { randomUUID } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { MAX_CALENDARS_PER_MEMBER, type SyncAccountPrivate, type SyncStatus } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { getDb, save } from '../store.ts';
import { isNetworkError } from '../netError.ts';
import { SyncError, errorText } from '../sync/adapter.ts';
import { ICLOUD_URL } from '../sync/caldav.ts';
import { finish, isConfigured, isOAuthProvider, redirectUri, startUrl } from '../sync/oauth.ts';
import { clearCache, loadCalendars, publicAccount } from '../sync/service.ts';
import { f, json, query } from '../validate.ts';
import { bad, manage, memberRef, notFound, ok, str } from './util.ts';
import { withoutSource } from '../../shared/eventPeople.ts';
import { ridesWithoutSource } from '../../shared/rides.ts';

/** Zwei-Wege-Sync: Konten verbinden (OAuth / CalDAV) und verwalten. Termine schreiben: syncEvents.ts */

export const origin = (c: Context) => {
  const proto = c.req.header('x-forwarded-proto') ?? new URL(c.req.url).protocol.replace(':', '');
  return `${proto}://${c.req.header('x-forwarded-host') ?? c.req.header('host') ?? new URL(c.req.url).host}`;
};
const slots = (memberId: string | null) =>
  getDb().calendars.filter((k) => k.memberId === memberId && k.provider !== 'demo').length +
  getDb().accounts.filter((a) => a.memberId === memberId).length;
/** Fehler eines Anbieters -> verstaendliche Antwort mit passendem Status */
export const fail = (c: Context, e: unknown) => {
  const status = e instanceof SyncError && [400, 401, 403, 404, 409, 412].includes(e.status) ? e.status : 502;
  if (status === 502) console.warn('[sync] Schreiben fehlgeschlagen:', errorText(e)); // nur der Text, keine Zugangsdaten
  return c.json({ error: errorText(e), reconnect: e instanceof SyncError && e.reconnect }, status as 400);
};

const findAcc = (id: string) => getDb().accounts.find((a) => a.id === id);

export const syncRoutes = new Hono<Env>()
  .get('/sync/status', (c) =>
    c.json({
      google: isConfigured('google'),
      microsoft: isConfigured('microsoft'),
      redirect: { google: redirectUri('google', origin(c)), microsoft: redirectUri('microsoft', origin(c)) },
    } satisfies SyncStatus),
  )
  .get('/sync/accounts', (c) => c.json(getDb().accounts.map(publicAccount)))
  .get('/sync/oauth/:provider/start', manage, query({ memberId: f.string() }), (c) => {
    const p = c.req.param('provider');
    if (!isOAuthProvider(p) || !isConfigured(p)) return bad(c, 'Anbieter ist auf dem Server nicht eingerichtet (siehe docs/SYNC.md)');
    const memberId = memberRef(c.req.valid('query').memberId);
    if (slots(memberId) >= MAX_CALENDARS_PER_MEMBER)
      return c.redirect(`/#/settings?sync=${encodeURIComponent(`Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`)}`);
    return c.redirect(startUrl(p, origin(c), memberId, c.get('session').id));
  })
  .get('/sync/oauth/:provider/callback', manage, query({ code: f.string(), state: f.string(), error: f.string() }), async (c) => {
    const q = c.req.valid('query');
    const p = c.req.param('provider');
    const back = (msg: string) => c.redirect(`/#/settings?sync=${encodeURIComponent(msg)}`);
    if (!isOAuthProvider(p)) return back('Unbekannter Anbieter');
    if (q.error) return back('Verbindung abgebrochen');
    try {
      const r = await finish(p, q.code ?? '', q.state ?? '', c.get('session').id);
      // Gleiches Konto erneut verbunden? Dann Zugang erneuern statt doppelt anlegen
      const existing = getDb().accounts.find((a) => a.provider === p && a.email === r.email && a.memberId === r.memberId);
      const acc: SyncAccountPrivate = existing ?? {
        id: randomUUID().slice(0, 12),
        memberId: r.memberId,
        provider: p,
        email: r.email || p,
        calendars: [],
        defaultCalendarId: null,
        lastSync: null,
        lastError: null,
        lastErrorKind: null,
        secret: {},
      };
      acc.secret = { ...acc.secret, ...r.secret };
      await loadCalendars(acc);
      acc.lastError = null;
      acc.lastErrorKind = null;
      if (!existing) getDb().accounts.push(acc);
      clearCache(acc.id);
      save('calendars', 'events');
      return back('ok');
    } catch (e) {
      // Ins Protokoll immer das Original; an die App nur eigene Meldungen bzw. „nicht erreichbar“ statt „fetch failed“ oder Programmfehler
      console.warn(`[sync] Verbinden ${p}:`, e);
      return back(e instanceof SyncError ? e.message : isNetworkError(e) ? errorText(e) : 'Verbindung fehlgeschlagen');
    }
  })
  /** iCloud (oder anderer CalDAV-Server) mit App-spezifischem Passwort */
  .post('/sync/caldav', manage, json({ email: f.string(), password: f.string(), serverUrl: f.string(), memberId: f.ref() }), async (c) => {
    const b = c.req.valid('json');
    const email = str(b.email, 120);
    const password = b.password?.trim() ?? '';
    const serverUrl = str(b.serverUrl, 300) || ICLOUD_URL;
    if (!email || !password) return bad(c, 'E-Mail und App-Passwort erforderlich');
    if (!serverUrl.startsWith('https://')) return bad(c, 'Server-Adresse muss mit https:// beginnen');
    const memberId = memberRef(b.memberId);
    if (slots(memberId) >= MAX_CALENDARS_PER_MEMBER) return bad(c, `Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`);
    const acc: SyncAccountPrivate = {
      id: randomUUID().slice(0, 12),
      memberId,
      provider: 'caldav',
      email,
      serverUrl,
      calendars: [],
      defaultCalendarId: null,
      lastSync: null,
      lastError: null,
      lastErrorKind: null,
      secret: { password },
    };
    try {
      await loadCalendars(acc);
    } catch (e) {
      return fail(c, e);
    } // prueft gleichzeitig die Zugangsdaten
    getDb().accounts.push(acc);
    save('calendars', 'events');
    return c.json(publicAccount(acc), 201);
  })
  .patch('/sync/accounts/:id', manage, json({ enabled: f.flags(), defaultCalendarId: f.string(), memberId: f.ref() }), (c) => {
    const acc = findAcc(c.req.param('id'));
    if (!acc) return notFound(c);
    const b = c.req.valid('json');
    for (const cal of acc.calendars) {
      const on = b.enabled?.[cal.id];
      if (on !== undefined) cal.enabled = on;
    }
    const def = b.defaultCalendarId;
    if (def !== undefined) {
      if (!acc.calendars.some((x) => x.id === def && x.writable)) return bad(c, 'Kalender nicht beschreibbar');
      acc.defaultCalendarId = def;
    }
    if ('memberId' in b) {
      const target = memberRef(b.memberId);
      if (target !== acc.memberId && slots(target) >= MAX_CALENDARS_PER_MEMBER)
        return bad(c, `Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`);
      acc.memberId = target;
    }
    clearCache(acc.id);
    save('calendars', 'events');
    return c.json(publicAccount(acc));
  })
  .post('/sync/accounts/:id/refresh', manage, async (c) => {
    const acc = findAcc(c.req.param('id'));
    if (!acc) return notFound(c);
    try {
      await loadCalendars(acc);
    } catch (e) {
      return fail(c, e);
    }
    clearCache(acc.id);
    save('calendars', 'events');
    return c.json(publicAccount(acc));
  })
  .delete('/sync/accounts/:id', manage, (c) => {
    const db = getDb();
    db.accounts = db.accounts.filter((a) => a.id !== c.req.param('id'));
    db.eventPeople = withoutSource(db.eventPeople, c.req.param('id'));
    db.eventRides = ridesWithoutSource(db.eventRides, c.req.param('id'));
    clearCache(c.req.param('id'));
    save('calendars', 'events');
    return ok(c);
  });
