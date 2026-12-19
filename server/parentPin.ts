// Eltern-PIN fürs Wand-iPad – alles an einer Stelle: festlegen, löschen, entsperren, Stand, Sperre aufheben.
// Bremse (throttle.ts) und Eltern-Modus (elevation.ts) sind Innenleben; die Route (routes/pin.ts) übersetzt nur in HTTP.
import type { Context } from 'hono';
import { isPin } from '../shared/pin.ts';
import { upgradeHash } from './credentials.ts';
import { elevatedUntil, keepAliveElevation, lockAllElevations, lockElevation, unlockElevation } from './elevation.ts';
import { hashPassword } from './passwords.ts';
import { getDb, save } from './store.ts';
import { clearPinLock, halveKeys, pinLockMs, reserve, throttleKeys, verifyBusy, verifyLimited } from './throttle.ts';

/** Fehler mit HTTP-Status, den die Route 1:1 weitergibt */
export type PinFail = { ok: false; status: 400 | 401 | 403 | 429; error: string; retryAfter?: number };
export type PinResult<T = object> = ({ ok: true } & T) | PinFail;
const fail = (status: PinFail['status'], error: string, retryAfter?: number): PinFail => ({
  ok: false,
  status,
  error,
  ...(retryAfter ? { retryAfter } : {}),
});
const done = { ok: true as const };

/** Ändern, löschen, Sperre lösen: nur echte Eltern-Logins am eigenen Gerät – nicht das Wand-iPad im Eltern-Modus
 *  (sonst ließe sich die PIN dort umstellen, und wer sie nicht kennt, könnte die Sperre lösen). */
const ownDevice = (role: string, error: string) => (role === 'display' ? fail(403, error) : null);
const CHANGE_ON_OWN = 'Die PIN ändern Eltern an ihrem eigenen Gerät';

/** Stand für eine Sitzung. left = Eltern-Modus noch so viele ms (oder null) – Restzeit statt Uhrzeit, die Uhr des
 *  iPads kann abweichen. locked = PIN nach Fehlversuchen gesperrt (Restzeit in ms), Eltern sehen es am Handy. */
export function pinStatus(sessionId: string, now = Date.now()) {
  const until = elevatedUntil(sessionId, now);
  return { set: Boolean(getDb().parentPin), left: until === null ? null : until - now, locked: pinLockMs(now) };
}

export async function setPin(role: string, pin: string): Promise<PinResult> {
  const denied = ownDevice(role, CHANGE_ON_OWN);
  if (denied) return denied;
  if (!isPin(pin)) return fail(400, 'Die PIN hat 4 bis 6 Ziffern');
  getDb().parentPin = await hashPassword(pin);
  restart();
  return done;
}

export function clearPin(role: string): PinResult {
  const denied = ownDevice(role, CHANGE_ON_OWN);
  if (denied) return denied;
  getDb().parentPin = null;
  restart();
  return done;
}

/** Neue oder keine PIN: alte Fehlversuche zählen nicht mehr, wer mit der alten entsperrt hat, ist draußen;
 *  das Wand-iPad erfährt es sofort (Live-Sync). */
function restart() {
  clearPinLock();
  lockAllElevations();
  save('settings');
}

/** Sperre nach Fehlversuchen aufheben (Kind hat am Wand-iPad zu oft falsch getippt) */
export function resetPinLock(role: string): PinResult {
  const denied = ownDevice(role, 'Die Sperre heben Eltern an ihrem eigenen Gerät auf');
  if (denied) return denied;
  clearPinLock();
  return done;
}

/** Entsperren am Wand-iPad – gebremst wie der Login (5 Fehlversuche ⇒ 1, 2, 4 … Min.). Eine richtige PIN löscht die
 *  Fehlversuche NICHT (Eltern und Kinder tippen am selben Gerät), sie halbiert sie nur. */
export async function unlockPin(c: Context, sessionId: string, pin: string, now = Date.now()): Promise<PinResult<{ left: number }>> {
  const hash = getDb().parentPin;
  if (!hash) return fail(400, 'Noch keine Eltern-PIN – Eltern legen sie am eigenen Gerät fest (Einstellungen → Kinder)');
  if (verifyBusy()) return fail(429, tooMany(2), 2);
  const keys = throttleKeys(c, 'pin');
  const wait = reserve(keys);
  if (wait > 0) return fail(429, tooMany(Math.ceil(wait / 1000)), Math.ceil(wait / 1000));
  const ok = await verifyLimited(pin, hash);
  if (ok === 'busy') return fail(429, tooMany(2), 2);
  if (!ok) return fail(401, 'PIN falsch – bitte noch einmal');
  halveKeys(keys);
  // Alter, schwächerer Hash ⇒ mit heutigen Werten neu – nur, wenn die PIN nicht inzwischen geändert wurde
  let mine = hash;
  await upgradeHash(
    pin,
    () => getDb().parentPin ?? '',
    (next) => {
      getDb().parentPin = mine = next;
      save();
    },
  );
  // PIN während des Erneuerns geändert/gelöscht ⇒ die alte öffnet nichts mehr
  if (getDb().parentPin !== mine) return fail(401, 'PIN falsch');
  return { ok: true, left: unlockElevation(sessionId, now) - now };
}
const tooMany = (secs: number) =>
  `Zu viele Versuche – bitte in ${Math.ceil(secs / 60)} Min. erneut oder am eigenen Handy aufheben (Einstellungen → Kinder)`;

/** Eltern tippen am Wand-iPad (noch nichts gespeichert) ⇒ wieder volle Zeit, höchstens 15 Min. nach der PIN.
 *  Ein abgelaufener Eltern-Modus öffnet so nicht wieder. */
export function extendPin(sessionId: string, now = Date.now()) {
  const until = keepAliveElevation(sessionId, now);
  return { left: until === null ? null : until - now };
}

export const lockPin = (sessionId: string) => {
  lockElevation(sessionId);
};

/** Nur für Tests: Eltern-Modus aller Sitzungen aus, Sperre weg */
export const resetParentPinForTest = () => {
  lockAllElevations();
  clearPinLock();
};
