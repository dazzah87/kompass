// Termine in Online-Kalendern anlegen, aendern, loeschen (Google/Microsoft/iCloud) – danach Zwischenspeicher leeren.
import type { RemoteRef, SyncAccountPrivate, WriteTarget } from '../../shared/types.ts';
import { getDb, save } from '../store.ts';
import { isNetworkError, SyncError, type EventWrite } from './adapter.ts';
import { adapters, clearCache, withAuth } from './service.ts';

function resolve(target: WriteTarget, needWrite = true) {
  const acc = getDb().accounts.find((a) => a.id === target.accountId);
  const cal = acc?.calendars.find((c) => c.id === target.calendarId);
  if (!acc || !cal) throw new SyncError('Kalender nicht gefunden', 404);
  if (needWrite && !cal.writable) throw new SyncError('In diesen Kalender kann nicht geschrieben werden', 403);
  return acc;
}

async function afterWrite(acc: SyncAccountPrivate) {
  clearCache(acc.id);
  save('events');
}

/** Beim Schreiben wiederholt sich nichts von selbst – also nicht „neuer Versuch in 1 Minute“ melden, sondern ehrlich sagen,
 *  dass der Termin vielleicht schon angekommen ist. Doppelt wird er beim erneuten Speichern nicht (`writeId`). */
async function writing<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isNetworkError(e)) {
      // Original ins Protokoll (TypeError trifft z. B. auch eine kaputte Adresse – das soll man dort sehen können)
      const err = e as Error & { cause?: { code?: string } };
      console.warn('[sync] Schreiben:', err.name, err.message, err.cause?.code ?? '');
      throw new SyncError('Anbieter antwortet gerade nicht – bitte gleich noch einmal speichern', 503);
    }
    throw e;
  }
}

export async function createRemote(target: WriteTarget, ev: EventWrite, writeId?: string) {
  const acc = resolve(target);
  await writing(() => withAuth(acc, () => adapters[acc.provider].create(acc, target.calendarId, ev, writeId)));
  await afterWrite(acc);
}

const handle = (ref: RemoteRef, start: string, allDay: boolean) => ({ id: ref.eventId, seriesId: ref.seriesId, href: ref.href, etag: ref.etag, recurring: ref.recurring, start, allDay });

export async function updateRemote(ref: RemoteRef, ev: EventWrite) {
  const acc = resolve(ref);
  await writing(() => withAuth(acc, () => adapters[acc.provider].update(acc, ref.calendarId, handle(ref, ev.start, ev.allDay), ev)));
  await afterWrite(acc);
}

export async function removeRemote(ref: RemoteRef, scope: 'one' | 'series', occurrence: { start: string; allDay: boolean }) {
  const acc = resolve(ref);
  await writing(() => withAuth(acc, () => adapters[acc.provider].remove(acc, ref.calendarId, handle(ref, occurrence.start, occurrence.allDay), scope)));
  await afterWrite(acc);
}
