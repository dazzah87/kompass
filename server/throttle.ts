// Schutz gegen Passwort-Raten (Login, Passwort ändern, Eltern-PIN, Ersteinrichtung).
import type { Context } from 'hono';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { UserPrivate } from '../shared/types.ts';
import { isPrivateIp } from './ip.ts';
import { dummyHash, hashPassword, needsRehash, verifyPassword } from './passwords.ts';
import { getDb, nowIso } from './store.ts';

// ---------- Brute-Force-Bremse ----------
//
// Login: 5 Fehlversuche je Benutzer UND Gerät (IP), 30 je Benutzer insgesamt, 20 je IP. So kann ein Fremder
// das richtige Passwort nicht für alle Geräte der Familie sperren. Anfragen von localhost ohne Proxy-Angabe
// bekommen keinen IP-Zähler (sonst sperrt ein Vertipper alle). Hinter `tailscale serve` (Proxy auf localhost)
// zählt die vom Proxy angehängte Adresse – jedes Gerät hat seinen eigenen Zähler.
// Danach steigende Sperre: 1, 2, 4 … max. 60 Minuten.

/** long: Zähler eines echten Kontos oder der PIN – bleibt einen Tag; alles andere (fremde IPs, Zufallsnamen) 15 Min. */
interface Bucket { n: number; until: number; last: number; long?: boolean }
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;
const STALE_MS = 15 * 60_000;
/** Echte Konten und Eltern-PIN: Fehlversuche bleiben einen Tag stehen. Sonst ginge es nach jeder Sperre und kurzer
 *  Pause wieder bei null los (~400 Versuche am Tag); so steigt die Sperre bis 60 Min. je Versuch (~30 am Tag). */
const STALE_LONG_MS = 24 * 3600_000;
/** Höchstens so viele (langsame) Passwort-/PIN-Prüfungen gleichzeitig – eine Flut legt sonst den Server lahm */
const MAX_VERIFYING = 4;
let verifying = 0;

/** Nur fuer Tests */
export const resetLoginThrottle = () => { buckets.clear(); verifying = 0; };
/** Nur fuer Tests: viele (abgelaufene) Fehlversuche auf einmal eintragen */
export const fillThrottleForTest = (keys: string[]) => keys.forEach((k) => buckets.set(k, { n: 1, until: 0, last: Date.now() }));

/** Alte Eintraege entfernen. Bei einer Flut wird NICHT verdrängt (das würde Zähler wegspülen), sondern
 *  neue Zähler werden abgelehnt – siehe `reserve`. */
export function pruneThrottle(now = Date.now()) {
  for (const [k, b] of buckets) if (b.until < now && now - b.last > (b.long ? STALE_LONG_MS : STALE_MS)) buckets.delete(k);
  return buckets.size;
}
setInterval(() => pruneThrottle(), 5 * 60_000).unref();

/** Der vom EIGENEN Proxy angehaengte (letzte) Eintrag ist vertrauenswuerdig, fruehere kann der Client faelschen. */
export function pickForwardedIp(header: string | undefined): string | undefined {
  const parts = (header ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return parts[parts.length - 1];
}

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1', 'unknown'];

/** IPv6: ein Anschluss hat ein ganzes /64 – gezählt wird je /64, sonst bekäme jede Adresse frische Versuche.
 *  Private Adressen (fc00::/7, z. B. Tailscale fd7a:115c:a1e0::/48) teilen sich ein /64 über viele Geräte: je Adresse zählen. */
export function ipKey(ip: string): string {
  if (!ip.includes(':') || ip.startsWith('::ffff:')) return ip;
  if (/^f[cd][0-9a-f]{0,2}:/i.test(ip)) return ip.toLowerCase();
  const [head = '', tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = ip.includes('::') ? [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return `${full.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':')}::/64`;
}
const isLocal = (ip: string) => LOOPBACK.includes(ip);

/** Client-Adresse. X-Forwarded-For gilt nur, wenn die Verbindung von einem Proxy kommt: localhost (z. B.
 *  `tailscale serve`, Caddy) oder mit TRUST_PROXY=1 auch aus dem eigenen Netz (z. B. Docker) – nie von irgendwem. */
export function clientIp(c: Context): string {
  let peer = 'unknown';
  try { peer = getConnInfo(c).remote.address ?? 'unknown'; } catch { /* ohne Socket (Tests) */ }
  const fwd = pickForwardedIp(c.req.header('x-forwarded-for'));
  if (fwd && (isLocal(peer) || (process.env.TRUST_PROXY === '1' && isPrivateIp(peer)))) return fwd;
  return peer;
}

type Key = { key: string; limit: number; long?: boolean };

function throttleKeys(c: Context, scope: 'login' | 'setup' | 'pin', username?: string): Key[] {
  const raw = clientIp(c);
  const ip = isLocal(raw) ? raw : ipKey(raw);
  const keys: Key[] = [];
  if (username) {
    // Gesamtzähler nur für echte Konten: Zufallsnamen erzeugen so keine Flut an langlebigen Zählern
    const real = getDb().users.some((u) => u.username === username);
    keys.push({ key: `u:${username}@${ip}`, limit: 5, long: real });
    if (real) keys.push({ key: `u:${username}`, limit: 30, long: true });
  }
  if (scope === 'pin') keys.push({ key: 'pin', limit: 5, long: true }); // eine PIN für die Familie ⇒ ein Zähler
  if (!isLocal(ip)) keys.push({ key: `${scope}-ip:${ip}`, limit: scope === 'setup' ? 5 : 20, long: scope === 'pin' });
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
  if (wait > 0) return wait;
  // Flut: neue Zähler für Fremde (Zufallsnamen, neue IPs) kurz ablehnen, statt bestehende zu vergessen.
  // Echte Konten und die PIN kommen immer durch – die Flut sperrt die Familie nicht aus.
  const fresh = keys.filter(({ key }) => !buckets.has(key));
  if (fresh.length && !keys.some((k) => k.long) && buckets.size + fresh.length > MAX_BUCKETS && pruneThrottle() + fresh.length > MAX_BUCKETS) return 60_000;
  registerFail(keys);
  return 0;
}

function registerFail(keys: Key[]) {
  const now = Date.now();
  for (const { key, limit, long } of keys) {
    const n = (buckets.get(key)?.n ?? 0) + 1;
    buckets.set(key, { n, last: now, long, until: n >= limit ? now + Math.min(60_000 * 2 ** (n - limit), 3600_000) : 0 });
  }
}

/** Passwort/PIN prüfen, höchstens MAX_VERIFYING gleichzeitig; 'busy' = gerade zu viele */
async function verifyLimited(secret: string, hash: string): Promise<boolean | 'busy'> {
  if (verifying >= MAX_VERIFYING) return 'busy';
  verifying++;
  try { return await verifyPassword(secret, hash); } finally { verifying--; }
}

type Check<T = object> = Promise<({ ok: true } & T) | { ok: false; retryAfter?: number }>;
const BUSY = { ok: false as const, retryAfter: 2 };
const locked = (wait: number) => ({ ok: false as const, retryAfter: Math.ceil(wait / 1000) });

export async function checkLogin(c: Context, username: string, password: string): Check<{ user: UserPrivate }> {
  if (verifying >= MAX_VERIFYING) return BUSY;
  const user = getDb().users.find((u) => u.username === username);
  const hash = user?.passwordHash ?? await dummyHash(); // vorher: zwischen Zählen und Prüfen keine Pause
  if (verifying >= MAX_VERIFYING) return BUSY;
  const keys = throttleKeys(c, 'login', username);
  const wait = reserve(keys);
  if (wait > 0) return locked(wait);
  const ok = await verifyLimited(password, hash);
  if (ok === 'busy') return BUSY;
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
export async function checkCurrentPassword(c: Context, user: UserPrivate, password: string): Check {
  if (verifying >= MAX_VERIFYING) return BUSY;
  const keys = throttleKeys(c, 'login', user.username);
  const wait = reserve(keys);
  if (wait > 0) return locked(wait);
  const ok = await verifyLimited(password, user.passwordHash);
  if (ok === 'busy') return BUSY;
  if (!ok) return { ok: false };
  keys.forEach(({ key }) => buckets.delete(key));
  return { ok: true };
}

/** Eltern-PIN prüfen – gebremst wie der Login (5 Fehlversuche ⇒ Pause 1, 2, 4 … Minuten). Eine richtige PIN
 *  löscht die Fehlversuche NICHT (am Wand-iPad tippen Eltern und Kinder am selben Gerät), sie halbiert sie nur. */
export async function checkPin(c: Context, pin: string, hash: string): Check {
  if (verifying >= MAX_VERIFYING) return BUSY;
  const keys = throttleKeys(c, 'pin');
  const wait = reserve(keys);
  if (wait > 0) return locked(wait);
  const ok = await verifyLimited(pin, hash);
  if (ok === 'busy') return BUSY;
  if (!ok) return { ok: false };
  for (const { key } of keys) {
    const b = buckets.get(key);
    const n = b ? Math.floor((b.n - 1) / 2) : 0; // -1: dieser (richtige) Versuch war vorab gezählt
    if (b && n > 0) buckets.set(key, { ...b, n, until: 0 }); else buckets.delete(key);
  }
  return { ok: true };
}

/** Für die Ersteinrichtung: dieselbe Bremse, aber ohne gemeinsamen Zähler (siehe setupCode.ts) */
export const setupThrottle = {
  wait: (c: Context) => waitMs(throttleKeys(c, 'setup')),
  fail: (c: Context) => registerFail(throttleKeys(c, 'setup')),
};
