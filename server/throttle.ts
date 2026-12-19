// Schutz gegen Passwort-Raten: Zähler je Benutzer/Gerät/IP mit steigender Sperre (Prüfungen selbst: credentials.ts).
import type { Context } from 'hono';
import { clientIp, isLocal, ipKey } from './clientIp.ts';
import { verifyPassword } from './passwords.ts';
import { getDb } from './store.ts';

// ---------- Brute-Force-Bremse ----------
//
// Login: 5 Fehlversuche je Benutzer UND Gerät (IP), 30 je Benutzer insgesamt, 20 je IP. So kann ein Fremder
// das richtige Passwort nicht für alle Geräte der Familie sperren. Anfragen von localhost ohne Proxy-Angabe
// bekommen keinen IP-Zähler (sonst sperrt ein Vertipper alle). Hinter `tailscale serve` (Proxy auf localhost)
// zählt die vom Proxy angehängte Adresse – jedes Gerät hat seinen eigenen Zähler.
// Danach steigende Sperre: 1, 2, 4 … max. 60 Minuten.

/** long: Zähler eines echten Kontos oder der PIN – bleibt einen Tag; alles andere (fremde IPs, Zufallsnamen) 15 Min. */
interface Bucket {
  n: number;
  until: number;
  last: number;
  long?: boolean;
  pin?: boolean;
}
const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 10_000;
const STALE_MS = 15 * 60_000;
/** Echte Konten und Eltern-PIN: Fehlversuche bleiben einen Tag stehen. Sonst ginge es nach jeder Sperre und kurzer
 *  Pause wieder bei null los (~400 Versuche am Tag); so steigt die Sperre bis 60 Min. je Versuch (~30 am Tag). */
const STALE_LONG_MS = 24 * 3600_000;
/** Höchstens so viele (langsame) Passwort-/PIN-Prüfungen gleichzeitig – eine Flut legt sonst den Server lahm */
export const MAX_VERIFYING = 4;
let verifying = 0;
/** Gerade zu viele Prüfungen gleichzeitig? */
export const verifyBusy = () => verifying >= MAX_VERIFYING;

/** Nur fuer Tests */
export const resetLoginThrottle = () => {
  buckets.clear();
  verifying = 0;
};
/** Nur fuer Tests: viele (abgelaufene) Fehlversuche auf einmal eintragen */
export const fillThrottleForTest = (keys: string[]) => keys.forEach((k) => buckets.set(k, { n: 1, until: 0, last: Date.now() }));

/** Alte Eintraege entfernen. Bei einer Flut wird NICHT verdrängt (das würde Zähler wegspülen), sondern
 *  neue Zähler werden abgelehnt – siehe `reserve`. */
export function pruneThrottle(now = Date.now()) {
  for (const [k, b] of buckets) if (b.until < now && now - b.last > (b.long ? STALE_LONG_MS : STALE_MS)) buckets.delete(k);
  return buckets.size;
}
setInterval(() => pruneThrottle(), 5 * 60_000).unref();

/** pin: Zähler der Eltern-PIN (Stand und Aufheben in parentPin.ts) – als Merkmal, nicht am Namen erkannt */
export type Key = { key: string; limit: number; long?: boolean; pin?: boolean };

export function throttleKeys(c: Context, scope: 'login' | 'setup' | 'pin', username?: string): Key[] {
  const raw = clientIp(c);
  const ip = isLocal(raw) ? raw : ipKey(raw);
  const keys: Key[] = [];
  if (username) {
    // Gesamtzähler nur für echte Konten: Zufallsnamen erzeugen so keine Flut an langlebigen Zählern
    const real = getDb().users.some((u) => u.username === username);
    keys.push({ key: `u:${username}@${ip}`, limit: 5, long: real });
    if (real) keys.push({ key: `u:${username}`, limit: 30, long: true });
  }
  const pin = scope === 'pin';
  if (pin) keys.push({ key: 'pin', limit: 5, long: true, pin }); // eine PIN für die Familie ⇒ ein Zähler
  if (!isLocal(ip)) keys.push({ key: `${scope}-ip:${ip}`, limit: scope === 'setup' ? 5 : 20, long: pin, pin });
  return keys;
}

function waitMs(keys: Key[]): number {
  const now = Date.now();
  return Math.max(0, ...keys.map(({ key }) => (buckets.get(key)?.until ?? 0) - now));
}

/** Zählt den Versuch, BEVOR das (langsame) Passwort-Prüfen beginnt – sonst kämen viele gleichzeitige Anfragen alle
 *  an der Sperre vorbei, bevor der erste Fehlversuch gezählt ist. Bei Erfolg setzt der Aufrufer den Zähler zurück. */
export function reserve(keys: Key[]): number {
  const wait = waitMs(keys);
  if (wait > 0) return wait;
  // Flut: neue Zähler für Fremde (Zufallsnamen, neue IPs) kurz ablehnen, statt bestehende zu vergessen.
  // Echte Konten und die PIN kommen immer durch – die Flut sperrt die Familie nicht aus.
  const fresh = keys.filter(({ key }) => !buckets.has(key));
  if (
    fresh.length &&
    !keys.some((k) => k.long) &&
    buckets.size + fresh.length > MAX_BUCKETS &&
    pruneThrottle() + fresh.length > MAX_BUCKETS
  )
    return 60_000;
  registerFail(keys);
  return 0;
}

function registerFail(keys: Key[]) {
  const now = Date.now();
  for (const { key, limit, long, pin } of keys) {
    const n = (buckets.get(key)?.n ?? 0) + 1;
    buckets.set(key, { n, last: now, long, pin, until: n >= limit ? now + Math.min(60_000 * 2 ** (n - limit), 3600_000) : 0 });
  }
}

/** Passwort/PIN prüfen, höchstens MAX_VERIFYING gleichzeitig; 'busy' = gerade zu viele */
export async function verifyLimited(secret: string, hash: string): Promise<boolean | 'busy'> {
  if (verifying >= MAX_VERIFYING) return 'busy';
  verifying++;
  try {
    return await verifyPassword(secret, hash);
  } finally {
    verifying--;
  }
}

/** Eltern-PIN gerade gesperrt? Restzeit in ms (0 = frei) – für den Hinweis am Eltern-Handy */
export const pinLockMs = (now = Date.now()) => Math.max(0, ...[...buckets.values()].filter((b) => b.pin).map((b) => b.until - now));
/** Eltern heben die Sperre am eigenen Gerät auf (Kind hat am Wand-iPad zu oft falsch getippt) */
export const clearPinLock = () => {
  for (const [k, b] of [...buckets]) if (b.pin) buckets.delete(k);
};

/** Erfolg: Zähler dieser Schlüssel löschen */
export const clearKeys = (keys: Key[]) => keys.forEach(({ key }) => buckets.delete(key));

/** Richtige PIN: Fehlversuche nur halbieren, Sperre aufheben (-1: dieser richtige Versuch war vorab gezählt) */
export function halveKeys(keys: Key[]) {
  for (const { key } of keys) {
    const b = buckets.get(key);
    const n = b ? Math.floor((b.n - 1) / 2) : 0;
    if (b && n > 0) buckets.set(key, { ...b, n, until: 0 });
    else buckets.delete(key);
  }
}

/** Für die Ersteinrichtung: dieselbe Bremse, aber ohne gemeinsamen Zähler (siehe setupCode.ts) */
export const setupThrottle = {
  wait: (c: Context) => waitMs(throttleKeys(c, 'setup')),
  fail: (c: Context) => registerFail(throttleKeys(c, 'setup')),
};
