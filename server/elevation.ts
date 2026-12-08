// Eltern-Modus am Wand-iPad: nach richtiger Eltern-PIN darf diese Sitzung kurz wie ein Elternteil handeln.
// Nur im Speicher (nach Neustart wieder gesperrt), je Sitzung, läuft von selbst ab.
import type { Context } from 'hono';
import type { Env } from './env.ts';
import { ELEVATION_MS, KEEPALIVE_MAX_MS } from '../shared/pin.ts';
import { getDb } from './store.ts';

const until = new Map<string, number>();
/** Wann die PIN zuletzt eingegeben wurde (Grenze fürs bloße Tippen) */
const since = new Map<string, number>();

export const elevate = (sessionId: string, now = Date.now()) => { until.set(sessionId, now + ELEVATION_MS); return now + ELEVATION_MS; };
/** Richtige PIN ⇒ Eltern-Modus an, Zeitpunkt merken */
export const unlockElevation = (sessionId: string, now = Date.now()) => { since.set(sessionId, now); return elevate(sessionId, now); };
export const lockElevation = (sessionId: string) => { since.delete(sessionId); return until.delete(sessionId); };
/** Bis wann diese Sitzung entsperrt ist (ms) – oder null */
export function elevatedUntil(sessionId: string, now = Date.now()): number | null {
  const u = until.get(sessionId);
  if (u === undefined) return null;
  if (u <= now) { until.delete(sessionId); since.delete(sessionId); return null; }
  return u;
}
/** Eltern-Modus gleitend: wer im Eltern-Modus etwas ändert, bekommt wieder die volle Zeit (sonst endet er mitten im
 *  Tippen). Gibt das neue Ende zurück – oder null, wenn die Sitzung nicht entsperrt ist. */
export function touchElevation(sessionId: string, now = Date.now()): number | null {
  return elevatedUntil(sessionId, now) === null ? null : elevate(sessionId, now);
}
/** Eltern tippen nur (noch nichts gespeichert) ⇒ verlängern, aber nicht länger als KEEPALIVE_MAX_MS nach der PIN –
 *  so halten Kinder ihn nicht endlos offen, wenn die Eltern weggegangen sind. Speichern verlängert weiter (`touchElevation`). */
export function keepAliveElevation(sessionId: string, now = Date.now()): number | null {
  const at = since.get(sessionId);
  if (elevatedUntil(sessionId, now) === null) return null;
  if (at === undefined || now - at >= KEEPALIVE_MAX_MS) return until.get(sessionId) ?? null;
  return elevate(sessionId, now);
}
/** PIN geändert oder gelöscht ⇒ jeder laufende Eltern-Modus endet sofort (die alte PIN soll nichts mehr offen halten) */
export const lockAllElevations = () => { until.clear(); since.clear(); };
/** Nur für Tests */
export const resetElevation = lockAllElevations;

/** Wand-iPad ohne Eltern-Modus? (Eltern-Logins sind nie betroffen) */
export const lockedWall = (user: { role: string }, session: { id: string }) => user.role === 'display' && elevatedUntil(session.id) === null;
/** Kinder dürfen am Wand-iPad anlegen (Einstellung) – sonst nur im Eltern-Modus */
export const kidsMayCreate = () => getDb().settings.wall.kidsCreate;
/** Eltern-Modus wird für diese Anfrage gebraucht und ist an ⇒ merken (verlängert ihn danach, `auth.ts`). Wahr, wenn so. */
export function parentUse(c: Context<Env>): boolean {
  const { user, session } = c.var;
  if (user.role !== 'display' || lockedWall(user, session)) return false;
  c.set('parentAct', true);
  return true;
}
export const pinRequired = (c: Context) => c.json({ error: 'Nur mit Eltern-PIN', pin: true as const }, 403);
