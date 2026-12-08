// Sync-Dienst: Tokens, Cache, Abgleich alle 60 s, Lesen/Schreiben ueber die Adapter.
import { createHash } from 'node:crypto';
import type { CalendarEvent, SyncAccount, SyncAccountPrivate } from '../../shared/types.ts';
import { notify } from '../bus.ts';
import { getDb, nowIso, save, saveLater } from '../store.ts';
import { SyncError, errorText, type Adapter, type RemoteEvent } from './adapter.ts';
import { cleanText } from '../../shared/text.ts';
import { chosenPeople } from '../../shared/eventPeople.ts';
import { clearPause, endPause, isThrottle, notePause, pausedError } from './backoff.ts';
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
/** Letzter Stand des Abgleich-Fensters je Kalender. Getrennt vom Zwischenspeicher: dort kann ein größeres Fenster liegen
 *  (z. B. ein Jahr für die Urlaubsansicht) – ein Vergleich damit meldete sonst jede Minute eine Schein-Änderung. */
const pollHash = new Map<string, string>();
export const clearCache = (accountId?: string) => {
  clearPause(accountId);
  for (const m of [cache, pollHash]) for (const k of m.keys()) if (!accountId || k.startsWith(`${accountId}\n`)) m.delete(k);
};

/** Beim nächsten Abruf neu laden, den alten Stand aber behalten: fällt der Anbieter gerade aus, zeigt remoteEvents ihn weiter */
export const markStale = (accountId: string) => {
  for (const [k, e] of cache) if (k.startsWith(`${accountId}\n`)) e.at = 0;
};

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
  const msg = error ? errorText(error, true) : null;
  const changed = acc.lastError !== msg;
  if (changed && msg) console.warn(`[sync] ${acc.provider}: ${cleanText(msg, 300)}`); // nur bei Wechsel, sonst jede Minute dieselbe Zeile
  acc.lastError = msg;
  if (!msg) acc.lastSync = nowIso();
  // Nur ein Wechsel (Fehler ⇄ ok) wird sofort gespeichert und gemeldet; „zuletzt abgeglichen“ jede Minute nur später
  if (changed) save('calendars'); else saveLater();
}

/** `fresh`: wirklich beim Anbieter abgefragt (nicht aus dem Zwischenspeicher) – nur das belegt, dass das Konto wieder geht */
async function load(acc: SyncAccountPrivate, calId: string, from: Date, to: Date, force = false): Promise<Entry & { fresh: boolean }> {
  const k = key(acc.id, calId);
  const hit = cache.get(k);
  if (!force && hit && Date.now() - hit.at < TTL && hit.from <= +from && hit.to >= +to) return { ...hit, fresh: false };
  // Anbieter bremst ⇒ bis zum Ende der Pause gar nicht fragen (remoteEvents zeigt dann den letzten Stand)
  const paused = pausedError(k);
  if (paused) throw paused;
  let events: RemoteEvent[];
  try {
    events = await withAuth(acc, () => adapters[acc.provider].list(acc, calId, from, to));
  } catch (e) {
    throw isThrottle(e) ? notePause(k, e) : e;
  }
  endPause(k);
  const entry = { at: Date.now(), from: +from, to: +to, events, hash: createHash('sha1').update(JSON.stringify(events)).digest('hex') };
  // Das grosse Abgleich-Fenster nicht durch kleinere Abfragen ersetzen
  if (!hit || entry.to - entry.from >= hit.to - hit.from || Date.now() - hit.at >= TTL) cache.set(k, entry);
  return { ...entry, fresh: true };
}

/** Für wen die Termine eines Kontos sind, solange nichts anderes gewählt ist */
export const accountPeople = (acc: Pick<SyncAccount, 'memberId'>): string[] => (acc.memberId ? [acc.memberId] : []);

function toCalendarEvent(acc: SyncAccountPrivate, calId: string, e: RemoteEvent): CalendarEvent {
  const cal = acc.calendars.find((c) => c.id === calId);
  const id = `${acc.id}:${e.id}`;
  // Kennung der Serie für „Für wen?“ – „~“ trennt sie sicher von Termin-Kennungen
  const series = e.seriesId ? `${acc.id}:~${e.seriesId}` : undefined;
  return {
    id, title: e.title, start: e.start, end: e.end, allDay: e.allDay, location: e.location, notes: e.notes,
    ...(e.reminders?.length ? { reminders: e.reminders } : {}),
    // „Für wen?“ in Kompass gewählt (shared/eventPeople.ts), sonst die Person des Kontos
    ...chosenPeople(getDb().eventPeople, id, accountPeople(acc), series), ...(series ? { series } : {}), origin: 'remote', calendarId: calId,
    calendarName: cal && cal.name !== 'Hauptkalender' ? `${acc.email} · ${cal.name}` : acc.email,
    remote: { accountId: acc.id, calendarId: calId, eventId: e.id, seriesId: e.seriesId, href: e.href, etag: e.etag, recurring: e.recurring },
  };
}

/** Alle synchronisierten Termine im Zeitraum. Fehler eines Kontos blockieren die anderen nicht. */
export async function remoteEvents(from: Date, to: Date): Promise<CalendarEvent[]> {
  // Status je Konto erst nach allen Kalendern setzen: sonst wechselt ein Konto mit einem kaputten und einem guten
  // Kalender bei jedem Abruf zwischen „Fehler“ und „ok“ – und jede Änderung lädt alle Geräte neu.
  // „Ok“ nur nach echten Abrufen: ein Treffer im Zwischenspeicher sagt nichts über den Anbieter und darf einen
  // gerade vom Abgleich gemeldeten Fehler nicht wieder löschen.
  const out = await Promise.all(getDb().accounts.map(async (acc) => {
    let error: unknown = null;
    let allFresh = true;
    const lists = await Promise.all(acc.calendars.filter((c) => c.enabled).map(async (cal) => {
      try {
        const entry = await load(acc, cal.id, from, to);
        if (!entry.fresh) allFresh = false;
        return entry.events.filter((e) => Date.parse(e.end) >= +from && Date.parse(e.start) <= +to).map((e) => toCalendarEvent(acc, cal.id, e));
      } catch (e) {
        error ??= e;
        // Kurzer Aussetzer beim Anbieter: letzten guten Stand zeigen statt alle Termine (und ihre Erinnerungen)
        // verschwinden zu lassen – wie bei Kalender-Links; der Fehler steht trotzdem am Konto
        const old = cache.get(key(acc.id, cal.id));
        return old ? old.events.filter((x) => Date.parse(x.end) >= +from && Date.parse(x.start) <= +to).map((x) => toCalendarEvent(acc, cal.id, x)) : [];
      }
    }));
    if (error || (acc.lastError && allFresh)) setStatus(acc, error);
    return lists.flat();
  }));
  return out.flat();
}

/** Kalenderliste eines Kontos (neu) laden; Auswahl bleibt erhalten. */
export async function loadCalendars(acc: SyncAccountPrivate) {
  const fresh = await withAuth(acc, () => adapters[acc.provider].calendars(acc));
  const before = new Map(acc.calendars.map((c) => [c.id, c.enabled]));
  acc.calendars = fresh.map((c) => ({ ...c, enabled: before.get(c.id) ?? c.enabled }));
  if (!acc.calendars.some((c) => c.id === acc.defaultCalendarId && c.writable)) acc.defaultCalendarId = acc.calendars.find((c) => c.writable && c.enabled)?.id ?? null;
}

/** Alle 60 s abgleichen; bei Aenderungen (z. B. am Handy in Google eingetragen) alle Geraete benachrichtigen. */
export async function pollOnce(): Promise<boolean> {
  const { from, to } = windowNow();
  let changed = false;
  for (const acc of getDb().accounts) {
    let error: unknown = null;
    for (const cal of acc.calendars.filter((c) => c.enabled)) {
      const k = key(acc.id, cal.id);
      const before = pollHash.get(k);
      try {
        const entry = await load(acc, cal.id, from, to, true);
        pollHash.set(k, entry.hash);
        if (before !== undefined && before !== entry.hash) {
          changed = true;
          cache.set(k, entry); // ein größeres, älteres Fenster ist jetzt veraltet ⇒ beim nächsten Abruf neu laden
        }
      } catch (e) {
        error ??= e;
      }
    }
    setStatus(acc, error); // einmal je Konto (erster Fehler zählt), siehe remoteEvents
  }
  if (changed) notify('events');
  return changed;
}

export function startPolling(ms = 60_000) {
  const run = () => void pollOnce().catch((e) => console.warn('[sync]', e));
  setTimeout(run, 2_000);
  return setInterval(run, ms);
}
