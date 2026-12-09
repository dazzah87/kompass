// Grund einer Störung festhalten, solange der Fehler noch als Objekt da ist (Status, Netzfehler, „neu verbinden“) –
// gespeichert als `lastErrorKind`, damit Hinweise ihn nicht aus dem Text erraten müssen (shared/problems.ts).
import type { ErrorKind } from '../shared/types.ts';
import { isNetworkError, SyncError } from './sync/adapter.ts';

export function errorKind(e: unknown): ErrorKind {
  if (e instanceof SyncError && e.reconnect) return 'reconnect';
  if (isNetworkError(e)) return 'network';
  const status = e instanceof Error && 'status' in e && typeof e.status === 'number' ? e.status : 0;
  if (status === 401 || status === 403) return 'denied';
  if (status === 404) return 'notFound';
  return 'other';
}
