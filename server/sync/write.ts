// Termine in Online-Kalendern anlegen, aendern, loeschen (Google/Microsoft/iCloud) – danach neu laden (letzter Stand bleibt).
import type { RemoteRef, SyncAccountPrivate, WriteTarget } from '../../shared/types.ts';
import { getDb, save } from '../store.ts';
import { isNetworkError } from '../netError.ts';
import { SyncError, type EventWrite } from './adapter.ts';
import { liftPause } from './backoff.ts';
import { adapters, markStale } from './service.ts';
import { withAuth } from './auth.ts';

function resolve(target: WriteTarget, needWrite = true) {
  const acc = getDb().accounts.find((a) => a.id === target.accountId);
  const cal = acc?.calendars.find((c) => c.id === target.calendarId);
  if (!acc || !cal) throw new SyncError('Kalender nicht gefunden', 404);
  if (needWrite && !cal.writable) throw new SyncError('In diesen Kalender kann nicht geschrieben werden', 403);
  return acc;
}

/** Neu laden, den letzten guten Stand aber behalten (markStale statt clearCache): bremst der Anbieter das Lesen gerade,
 *  verschwänden sonst alle Termine des Kontos samt Erinnerungen bis zum Ende der Pause. */
async function afterWrite(acc: SyncAccountPrivate) {
  markStale(acc.id);
  liftPause(acc.id);
  save('events');
}

/** Beim Schreiben wiederholt sich nichts von selbst – also nicht „neuer Versuch in 1 Minute“ melden, sondern ehrlich sagen,
 *  was jetzt zu tun ist. Beim Anlegen kann der Termin trotzdem angekommen sein: doppelt wird er beim erneuten Speichern
 *  im selben Formular nicht (`writeId`). */
async function writing(acc: SyncAccountPrivate, fn: () => Promise<void>, hint: string): Promise<void> {
  try {
    await withAuth(acc, fn);
  } catch (e) {
    if (isNetworkError(e)) {
      // Trotz Zeitüberschreitung angekommen? Gleich neu laden, damit der Termin sofort im Kalender steht – sonst sähe man
      // ihn bis zum nächsten Abgleich nicht und legte ihn in einem neuen Formular noch einmal an. Alten Stand behalten
      // (markStale statt clearCache): fällt der Anbieter gerade aus, verschwinden sonst alle Termine des Kontos.
      markStale(acc.id);
      save('events');
      // Original ins Protokoll (TypeError trifft z. B. auch eine kaputte Adresse – das soll man dort sehen können)
      const err = e as Error & { cause?: { code?: string } };
      console.warn('[sync] Schreiben:', err.name, err.message, err.cause?.code ?? '');
      throw new SyncError(`Anbieter antwortet gerade nicht – ${hint}`, 503);
    }
    throw e;
  }
  await afterWrite(acc);
}

const AGAIN = 'bitte gleich noch einmal speichern';
/** Text bewusst kurz genug für das Formular am iPhone */
const CREATE_HINT = 'vielleicht ist der Termin schon da. Einfach noch einmal speichern, doppelt wird er nicht.';

export async function createRemote(target: WriteTarget, ev: EventWrite, writeId?: string) {
  const acc = resolve(target);
  await writing(acc, () => adapters[acc.provider].create(acc, target.calendarId, ev, writeId), writeId ? CREATE_HINT : AGAIN);
}

const handle = (ref: RemoteRef, start: string, allDay: boolean) => ({
  id: ref.eventId,
  seriesId: ref.seriesId,
  href: ref.href,
  etag: ref.etag,
  recurring: ref.recurring,
  start,
  allDay,
});

export async function updateRemote(ref: RemoteRef, ev: EventWrite) {
  const acc = resolve(ref);
  await writing(acc, () => adapters[acc.provider].update(acc, ref.calendarId, handle(ref, ev.start, ev.allDay), ev), AGAIN);
}

export async function removeRemote(ref: RemoteRef, scope: 'one' | 'series', occurrence: { start: string; allDay: boolean }) {
  const acc = resolve(ref);
  await writing(
    acc,
    () => adapters[acc.provider].remove(acc, ref.calendarId, handle(ref, occurrence.start, occurrence.allDay), scope),
    'bitte gleich noch einmal löschen',
  );
}
