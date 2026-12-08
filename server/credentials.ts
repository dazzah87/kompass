// Passwort und Eltern-PIN prüfen – immer durch die Bremse (throttle.ts): erst zählen, dann (langsam) prüfen.
import type { Context } from 'hono';
import type { UserPrivate } from '../shared/types.ts';
import { dummyHash, hashPassword, needsRehash } from './passwords.ts';
import { getDb, nowIso } from './store.ts';
import { clearKeys, halveKeys, reserve, throttleKeys, verifyBusy, verifyLimited } from './throttle.ts';

type Check<T = object> = Promise<({ ok: true } & T) | { ok: false; retryAfter?: number }>;
const BUSY = { ok: false as const, retryAfter: 2 };
const locked = (wait: number) => ({ ok: false as const, retryAfter: Math.ceil(wait / 1000) });

export async function checkLogin(c: Context, username: string, password: string): Check<{ user: UserPrivate }> {
  if (verifyBusy()) return BUSY;
  const user = getDb().users.find((u) => u.username === username);
  const hash = user?.passwordHash ?? await dummyHash(); // vorher: zwischen Zählen und Prüfen keine Pause
  if (verifyBusy()) return BUSY;
  const keys = throttleKeys(c, 'login', username);
  const wait = reserve(keys);
  if (wait > 0) return locked(wait);
  const ok = await verifyLimited(password, hash);
  if (ok === 'busy') return BUSY;
  if (!user || !ok) return { ok: false };
  clearKeys(keys);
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
  if (verifyBusy()) return BUSY;
  const keys = throttleKeys(c, 'login', user.username);
  const wait = reserve(keys);
  if (wait > 0) return locked(wait);
  const ok = await verifyLimited(password, user.passwordHash);
  if (ok === 'busy') return BUSY;
  if (!ok) return { ok: false };
  clearKeys(keys);
  return { ok: true };
}

/** Eltern-PIN prüfen – gebremst wie der Login (5 Fehlversuche ⇒ Pause 1, 2, 4 … Minuten). Eine richtige PIN
 *  löscht die Fehlversuche NICHT (am Wand-iPad tippen Eltern und Kinder am selben Gerät), sie halbiert sie nur. */
export async function checkPin(c: Context, pin: string, hash: string): Check {
  if (verifyBusy()) return BUSY;
  const keys = throttleKeys(c, 'pin');
  const wait = reserve(keys);
  if (wait > 0) return locked(wait);
  const ok = await verifyLimited(pin, hash);
  if (ok === 'busy') return BUSY;
  if (!ok) return { ok: false };
  halveKeys(keys);
  return { ok: true };
}
