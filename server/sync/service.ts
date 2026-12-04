// Sync-Dienst: Tokens, Cache, Abgleich alle 60 s, Lesen/Schreiben ueber die Adapter.
import { createHash } from 'node:crypto';
import type { CalendarEvent, RemoteRef, SyncAccount, SyncAccountPrivate, WriteTarget } from '../../shared/types.ts';
import { notify } from '../bus.ts';
import { getDb, nowIso, save } from '../store.ts';
import { SyncError, errorText, type Adapter, type EventWrite, type RemoteEvent } from './adapter.ts';
import { caldav } from './caldav.ts';
import { google } from './google.ts';
import { microsoft } from './microsoft.ts';
import { refreshToken } from './oauth.ts';

export const adapters: Record<SyncAccount['provider'], Adapter> = { google, microsoft, caldav };
export const publicAccount = ({ secret: _s, ...a }: SyncAccountPrivate): SyncAccount => a;

const DAY = 86400_000;
const TTL = 60_000;
/** Abgleich-Fenster: eine Woche zurueck, acht voraus – deckt Woche/2 Wochen/Monat ab */
const windowNow = () => ({ from: new Date(Date.now() - 7 * DAY), to: new Date(Date.now() + 56 * DAY) });

interface Entry { at: number; from: number; to: number; hash: string; events: RemoteEvent[] }
const cache = new Map<string, Entry>();
const key = (accId: string, calId: string) => `${accId}\n${calId}`;
export const clearCache = (accountId?: string) => { for (const k of cache.keys()) if (!accountId || k.startsWith(`${accountId}\n`)) cache.delete(k); };

/** Pro Konto hoechstens eine Erneuerung gleichzeitig (mehrere Kalender eines Kontos laden parallel). */
const refreshing = new Map<string, Promise<void>>();
function refreshOnce(acc: SyncAccountPrivate): Promise<void> {
  let p = refreshing.get(acc.id);
  if (!p) {
    // Neue Tokens sofort speichern – sonst waeren sie nach einem Neustart verloren
    p = refreshToken(acc).then(() => save()).finally(() => refreshing.delete(acc.id));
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
    if (oauth && e instanceof SyncError && e.status === 401) { await refreshOnce(acc); return fn(); }
    throw e;
  }
}

function setStatus(acc: SyncAccountPrivate, error: unknown) {
  const msg = error ? errorText(error) : null;
  const changed = acc.lastError !== msg;
  acc.lastError = msg;
  if (!msg) acc.lastSync = nowIso();
  save(...(changed ? (['calendars'] as const) : []));
}

async function load(acc: SyncAccountPrivate, calId: string, from: Date, to: Date, force = false): Promise<Entry> {
  const k = key(acc.id, calId);
  const hit = cache.get(k);
  if (!force && hit && Date.now() - hit.at < TTL && hit.from <= +from && hit.to >= +to) return hit;
  const events = await withAuth(acc, () => adapters[acc.provider].list(acc, calId, from, to));
  const entry = { at: Date.now(), from: +from, to: +to, events, hash: createHash('sha1').update(JSON.stringify(events)).digest('hex') };
  // Das grosse Abgleich-Fenster nicht durch kleinere Abfragen ersetzen
  if (!hit || entry.to - entry.from >= hit.to - hit.from || Date.now() - hit.at >= TTL) cache.set(k, entry);
  return entry;
}

function toCalendarEvent(acc: SyncAccountPrivate, calId: string, e: RemoteEvent): CalendarEvent {
  const cal = acc.calendars.find((c) => c.id === calId);
  return {
    id: `${acc.id}:${e.id}`, title: e.title, start: e.start, end: e.end, allDay: e.allDay, location: e.location, notes: e.notes,
    memberIds: acc.memberId ? [acc.memberId] : [], origin: 'remote', calendarId: calId,
    calendarName: cal && cal.name !== 'Hauptkalender' ? `${acc.email} · ${cal.name}` : acc.email,
    remote: { accountId: acc.id, calendarId: calId, eventId: e.id, seriesId: e.seriesId, href: e.href, etag: e.etag, recurring: e.recurring },
  };
}

/** Alle synchronisierten Termine im Zeitraum. Fehler eines Kontos blockieren die anderen nicht. */
export async function remoteEvents(from: Date, to: Date): Promise<CalendarEvent[]> {
  const jobs = getDb().accounts.flatMap((acc) => acc.calendars.filter((c) => c.enabled).map(async (cal) => {
    try {
      const entry = await load(acc, cal.id, from, to);
      if (acc.lastError) setStatus(acc, null);
      return entry.events.filter((e) => Date.parse(e.end) >= +from && Date.parse(e.start) <= +to).map((e) => toCalendarEvent(acc, cal.id, e));
    } catch (e) {
      setStatus(acc, e);
      return [];
    }
  }));
  return (await Promise.all(jobs)).flat();
}

/** Kalenderliste eines Kontos (neu) laden; Auswahl bleibt erhalten. */
export async function loadCalendars(acc: SyncAccountPrivate) {
  const fresh = await withAuth(acc, () => adapters[acc.provider].calendars(acc));
  const before = new Map(acc.calendars.map((c) => [c.id, c.enabled]));
  acc.calendars = fresh.map((c) => ({ ...c, enabled: before.get(c.id) ?? c.enabled }));
  if (!acc.calendars.some((c) => c.id === acc.defaultCalendarId && c.writable)) acc.defaultCalendarId = acc.calendars.find((c) => c.writable && c.enabled)?.id ?? null;
}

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

export async function createRemote(target: WriteTarget, ev: EventWrite) {
  const acc = resolve(target);
  await withAuth(acc, () => adapters[acc.provider].create(acc, target.calendarId, ev));
  await afterWrite(acc);
}

const handle = (ref: RemoteRef, start: string, allDay: boolean) => ({ id: ref.eventId, seriesId: ref.seriesId, href: ref.href, etag: ref.etag, recurring: ref.recurring, start, allDay });

export async function updateRemote(ref: RemoteRef, ev: EventWrite) {
  const acc = resolve(ref);
  await withAuth(acc, () => adapters[acc.provider].update(acc, ref.calendarId, handle(ref, ev.start, ev.allDay), ev));
  await afterWrite(acc);
}

export async function removeRemote(ref: RemoteRef, scope: 'one' | 'series', occurrence: { start: string; allDay: boolean }) {
  const acc = resolve(ref);
  await withAuth(acc, () => adapters[acc.provider].remove(acc, ref.calendarId, handle(ref, occurrence.start, occurrence.allDay), scope));
  await afterWrite(acc);
}

/** Alle 60 s abgleichen; bei Aenderungen (z. B. am Handy in Google eingetragen) alle Geraete benachrichtigen. */
export async function pollOnce(): Promise<boolean> {
  const { from, to } = windowNow();
  let changed = false;
  for (const acc of getDb().accounts) {
    for (const cal of acc.calendars.filter((c) => c.enabled)) {
      const before = cache.get(key(acc.id, cal.id))?.hash;
      try {
        const entry = await load(acc, cal.id, from, to, true);
        if (before !== undefined && before !== entry.hash) changed = true;
        setStatus(acc, null);
      } catch (e) {
        setStatus(acc, e);
      }
    }
  }
  if (changed) notify('events');
  return changed;
}

export function startPolling(ms = 60_000) {
  const run = () => void pollOnce().catch((e) => console.warn('[sync]', e));
  setTimeout(run, 2_000);
  return setInterval(run, ms);
}
