import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { Role, UserPrivate } from '../shared/types.js';
import { getDb, nowIso, save, uid, type Session } from './store.js';

export type Env = { Variables: { user: UserPrivate; session: Session } };

const COOKIE = 'pk_sid';
const DAY = 86400_000;
/** Gleitende Laufzeit: wer das Dashboard nutzt, bleibt angemeldet. */
const TTL: Record<Role, number> = { admin: 30 * DAY, member: 90 * DAY, display: 365 * DAY };

// ---------- Passwoerter (scrypt, Node-Bordmittel) ----------

const SCRYPT = { N: 32768, r: 8, p: 1 };
function derive(pw: string, salt: Buffer, o = SCRYPT): Promise<Buffer> {
  return new Promise((res, rej) =>
    scrypt(pw.normalize('NFKC'), salt, 64, { ...o, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(pw, salt);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, N, r, p, s, h] = stored.split('$');
  if (alg !== 'scrypt' || !s || !h) return false;
  const key = await derive(pw, Buffer.from(s, 'base64'), { N: +N, r: +r, p: +p });
  const want = Buffer.from(h, 'base64');
  return want.length === key.length && timingSafeEqual(want, key);
}

/** Damit "Benutzer gibt es nicht" genauso lange dauert wie "Passwort falsch". */
let dummyHash = '';
void hashPassword(randomBytes(12).toString('hex')).then((h) => { dummyHash = h; });

export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== 'string' || pw.length < 10) return 'Passwort muss mindestens 10 Zeichen haben';
  if (pw.length > 200) return 'Passwort ist zu lang';
  return null;
}

export const validUsername = (u: unknown): u is string => typeof u === 'string' && /^[a-z0-9._-]{3,32}$/.test(u);

// ---------- Sessions & API-Tokens ----------

const sha = (t: string) => createHash('sha256').update(t).digest('hex');

export function createSession(user: UserPrivate, kind: Session['kind'], name: string): { token: string; session: Session } {
  const token = (kind === 'token' ? 'pk_' : '') + randomBytes(32).toString('base64url');
  const now = Date.now();
  const session: Session = {
    id: uid(), hash: sha(token), userId: user.id, kind, name: name.slice(0, 60) || (kind === 'token' ? 'API-Token' : 'Browser'),
    createdAt: nowIso(), lastSeenAt: nowIso(),
    // API-Tokens laufen nicht ab, koennen aber jederzeit widerrufen werden
    expiresAt: kind === 'token' ? null : new Date(now + TTL[user.role]).toISOString(),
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
  if (s.expiresAt) s.expiresAt = new Date(now + TTL[user.role]).toISOString();
  save();
  return true;
}

export function revokeSessions(userId: string, exceptId?: string) {
  const db = getDb();
  db.sessions = db.sessions.filter((s) => s.userId !== userId || s.id === exceptId);
  save('users'); // betroffene Geraete pruefen ihren Login-Status neu, Live-Verbindungen werden geschlossen
}

/** Ist die Sitzung (noch) gueltig? Fuer langlebige Verbindungen wie SSE. */
export const sessionAlive = (id: string) => getDb().sessions.some((s) => s.id === id && (!s.expiresAt || Date.parse(s.expiresAt) > Date.now()));

const isHttps = (c: Context) =>
  new URL(c.req.url).protocol === 'https:' || c.req.header('x-forwarded-proto') === 'https';

export function setSessionCookie(c: Context, token: string, user: UserPrivate) {
  setCookie(c, COOKIE, token, {
    httpOnly: true, sameSite: 'Lax', secure: isHttps(c), path: '/', maxAge: Math.floor(TTL[user.role] / 1000),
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
function sameOrigin(c: Context): boolean {
  const site = c.req.header('sec-fetch-site');
  if (site) return site === 'same-origin' || site === 'none';
  const origin = c.req.header('origin');
  if (!origin) return true;
  const host = c.req.header('x-forwarded-host') ?? c.req.header('host');
  try { return new URL(origin).host === host; } catch { return false; }
}

export const authenticate: MiddlewareHandler<Env> = async (c, next) => {
  const r = resolve(c);
  if (!r) return c.json({ error: 'unauthorized' }, 401);
  if (r.viaCookie && c.req.method !== 'GET' && c.req.method !== 'HEAD' && !sameOrigin(c)) {
    return c.json({ error: 'forbidden (origin)' }, 403);
  }
  // Laufzeit verlaengern – auch im Browser-Cookie, sonst laeuft es trotz Nutzung ab
  if (touch(r.session, r.user) && r.viaCookie) setSessionCookie(c, r.token, r.user);
  c.set('user', r.user);
  c.set('session', r.session);
  await next();
};

export const requireRole = (...roles: Role[]): MiddlewareHandler<Env> => async (c, next) => {
  if (!roles.includes(c.get('user').role)) return c.json({ error: 'Keine Berechtigung' }, 403);
  await next();
};

// ---------- Brute-Force-Bremse ----------
//
// Gezaehlt wird pro Benutzername (5 Versuche) und pro IP (20 Versuche). Anfragen von localhost
// (z. B. hinter `tailscale serve` ohne TRUST_PROXY) bekommen KEINEN IP-Zaehler, sonst wuerde ein
// Vertipper die ganze Familie aussperren. Danach steigende Sperre: 1, 2, 4 … max. 60 Minuten.

interface Bucket { n: number; until: number; last: number }
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;
const STALE_MS = 15 * 60_000;

/** Nur fuer Tests */
export const resetLoginThrottle = () => buckets.clear();

/** Alte Eintraege entfernen, damit zufaellige Benutzernamen den Speicher nicht fuellen. */
export function pruneThrottle(now = Date.now()) {
  for (const [k, b] of buckets) if (b.until < now && now - b.last > STALE_MS) buckets.delete(k);
  // Notbremse bei Flut: aelteste Eintraege verwerfen
  if (buckets.size > MAX_BUCKETS) [...buckets.keys()].slice(0, buckets.size - MAX_BUCKETS).forEach((k) => buckets.delete(k));
  return buckets.size;
}
setInterval(() => pruneThrottle(), 5 * 60_000).unref();

/** Der vom EIGENEN Proxy angehaengte (letzte) Eintrag ist vertrauenswuerdig, fruehere kann der Client faelschen. */
export function pickForwardedIp(header: string | undefined): string | undefined {
  const parts = (header ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return parts[parts.length - 1];
}

export function clientIp(c: Context): string {
  if (process.env.TRUST_PROXY === '1') {
    const ip = pickForwardedIp(c.req.header('x-forwarded-for'));
    if (ip) return ip;
  }
  try { return getConnInfo(c).remote.address ?? 'unknown'; } catch { return 'unknown'; }
}

const isLocal = (ip: string) => ['127.0.0.1', '::1', '::ffff:127.0.0.1', 'unknown'].includes(ip);

type Key = { key: string; limit: number };

function throttleKeys(c: Context, scope: 'login' | 'setup', username?: string): Key[] {
  const ip = clientIp(c);
  const keys: Key[] = [];
  if (username) keys.push({ key: `u:${username}`, limit: 5 });
  if (scope === 'setup') keys.push({ key: 'setup', limit: 10 });
  if (!isLocal(ip)) keys.push({ key: `${scope}-ip:${ip}`, limit: scope === 'setup' ? 5 : 20 });
  return keys;
}

function waitMs(keys: Key[]): number {
  const now = Date.now();
  return Math.max(0, ...keys.map(({ key }) => (buckets.get(key)?.until ?? 0) - now));
}

function registerFail(keys: Key[]) {
  const now = Date.now();
  for (const { key, limit } of keys) {
    const n = (buckets.get(key)?.n ?? 0) + 1;
    buckets.set(key, { n, last: now, until: n >= limit ? now + Math.min(60_000 * 2 ** (n - limit), 3600_000) : 0 });
  }
  if (buckets.size > MAX_BUCKETS) pruneThrottle(now);
}

export async function checkLogin(c: Context, username: string, password: string):
  Promise<{ ok: true; user: UserPrivate } | { ok: false; retryAfter?: number }> {
  const keys = throttleKeys(c, 'login', username);
  const wait = waitMs(keys);
  if (wait > 0) return { ok: false, retryAfter: Math.ceil(wait / 1000) };
  const user = getDb().users.find((u) => u.username === username);
  const ok = await verifyPassword(password, user?.passwordHash ?? dummyHash);
  if (!user || !ok) {
    registerFail(keys);
    return { ok: false };
  }
  keys.forEach(({ key }) => buckets.delete(key));
  user.lastLoginAt = nowIso();
  return { ok: true, user };
}

// ---------- Ersteinrichtung ----------

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne 0/O, 1/I
const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Einmal-Code (80 Bit, z. B. "K7QF-3MZP-…") fuer das erste Admin-Konto. Steht nur im Server-Log. */
export const setupCode = [...randomBytes(16)].map((b) => ALPHABET[b % 32]).join('').replace(/(.{4})(?!$)/g, '$1-');
export const setupRequired = () => getDb().users.length === 0;

/** Prueft den Einrichtungscode mit Bremse (gegen Raten, solange noch kein Admin existiert). */
export function checkSetupCode(c: Context, input: string): { ok: true } | { ok: false; retryAfter?: number } {
  const keys = throttleKeys(c, 'setup');
  const wait = waitMs(keys);
  if (wait > 0) return { ok: false, retryAfter: Math.ceil(wait / 1000) };
  const a = Buffer.from(normalizeCode(input));
  const b = Buffer.from(normalizeCode(setupCode));
  if (a.length === b.length && timingSafeEqual(a, b)) return { ok: true };
  registerFail(keys);
  return { ok: false };
}
