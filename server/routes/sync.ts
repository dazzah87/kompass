import { randomUUID } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { MAX_CALENDARS_PER_MEMBER, type RemoteRef, type SyncAccountPrivate, type SyncStatus } from '../../shared/types.js';
import type { Env } from '../auth.js';
import { parseEvent } from '../events.js';
import { getDb, save } from '../store.js';
import { SyncError, errorText } from '../sync/adapter.js';
import { ICLOUD_URL } from '../sync/caldav.js';
import { finish, isConfigured, isOAuthProvider, redirectUri, startUrl } from '../sync/oauth.js';
import { clearCache, createRemote, loadCalendars, publicAccount, removeRemote, updateRemote } from '../sync/service.js';
import { bad, body, manage, memberRef, notFound, str } from './util.js';

/** Zwei-Wege-Sync: Konten verbinden (OAuth / CalDAV), Kalender waehlen, Termine schreiben. */
export const syncRoutes = new Hono<Env>();

const origin = (c: Context) => {
  const proto = c.req.header('x-forwarded-proto') ?? new URL(c.req.url).protocol.replace(':', '');
  return `${proto}://${c.req.header('x-forwarded-host') ?? c.req.header('host') ?? new URL(c.req.url).host}`;
};
const slots = (memberId: string | null) =>
  getDb().calendars.filter((k) => k.memberId === memberId && k.provider !== 'demo').length + getDb().accounts.filter((a) => a.memberId === memberId).length;
const fail = (c: Context, e: unknown) => {
  const status = e instanceof SyncError && [400, 401, 403, 404, 409, 412].includes(e.status) ? e.status : 502;
  return c.json({ error: errorText(e), reconnect: e instanceof SyncError && e.reconnect }, status as 400);
};

syncRoutes.get('/sync/status', (c) => c.json({
  google: isConfigured('google'), microsoft: isConfigured('microsoft'),
  redirect: { google: redirectUri('google', origin(c)), microsoft: redirectUri('microsoft', origin(c)) },
} satisfies SyncStatus));

syncRoutes.get('/sync/accounts', (c) => c.json(getDb().accounts.map(publicAccount)));

// ---------- Verbinden ----------

syncRoutes.get('/sync/oauth/:provider/start', manage, (c) => {
  const p = c.req.param('provider');
  if (!isOAuthProvider(p) || !isConfigured(p)) return bad(c, 'Anbieter ist auf dem Server nicht eingerichtet (siehe docs/SYNC.md)');
  const memberId = memberRef(c.req.query('memberId'));
  if (slots(memberId) >= MAX_CALENDARS_PER_MEMBER) return c.redirect(`/#/settings?sync=${encodeURIComponent(`Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`)}`);
  return c.redirect(startUrl(p, origin(c), memberId));
});

syncRoutes.get('/sync/oauth/:provider/callback', manage, async (c) => {
  const p = c.req.param('provider');
  const back = (msg: string) => c.redirect(`/#/settings?sync=${encodeURIComponent(msg)}`);
  if (!isOAuthProvider(p)) return back('Unbekannter Anbieter');
  if (c.req.query('error')) return back('Verbindung abgebrochen');
  try {
    const r = await finish(p, c.req.query('code') ?? '', c.req.query('state') ?? '');
    // Gleiches Konto erneut verbunden? Dann Zugang erneuern statt doppelt anlegen
    const existing = getDb().accounts.find((a) => a.provider === p && a.email === r.email && a.memberId === r.memberId);
    const acc: SyncAccountPrivate = existing ?? {
      id: randomUUID().slice(0, 12), memberId: r.memberId, provider: p, email: r.email || p, calendars: [], defaultCalendarId: null,
      lastSync: null, lastError: null, secret: {},
    };
    acc.secret = { ...acc.secret, ...r.secret };
    await loadCalendars(acc);
    acc.lastError = null;
    if (!existing) getDb().accounts.push(acc);
    clearCache(acc.id);
    save('calendars', 'events');
    return back('ok');
  } catch (e) {
    return back(e instanceof Error ? e.message : 'Verbindung fehlgeschlagen');
  }
});

/** iCloud (oder anderer CalDAV-Server) mit App-spezifischem Passwort */
syncRoutes.post('/sync/caldav', manage, async (c) => {
  const b = await body(c);
  const email = str(b.email, 120);
  const password = typeof b.password === 'string' ? b.password.trim() : '';
  const serverUrl = str(b.serverUrl, 300) || ICLOUD_URL;
  if (!email || !password) return bad(c, 'E-Mail und App-Passwort erforderlich');
  if (!serverUrl.startsWith('https://')) return bad(c, 'Server-Adresse muss mit https:// beginnen');
  const memberId = memberRef(b.memberId);
  if (slots(memberId) >= MAX_CALENDARS_PER_MEMBER) return bad(c, `Maximal ${MAX_CALENDARS_PER_MEMBER} Kalender pro Person`);
  const acc: SyncAccountPrivate = {
    id: randomUUID().slice(0, 12), memberId, provider: 'caldav', email, serverUrl, calendars: [], defaultCalendarId: null,
    lastSync: null, lastError: null, secret: { password },
  };
  try { await loadCalendars(acc); } catch (e) { return fail(c, e); } // prueft gleichzeitig die Zugangsdaten
  getDb().accounts.push(acc);
  save('calendars', 'events');
  return c.json(publicAccount(acc), 201);
});

// ---------- Verwalten ----------

const findAcc = (id: string) => getDb().accounts.find((a) => a.id === id);

syncRoutes.patch('/sync/accounts/:id', manage, async (c) => {
  const acc = findAcc(c.req.param('id'));
  if (!acc) return notFound(c);
  const b = await body(c);
  if (b.enabled && typeof b.enabled === 'object') {
    for (const cal of acc.calendars) if (typeof b.enabled[cal.id] === 'boolean') cal.enabled = b.enabled[cal.id];
  }
  if (b.defaultCalendarId !== undefined) {
    if (!acc.calendars.some((x) => x.id === b.defaultCalendarId && x.writable)) return bad(c, 'Kalender nicht beschreibbar');
    acc.defaultCalendarId = b.defaultCalendarId;
  }
  if (b.memberId !== undefined) acc.memberId = memberRef(b.memberId);
  clearCache(acc.id);
  save('calendars', 'events');
  return c.json(publicAccount(acc));
});

syncRoutes.post('/sync/accounts/:id/refresh', manage, async (c) => {
  const acc = findAcc(c.req.param('id'));
  if (!acc) return notFound(c);
  try { await loadCalendars(acc); } catch (e) { return fail(c, e); }
  clearCache(acc.id);
  save('calendars', 'events');
  return c.json(publicAccount(acc));
});

syncRoutes.delete('/sync/accounts/:id', manage, (c) => {
  getDb().accounts = getDb().accounts.filter((a) => a.id !== c.req.param('id'));
  clearCache(c.req.param('id'));
  save('calendars', 'events');
  return c.json({ ok: true });
});

// ---------- Termine schreiben (alle Rollen, wie eigene Termine) ----------

const asRef = (v: unknown): RemoteRef | null => {
  const r = v as Partial<RemoteRef> | null;
  return r && typeof r.accountId === 'string' && typeof r.calendarId === 'string' && typeof r.eventId === 'string'
    ? { accountId: r.accountId, calendarId: r.calendarId, eventId: r.eventId, seriesId: r.seriesId, href: r.href, etag: r.etag, recurring: Boolean(r.recurring) }
    : null;
};

syncRoutes.post('/sync/events', async (c) => {
  const b = await body(c);
  const r = parseEvent(b);
  if (!r.ok) return bad(c, r.error);
  try { await createRemote({ accountId: String(b.accountId), calendarId: String(b.calendarId) }, r.v); } catch (e) { return fail(c, e); }
  return c.json({ ok: true }, 201);
});

syncRoutes.patch('/sync/events', async (c) => {
  const b = await body(c);
  const ref = asRef(b.ref);
  if (!ref) return bad(c, 'Verweis fehlt');
  const r = parseEvent({ ...b, repeat: 'none' });
  if (!r.ok) return bad(c, r.error);
  try { await updateRemote(ref, r.v); } catch (e) { return fail(c, e); }
  return c.json({ ok: true });
});

syncRoutes.post('/sync/events/delete', async (c) => {
  const b = await body(c);
  const ref = asRef(b.ref);
  if (!ref) return bad(c, 'Verweis fehlt');
  try { await removeRemote(ref, b.scope === 'series' ? 'series' : 'one', { start: str(b.start, 40), allDay: Boolean(b.allDay) }); } catch (e) { return fail(c, e); }
  return c.json({ ok: true });
});
