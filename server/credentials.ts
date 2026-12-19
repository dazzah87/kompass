// Passwort prüfen (Eltern-PIN: parentPin.ts) – immer durch die Bremse (throttle.ts): erst zählen, dann (langsam) prüfen.
import type { Context } from 'hono';
import type { UserPrivate } from '../shared/types.ts';
import { dummyHash, hashPassword, needsRehash } from './passwords.ts';
import { getDb, nowIso } from './store.ts';
import { clearKeys, reserve, throttleKeys, verifyBusy, verifyLimited } from './throttle.ts';

type Check<T = object> = Promise<({ ok: true } & T) | { ok: false; retryAfter?: number }>;
const BUSY = { ok: false as const, retryAfter: 2 };
const locked = (wait: number) => ({ ok: false as const, retryAfter: Math.ceil(wait / 1000) });

export async function checkLogin(c: Context, username: string, password: string): Check<{ user: UserPrivate }> {
  if (verifyBusy()) return BUSY;
  const user = getDb().users.find((u) => u.username === username);
  const hash = user?.passwordHash ?? (await dummyHash()); // vorher: zwischen Zählen und Prüfen keine Pause
  if (verifyBusy()) return BUSY;
  const keys = throttleKeys(c, 'login', username);
  const wait = reserve(keys);
  if (wait > 0) return locked(wait);
  const ok = await verifyLimited(password, hash);
  if (ok === 'busy') return BUSY;
  if (!user || !ok) return { ok: false };
  clearKeys(keys);
  await upgradeHash(
    password,
    () => user.passwordHash,
    (next) => {
      user.passwordHash = next;
    },
  );
  user.lastLoginAt = nowIso();
  return { ok: true, user };
}

/** Alter, schwächerer Hash ⇒ jetzt (Passwort/PIN gerade richtig eingegeben) mit heutigen Werten neu berechnen.
 *  Hat sich der Hash inzwischen geändert (parallel neu gesetzt), bleibt der neue. Fehler: alter gilt weiter.
 *  Beim Login speichert die Sitzung, die er gleich anlegt; die PIN speichert in `write`. */
export async function upgradeHash(secret: string, read: () => string, write: (next: string) => void) {
  const old = read();
  if (!needsRehash(old)) return;
  try {
    const next = await hashPassword(secret);
    if (read() === old) write(next);
  } catch (e) {
    console.error('Hash erneuern fehlgeschlagen (alter gilt weiter):', (e as Error).message);
  }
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
