// Grund einer Störung festhalten, solange der Fehler noch als Objekt da ist (Status, Netzfehler, „neu verbinden“) –
// gespeichert als `lastErrorKind`, damit Hinweise ihn nicht aus dem Text erraten müssen (shared/problems.ts).
import type { ErrorKind } from '../shared/types.ts';
import { isNetworkError } from './netError.ts';
import { SyncError } from './sync/adapter.ts';

/** Meldung eines Fehlers, auch wenn etwas anderes als ein Error geworfen wurde */
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function errorKind(e: unknown): ErrorKind {
  if (e instanceof SyncError && e.reconnect) return 'reconnect';
  if (isNetworkError(e)) return 'network';
  const status = e instanceof Error && 'status' in e && typeof e.status === 'number' ? e.status : 0;
  if (status === 401 || status === 403) return 'denied';
  if (status === 404) return 'notFound';
  return 'other';
}

/** Text für den Nutzer: bekannte Fehler eines Anbieters (`known`) mit ihrem Text, Netzfehler als „nicht erreichbar“; alles
 *  andere ist ein Programmfehler in Kompass ⇒ ins Protokoll und als solcher benannt (sonst sucht man ihn beim Anbieter).
 *  `log`: wer jede Minute prüft, protokolliert selbst nur beim Wechsel */
export function userText(e: unknown, known: abstract new (...args: never[]) => Error, area: string, log = console.warn): string {
  if (e instanceof known) return e.message;
  // Netz weg, Anbieter antwortet nicht rechtzeitig: kein Fehler in Kompass (roher fetch-Fehler, nicht als `known` verpackt)
  if (isNetworkError(e)) return `${area} gerade nicht erreichbar`;
  log(`[${area.toLowerCase()}]`, messageOf(e));
  return bugText(area);
}
export const bugText = (area: string) => `Fehler in Kompass bei ${area} – steht im Server-Protokoll`;
