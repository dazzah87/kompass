// Sync-Dienst: Tokens, Cache, Abgleich alle 60 s, Lesen/Schreiben ueber die Adapter.
import { createHash } from 'node:crypto';
import type { CalendarEvent, SyncAccount, SyncAccountPrivate } from '../../shared/types.ts';
import { notify } from '../bus.ts';
import { getDb } from '../store.ts';
import { inRange, lastGood, markLoaded, noteStatus } from '../sourceStatus.ts';
import { startJob } from '../schedule.ts';
import { isNetworkError } from '../netError.ts';
import { errorText, SyncError, type Adapter, type RemoteEvent, type RemoteList } from './adapter.ts';
import { cleanText } from '../../shared/text.ts';
import { toCalendarEvent } from './toEvent.ts';
import { clearPause, endPause, isThrottle, notePause, pausedError } from './backoff.ts';
import { caldav } from './caldav.ts';
import { google } from './google.ts';
import { microsoft } from './microsoft.ts';
import { withAuth } from './auth.ts';
import { errorKind } from '../errorKind.ts';

export const adapters: Record<SyncAccount['provider'], Adapter> = { google, microsoft, caldav };
export const publicAccount = ({ secret: _s, ...a }: SyncAccountPrivate): SyncAccount => a;

const DAY = 86400_000;
const TTL = 60_000;
/** Abgleich-Fenster: eine Woche zurueck, acht voraus – deckt Woche/2 Wochen/Monat ab */
const windowNow = () => ({ from: new Date(Date.now() - 7 * DAY), to: new Date(Date.now() + 56 * DAY) });

interface Entry {
  at: number;
  from: number;
  to: number;
  hash: string;
  events: RemoteEvent[];
  problem?: string;
}
const cache = new Map<string, Entry>();
const key = (accId: string, calId: string) => `${accId}\n${calId}`;
/** Letzter Stand des Abgleich-Fensters je Kalender. Getrennt vom Zwischenspeicher: dort kann ein größeres Fenster liegen
 *  (z. B. ein Jahr für die Urlaubsansicht) – ein Vergleich damit meldete sonst jede Minute eine Schein-Änderung. */
const pollHash = new Map<string, string>();
/** Laufende Abrufe. Wird währenddessen gespeichert oder „neu laden“ gedrückt, ist ihre Antwort überholt: sie kann den Stand
 *  von vorher enthalten und darf den neuen nicht verdrängen (sonst fehlte ein eben eingetragener Termin bis zum nächsten Abgleich). */
const loading = new Set<{ accountId: string; outdated: boolean }>();
const outdate = (accountId?: string) => {
  for (const l of loading) if (!accountId || l.accountId === accountId) l.outdated = true;
};
export const clearCache = (accountId?: string) => {
  clearPause(accountId);
  outdate(accountId);
  for (const m of [cache, pollHash]) for (const k of m.keys()) if (!accountId || k.startsWith(`${accountId}\n`)) m.delete(k);
};

/** Beim nächsten Abruf neu laden, den alten Stand aber behalten: fällt der Anbieter gerade aus, zeigt remoteEvents ihn weiter */
export const markStale = (accountId: string) => {
  outdate(accountId);
  for (const [k, e] of cache) if (k.startsWith(`${accountId}\n`)) e.at = 0;
};

/** Ursprünglicher Netzfehler fürs Protokoll (Name, Text, Code – z. B. ECONNRESET oder CERT_HAS_EXPIRED) */
const original = (e: unknown) => {
  const err = e as Error & { code?: string; cause?: { code?: string } };
  return cleanText([err.name, err.message, err.code ?? err.cause?.code].filter(Boolean).join(' '), 200);
};

function setStatus(acc: SyncAccountPrivate, error: unknown) {
  const msg = error ? errorText(error, true) : null;
  const changed = acc.lastError !== msg || acc.lastErrorKind !== (error ? errorKind(error) : null);
  // nur bei Wechsel, sonst jede Minute dieselbe Zeile; bei übersetzten Netzfehlern auch das Original (sonst fehlt der Grund im Protokoll)
  if (changed && msg) console.warn(`[sync] ${acc.provider}: ${cleanText(msg, 300)}${isNetworkError(error) ? ` (${original(error)})` : ''}`);
  noteStatus(acc, msg, error ? errorKind(error) : null);
}

/** `fresh`: wirklich beim Anbieter abgefragt (nicht aus dem Zwischenspeicher) – nur das belegt, dass das Konto wieder geht */
async function load(acc: SyncAccountPrivate, calId: string, from: Date, to: Date, force = false): Promise<Entry & { fresh: boolean }> {
  const k = key(acc.id, calId);
  const hit = cache.get(k);
  if (!force && hit && Date.now() - hit.at < TTL && hit.from <= +from && hit.to >= +to) return { ...hit, fresh: false };
  // Anbieter bremst ⇒ bis zum Ende der Pause gar nicht fragen (remoteEvents zeigt dann den letzten Stand)
  const paused = pausedError(k);
  if (paused) throw paused;
  let events: RemoteList;
  const run = { accountId: acc.id, outdated: false };
  loading.add(run);
  try {
    events = await withAuth(acc, () => adapters[acc.provider].list(acc, calId, from, to));
  } catch (e) {
    throw isThrottle(e) ? notePause(k, e) : e;
  } finally {
    loading.delete(run);
  }
  endPause(k);
  const entry = {
    at: Date.now(),
    from: +from,
    to: +to,
    events: [...events],
    problem: events.problem,
    hash: createHash('sha1').update(JSON.stringify(events)).digest('hex'),
  };
  if (run.outdated) {
    if (!getDb().accounts.includes(acc)) return { ...entry, fresh: true }; // Konto inzwischen entfernt: nichts mehr ablegen
    if (!cache.has(k)) cache.set(k, { ...entry, at: 0 }); // Rückhalt, falls der Anbieter jetzt ausfällt – gilt nie als frisch
    return load(acc, calId, from, to, force);
  }
  // Das grosse Abgleich-Fenster nicht durch kleinere Abfragen ersetzen
  if (!hit || entry.to - entry.from >= hit.to - hit.from || Date.now() - hit.at >= TTL) cache.set(k, entry);
  return { ...entry, fresh: true };
}

/** Alle synchronisierten Termine im Zeitraum. Fehler eines Kontos blockieren die anderen nicht. */
export async function remoteEvents(from: Date, to: Date, missing?: string[]): Promise<CalendarEvent[]> {
  // Status je Konto erst nach allen Kalendern setzen: sonst wechselt ein Konto mit einem kaputten und einem guten
  // Kalender bei jedem Abruf zwischen „Fehler“ und „ok“ – und jede Änderung lädt alle Geräte neu.
  // „Ok“ nur nach echten Abrufen: ein Treffer im Zwischenspeicher sagt nichts über den Anbieter und darf einen
  // gerade vom Abgleich gemeldeten Fehler nicht wieder löschen.
  const out = await Promise.all(
    getDb().accounts.map(async (acc) => {
      let error: unknown = null;
      let problem: string | undefined;
      let allFresh = true;
      const lists = await Promise.all(
        acc.calendars
          .filter((c) => c.enabled)
          .map(async (cal) => {
            try {
              const entry = await load(acc, cal.id, from, to);
              markLoaded(key(acc.id, cal.id));
              if (!entry.fresh) allFresh = false;
              problem ??= entry.problem;
              return inRange(entry.events, from, to).map((e) => toCalendarEvent(acc, cal.id, e));
            } catch (e) {
              error ??= e;
              // Kurzer Aussetzer beim Anbieter: letzten guten Stand zeigen statt alle Termine (und ihre Erinnerungen)
              // verschwinden zu lassen – wie bei Kalender-Links; der Fehler steht trotzdem am Konto
              const old = cache.get(key(acc.id, cal.id));
              const span = old && { from: old.from, to: old.to };
              return lastGood(
                old && { events: old.events, span },
                from,
                to,
                `${acc.email} (${cal.name})`,
                missing,
                key(acc.id, cal.id),
              ).map((x) => toCalendarEvent(acc, cal.id, x));
            }
          }),
      );
      if (error || problem || (acc.lastError && allFresh)) setStatus(acc, error ?? (problem ? new SyncError(problem) : null));
      return lists.flat();
    }),
  );
  return out.flat();
}

/** Kalenderliste eines Kontos (neu) laden; Auswahl bleibt erhalten. */
export async function loadCalendars(acc: SyncAccountPrivate) {
  const fresh = await withAuth(acc, () => adapters[acc.provider].calendars(acc));
  const before = new Map(acc.calendars.map((c) => [c.id, c.enabled]));
  acc.calendars = fresh.map((c) => ({ ...c, enabled: before.get(c.id) ?? c.enabled }));
  if (!acc.calendars.some((c) => c.id === acc.defaultCalendarId && c.writable))
    acc.defaultCalendarId = acc.calendars.find((c) => c.writable && c.enabled)?.id ?? null;
}

let polling: Promise<boolean> | null = null;
/** Alle 60 s abgleichen; bei Aenderungen (z. B. am Handy in Google eingetragen) alle Geraete benachrichtigen.
 *  Läuft noch eine Runde (langsamer Anbieter, länger als 60 s), wartet der Aufruf auf diese statt eine zweite zu starten. */
export function pollOnce(): Promise<boolean> {
  return (polling ??= pollRound().finally(() => {
    polling = null;
  }));
}

async function pollRound(): Promise<boolean> {
  const { from, to } = windowNow();
  let changed = false;
  for (const acc of getDb().accounts) {
    let error: unknown = null;
    let problem: string | undefined;
    for (const cal of acc.calendars.filter((c) => c.enabled)) {
      const k = key(acc.id, cal.id);
      const before = pollHash.get(k);
      try {
        const entry = await load(acc, cal.id, from, to, true);
        markLoaded(k);
        pollHash.set(k, entry.hash);
        problem ??= entry.problem;
        if (before !== undefined && before !== entry.hash) {
          changed = true;
          cache.set(k, entry); // ein größeres, älteres Fenster ist jetzt veraltet ⇒ beim nächsten Abruf neu laden
        }
      } catch (e) {
        error ??= e;
      }
    }
    setStatus(acc, error ?? (problem ? new SyncError(problem) : null)); // einmal je Konto (erster Fehler zählt), siehe remoteEvents
  }
  if (changed) notify('events');
  return changed;
}

export function startPolling(ms = 60_000) {
  return startJob({ name: 'sync', every: ms, first: 2_000, run: pollOnce });
}
