// Gültiges Token für Google/Microsoft: rechtzeitig erneuern, bei 401 einmal nachfassen.
import type { SyncAccountPrivate } from '../../shared/types.ts';
import { save } from '../store.ts';
import { SyncError } from './adapter.ts';
import { refreshToken } from './oauth.ts';

/** Pro Konto hoechstens eine Erneuerung gleichzeitig (mehrere Kalender eines Kontos laden parallel). */
const refreshing = new Map<string, Promise<void>>();
function refreshOnce(acc: SyncAccountPrivate): Promise<void> {
  let p = refreshing.get(acc.id);
  if (!p) {
    // Neue Tokens sofort speichern – sonst waeren sie nach einem Neustart verloren
    p = refreshToken(acc)
      .then(() => save())
      .finally(() => refreshing.delete(acc.id));
    refreshing.set(acc.id, p);
  }
  return p;
}

/** Aufruf mit gueltigem Token; bei 401 einmal erneuern und wiederholen. */
export async function withAuth<T>(acc: SyncAccountPrivate, fn: () => Promise<T>): Promise<T> {
  const oauth = acc.provider !== 'caldav';
  if (oauth && (acc.secret.expiresAt ?? 0) < Date.now() + 60_000) await refreshOnce(acc);
  try {
    return await fn();
  } catch (e) {
    if (oauth && e instanceof SyncError && e.status === 401) {
      await refreshOnce(acc);
      return fn();
    }
    throw e;
  }
}
