// Pause je Kalender eines Kontos, wenn der Anbieter bremst oder gestört ist (429, 5xx, Kontingent erschöpft) – Google,
// Microsoft und iCloud/CalDAV: nicht jede Minute weiter anfragen, sondern 2, 4, 8 … höchstens 30 Minuten warten – oder so
// lange, wie der Anbieter per Retry-After verlangt (höchstens 1 Std.; liefern nur Google und Microsoft).
import { SyncError } from './adapter.ts';

const MIN = 60_000;
export const FIRST_PAUSE_MS = 2 * MIN;
export const MAX_PAUSE_MS = 30 * MIN;
const RETRY_AFTER_MAX_MS = 60 * MIN;

interface Pause {
  until: number;
  wait: number;
  reason: string;
}
const pauses = new Map<string, Pause>();

/** Anbieter überlastet oder Kontingent aufgebraucht – kein Fehler des Kontos, warten hilft */
export const isThrottle = (e: unknown): e is SyncError =>
  e instanceof SyncError &&
  (e.status === 429 || e.status >= 500 || (e.status === 403 && /rate ?limit|usage limit|quota|throttl/i.test(e.message)));

const clock = (at: number) => new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

/** Meldung bleibt während der ganzen Pause gleich – sonst zählte jede Minute als neuer Fehler */
const pauseError = (p: Pause) => new SyncError(`${p.reason} – Kompass pausiert den Abgleich bis ${clock(p.until)} Uhr`, 429);

/** Läuft eine Pause, der Fehler dazu – sonst null */
export function pausedError(id: string, now = Date.now()): SyncError | null {
  const p = pauses.get(id);
  return p && now < p.until ? pauseError(p) : null;
}

/** Bremse des Anbieters für einen Kalender (`id` = Konto + Kalender, siehe service.ts) merken. Weitere Fehler während der Pause verlängern sie nicht. */
export function notePause(id: string, e: SyncError, now = Date.now()): SyncError {
  const old = pauses.get(id);
  if (old && now < old.until) return pauseError(old);
  const wait = Math.min(MAX_PAUSE_MS, old ? old.wait * 2 : FIRST_PAUSE_MS);
  const asked = Math.min(RETRY_AFTER_MAX_MS, e.retryAfterMs ?? 0);
  const reason = e.status === 429 || e.status === 403 ? 'Anbieter bremst gerade zu viele Abfragen' : 'Anbieter hat gerade eine Störung';
  const p = { until: now + Math.max(wait, asked), wait, reason };
  pauses.set(id, p);
  return pauseError(p);
}

/** Abruf klappte wieder ⇒ nächste Bremse beginnt wieder mit 2 Min. */
export const endPause = (id: string) => void pauses.delete(id);

/** Pausen eines Kontos sofort enden lassen, die Länge aber merken: Nach einem geklappten Speichern wird gleich neu gefragt
 *  (der neue Termin soll erscheinen); bremst der Anbieter weiter, verdoppelt sich die nächste Pause wie gewohnt. */
export function liftPause(accountId: string) {
  for (const [k, p] of pauses) if (k.startsWith(`${accountId}\n`)) p.until = 0;
}

/** Pausen eines Kontos (alle Kennungen, die mit `${accountId}\n` beginnen) oder alle aufheben */
export function clearPause(accountId?: string) {
  for (const k of pauses.keys()) if (!accountId || k.startsWith(`${accountId}\n`)) pauses.delete(k);
}
