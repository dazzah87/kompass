// Anmeldung: Sitzungen und API-Tokens (nur Hash gespeichert), Cookies, CSRF-Schutz und Rollenpruefung.
import { elevatedUntil, pinRequired, touchElevation } from './elevation.ts';
import { createHash, randomBytes } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Role, UserPrivate } from '../shared/types.ts';
import { getDb, nowIso, save, uid, type Session } from './store.ts';
import { APP_HEADER, MODE_HEADER } from '../shared/app.ts';
import { noteApp } from './devices.ts';

import type { Env } from './env.ts';

export type { Env } from './env.ts';

const COOKIE = 'pk_sid';
const DAY = 86400_000;
/** Gleitende Laufzeit: wer das Dashboard nutzt, bleibt angemeldet. */
const TTL: Record<Role, number> = { admin: 30 * DAY, member: 90 * DAY, display: 365 * DAY };
/** Schlüssel für Kurzbefehle/Apps: verfallen nach einem Jahr ohne Benutzung (Benutzung verlängert) */
export const TOKEN_TTL = 365 * DAY;
const ttl = (kind: Session['kind'], role: Role) => (kind === 'token' ? TOKEN_TTL : TTL[role]);

// ---------- Sessions & API-Tokens ----------

const sha = (t: string) => createHash('sha256').update(t).digest('hex');

export function createSession(user: UserPrivate, kind: Session['kind'], name: string): { token: string; session: Session } {
  const token = (kind === 'token' ? 'pk_' : '') + randomBytes(32).toString('base64url');
  const now = Date.now();
  const session: Session = {
    id: uid(),
    hash: sha(token),
    userId: user.id,
    kind,
    name: name.slice(0, 60) || (kind === 'token' ? 'API-Token' : 'Browser'),
    createdAt: nowIso(),
    lastSeenAt: nowIso(),
    // Auch API-Tokens laufen ab (ein Jahr ohne Benutzung); widerrufen geht jederzeit
    expiresAt: new Date(now + ttl(kind, user.role)).toISOString(),
  };
  const db = getDb();
  db.sessions.push(session);
  // Aufraeumen: abgelaufene Sessions entfernen
  db.sessions = db.sessions.filter((s) => !s.expiresAt || Date.parse(s.expiresAt) > now);
  save();
  return { token, session };
}

function findSession(token: string): Session | undefined {
  const h = sha(token);
  const s = getDb().sessions.find((x) => x.hash === h);
  if (!s) return undefined;
  if (s.expiresAt && Date.parse(s.expiresAt) < Date.now()) return undefined;
  return s;
}

/** Gleitende Laufzeit: max. alle 10 Min. schreiben. Gibt true zurueck, wenn verlaengert wurde. */
function touch(s: Session, user: UserPrivate): boolean {
  const now = Date.now();
  if (now - Date.parse(s.lastSeenAt) < 10 * 60_000) return false;
  s.lastSeenAt = new Date(now).toISOString();
  s.expiresAt = new Date(now + ttl(s.kind, user.role)).toISOString();
  save();
  return true;
}

export function revokeSessions(userId: string, exceptId?: string) {
  const db = getDb();
  db.sessions = db.sessions.filter((s) => s.userId !== userId || s.id === exceptId);
  save('users'); // betroffene Geraete pruefen ihren Login-Status neu, Live-Verbindungen werden geschlossen
}

/** Ist die Sitzung (noch) gueltig? Fuer langlebige Verbindungen wie SSE. */
export const sessionAlive = (id: string) =>
  getDb().sessions.some((s) => s.id === id && (!s.expiresAt || Date.parse(s.expiresAt) > Date.now()));

/** Über https erreichbar? PUBLIC_URL=https://… gilt immer – sonst hinge das sichere Cookie (und HSTS) daran,
 *  dass der Proxy X-Forwarded-Proto mitschickt. */
export const isHttps = (c: Context) =>
  /^https:/i.test(process.env.PUBLIC_URL ?? '') ||
  new URL(c.req.url).protocol === 'https:' ||
  c.req.header('x-forwarded-proto') === 'https';

export function setSessionCookie(c: Context, token: string, user: UserPrivate) {
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isHttps(c),
    path: '/',
    maxAge: Math.floor(TTL[user.role] / 1000),
  });
}

export function clearSessionCookie(c: Context) {
  deleteCookie(c, COOKIE, { path: '/' });
}

/** Liest Session aus Cookie oder "Authorization: Bearer <token>" (fuer iOS-App/Kurzbefehle). */
export function resolve(c: Context): { user: UserPrivate; session: Session; viaCookie: boolean; token: string } | null {
  const header = c.req.header('authorization');
  const viaCookie = !header?.startsWith('Bearer ');
  const token = viaCookie ? getCookie(c, COOKIE) : header!.slice(7).trim();
  if (!token) return null;
  const session = findSession(token);
  if (!session) return null;
  const user = getDb().users.find((u) => u.id === session.userId);
  if (!user) return null;
  return { user, session, viaCookie, token };
}

/** CSRF-Schutz fuer Cookie-Anfragen: nur Anfragen von der eigenen Seite duerfen schreiben. */
export function sameOrigin(c: Context): boolean {
  const site = c.req.header('sec-fetch-site');
  if (site) return site === 'same-origin' || site === 'none';
  const origin = c.req.header('origin');
  if (!origin) return true;
  const host = c.req.header('x-forwarded-host') ?? c.req.header('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export const authenticate: MiddlewareHandler<Env> = async (c, next) => {
  const r = resolve(c);
  if (!r) return c.json({ error: 'Nicht angemeldet' }, 401);
  if (r.viaCookie && c.req.method !== 'GET' && c.req.method !== 'HEAD' && !sameOrigin(c)) {
    return c.json({ error: 'Anfrage von fremder Seite blockiert' }, 403);
  }
  // Laufzeit verlaengern – auch im Browser-Cookie, sonst laeuft es trotz Nutzung ab
  if (touch(r.session, r.user) && r.viaCookie) setSessionCookie(c, r.token, r.user);
  noteApp(r.session, c.req.header(APP_HEADER), c.req.header('user-agent'), c.req.header(MODE_HEADER));
  c.set('user', r.user);
  c.set('session', r.session);
  await next();
  // Wand-iPad hat im Eltern-Modus etwas Eltern-Pflichtiges geändert ⇒ verlängern und der App die neue Restzeit sagen.
  // Abhaken oder Einlösen der Kinder verlängert nicht – sonst bliebe er offen, wenn die Eltern weggehen.
  if (r.user.role === 'display' && c.get('parentAct') && c.res.ok) {
    const until = touchElevation(r.session.id);
    if (until !== null) c.res.headers.set('X-Parent-Left', String(until - Date.now()));
  }
};

export const requireRole =
  (...roles: Role[]): MiddlewareHandler<Env> =>
  async (c, next) => {
    const role = c.get('user').role;
    // Wand-iPad im Eltern-Modus (richtige Eltern-PIN, kurz) handelt wie ein Elternteil – nie wie der Admin
    const asParent = role === 'display' && roles.includes('member') && elevatedUntil(c.get('session').id) !== null;
    if (!roles.includes(role) && !asParent)
      return role === 'display' && roles.includes('member') ? pinRequired(c) : c.json({ error: 'Keine Berechtigung' }, 403);
    await next();
  };

export { hashPassword, passwordProblem, validUsername, verifyPassword } from './passwords.ts';
export { checkCurrentPassword, checkLogin } from './credentials.ts';
export { clientIp, pickForwardedIp } from './clientIp.ts';
export { pruneThrottle, resetLoginThrottle } from './throttle.ts';
export { checkSetupCode, setupCode, setupRequired } from './setupCode.ts';
