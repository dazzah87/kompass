// Schutz gegen Passwort-Raten (Login + Ersteinrichtung).
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Context } from 'hono';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { UserPrivate } from '../shared/types.ts';
import { dummyHash, hashPassword, needsRehash, verifyPassword } from './passwords.ts';
import { getDb, nowIso } from './store.ts';

// ---------- Brute-Force-Bremse ----------
//
// Gezaehlt wird pro Benutzername (5 Versuche) und pro IP (20 Versuche). Anfragen von localhost
// (z. B. hinter `tailscale serve` ohne TRUST_PROXY) bekommen KEINEN IP-Zaehler, sonst wuerde ein
// Vertipper die ganze Familie aussperren. Danach steigende Sperre: 1, 2, 4 … max. 60 Minuten.

interface Bucket { n: number; until: number; last: number }
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;
const STALE_MS = 15 * 60_000;
/** Eltern-PIN: Fehlversuche bleiben einen Tag stehen. Sonst könnte ein Kind am Wand-iPad nach jeder Sperre
 *  20 Min. warten und wieder bei null anfangen (~400 Versuche am Tag ⇒ 4 Ziffern in gut einer Woche).
 *  So steigt die Sperre bis 60 Min. je Versuch (~30 Versuche am Tag). */
const STALE_PIN_MS = 24 * 3600_000;
const staleAfter = (key: string) => (key === 'pin' || key.startsWith('pin-ip:') ? STALE_PIN_MS : STALE_MS);

/** Nur fuer Tests */
export const resetLoginThrottle = () => buckets.clear();
/** Nur fuer Tests: viele (abgelaufene) Fehlversuche auf einmal eintragen */
export const fillThrottleForTest = (keys: string[]) => keys.forEach((k) => buckets.set(k, { n: 1, until: 0, last: Date.now() }));

/** Alte Eintraege entfernen, damit zufaellige Benutzernamen den Speicher nicht fuellen. */
export function pruneThrottle(now = Date.now()) {
  for (const [k, b] of buckets) if (b.until < now && now - b.last > staleAfter(k)) buckets.delete(k);
  // Notbremse bei Flut: aelteste Eintraege verwerfen – aber nie die Familien-PIN, die Ersteinrichtung oder laufende Sperren
  // (sonst ließe sich eine Sperre mit 10 000 Fehlversuchen unter Zufallsnamen wegspülen)
  for (const [k, b] of buckets) {
    if (buckets.size <= MAX_BUCKETS) break;
    if (k !== 'pin' && k !== 'setup' && b.until < now) buckets.delete(k);
  }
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

function throttleKeys(c: Context, scope: 'login' | 'setup' | 'pin', username?: string): Key[] {
  const ip = clientIp(c);
  const keys: Key[] = [];
  if (username) keys.push({ key: `u:${username}`, limit: 5 });
  if (scope === 'setup') keys.push({ key: 'setup', limit: 10 });
  if (scope === 'pin') keys.push({ key: 'pin', limit: 5 }); // eine PIN für die Familie ⇒ ein Zähler
  if (!isLocal(ip)) keys.push({ key: `${scope}-ip:${ip}`, limit: scope === 'setup' ? 5 : 20 });
  return keys;
}

function waitMs(keys: Key[]): number {
  const now = Date.now();
  return Math.max(0, ...keys.map(({ key }) => (buckets.get(key)?.until ?? 0) - now));
}

/** Zählt den Versuch, BEVOR das (langsame) Passwort-Prüfen beginnt – sonst kämen viele gleichzeitige Anfragen alle
 *  an der Sperre vorbei, bevor der erste Fehlversuch gezählt ist. Bei Erfolg setzt der Aufrufer den Zähler zurück. */
function reserve(keys: Key[]): number {
  const wait = waitMs(keys);
  if (wait === 0) registerFail(keys);
  return wait;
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
  const wait = reserve(keys);
  if (wait > 0) return { ok: false, retryAfter: Math.ceil(wait / 1000) };
  const user = getDb().users.find((u) => u.username === username);
  const ok = await verifyPassword(password, user?.passwordHash ?? await dummyHash());
  if (!user || !ok) return { ok: false };
  keys.forEach(({ key }) => buckets.delete(key));
  await upgradeHash(user, password);
  user.lastLoginAt = nowIso();
  return { ok: true, user };
}

/** Alter, schwächerer Hash ⇒ jetzt (Passwort gerade richtig eingegeben) mit heutigen Werten neu berechnen.
 *  Gespeichert wird mit der Sitzung, die der Login gleich anlegt. Hat sich der Hash inzwischen geändert
 *  (Passwort parallel neu gesetzt), bleibt der neue. */
async function upgradeHash(user: UserPrivate, password: string) {
  const old = user.passwordHash;
  if (!needsRehash(old)) return;
  try {
    const next = await hashPassword(password);
    if (user.passwordHash === old) user.passwordHash = next;
  } catch (e) { console.error('Passwort-Hash erneuern fehlgeschlagen (alter gilt weiter):', (e as Error).message); }
}

/** Aktuelles Passwort bestätigen (z. B. vor dem Ändern) – gebremst wie der Login, damit ein entsperrtes Gerät
 *  nicht zum Durchprobieren reicht. */
export async function checkCurrentPassword(c: Context, user: UserPrivate, password: string): Promise<{ ok: true } | { ok: false; retryAfter?: number }> {
  const keys = throttleKeys(c, 'login', user.username);
  const wait = reserve(keys);
  if (wait > 0) return { ok: false, retryAfter: Math.ceil(wait / 1000) };
  if (!(await verifyPassword(password, user.passwordHash))) return { ok: false };
  keys.forEach(({ key }) => buckets.delete(key));
  return { ok: true };
}

/** Eltern-PIN prüfen – gebremst wie der Login (5 Fehlversuche ⇒ Pause 1, 2, 4 … Minuten). */
export async function checkPin(c: Context, pin: string, hash: string): Promise<{ ok: true } | { ok: false; retryAfter?: number }> {
  const keys = throttleKeys(c, 'pin');
  const wait = reserve(keys);
  if (wait > 0) return { ok: false, retryAfter: Math.ceil(wait / 1000) };
  if (!(await verifyPassword(pin, hash))) return { ok: false };
  keys.forEach(({ key }) => buckets.delete(key));
  return { ok: true };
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
