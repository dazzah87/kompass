// Gemeinsame Schnittstelle aller Anbieter. Jeder Adapter uebersetzt nur – Cache, Tokens und Rechte liegen in service.ts.
import { createHash } from 'node:crypto';
import type { SyncAccountPrivate, SyncCalendar } from '../../shared/types.ts';
import type { EventWrite } from './ics.ts';
import { retryAfterMs } from './retryAfter.ts';

export type { EventWrite };

/** Ein Termin, wie ihn ein Anbieter liefert (Serien bereits in Vorkommen aufgeloest) */
export interface RemoteEvent {
  id: string;
  seriesId?: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  notes?: string;
  href?: string;
  etag?: string;
  recurring: boolean;
  /** Erinnerungen in Minuten vor Beginn (bisher nur Google), aufsteigend */
  reminders?: number[];
}

/** Termine eines Abrufs; problem = nicht alle kamen an (zu viele Seiten, fehlerhafte Einträge) – steht dann am Konto */
export type RemoteList = RemoteEvent[] & { problem?: string };
export const withProblem = (list: RemoteEvent[], problem: string | null | undefined): RemoteList =>
  problem ? Object.assign(list, { problem }) : list;

export type RemoteHandle = Pick<RemoteEvent, 'id' | 'seriesId' | 'href' | 'etag' | 'recurring' | 'start' | 'allDay'>;

export interface Adapter {
  calendars(acc: SyncAccountPrivate): Promise<SyncCalendar[]>;
  list(acc: SyncAccountPrivate, calendarId: string, from: Date, to: Date): Promise<RemoteList>;
  /** `writeId`: Schlüssel gegen Doppelanlage – derselbe Schlüssel zweimal ergibt nur einen Termin */
  create(acc: SyncAccountPrivate, calendarId: string, ev: EventWrite, writeId?: string): Promise<void>;
  /** Aendert genau dieses Vorkommen bzw. diesen Termin */
  update(acc: SyncAccountPrivate, calendarId: string, target: RemoteHandle, ev: EventWrite): Promise<void>;
  remove(acc: SyncAccountPrivate, calendarId: string, target: RemoteHandle, scope: 'one' | 'series'): Promise<void>;
}

export class SyncError extends Error {
  readonly status: number;
  readonly reconnect: boolean;
  /** Wartezeit, die der Anbieter per Retry-After verlangt (bei 429/503) */
  retryAfterMs?: number;
  constructor(message: string, status = 0, reconnect = false) {
    super(message);
    this.status = status;
    this.reconnect = reconnect;
  }
}

/** Zugangsschlüssel eines OAuth-Kontos (Google/Microsoft). Fehlt er (nie verbunden, Zugangsdaten nicht lesbar),
 *  meldet das Konto „neu verbinden“ – statt mit „undefined“ beim Anbieter anzuklopfen. */
export function accessToken(acc: SyncAccountPrivate): string {
  const t = acc.secret.accessToken;
  if (!t) throw new SyncError('Zugang abgelaufen – bitte Konto neu verbinden', 401, true);
  return t;
}

/** Netz-/Technikfehler (fetch: TypeError "fetch failed"; Node-Netzfehler tragen einen code: ENOTFOUND, ECONNRESET, …).
 *  Andere TypeErrors sind Programmfehler – die sollen sichtbar bleiben, nicht als „Anbieter nicht erreichbar“ verschwinden.
 *  Das gilt auch für Node-Fehler wie ERR_INVALID_URL (kaputte Adresse vom Anbieter) oder ERR_INVALID_ARG_TYPE. */
export const isNetworkError = (e: unknown) =>
  (e instanceof TypeError && e.message === 'fetch failed') ||
  (e instanceof Error && e.name === 'TimeoutError') ||
  (e instanceof Error && 'code' in e && !String(e.code).startsWith('ERR_INVALID'));

/** Fehler fuer Menschen: eigene Meldungen bleiben, Netz-/Technikfehler werden uebersetzt. „Neuer Versuch in 1 Minute“
 *  nur beim Abgleich (`polling`, der laeuft wirklich jede Minute) – nach einem Tipp (Verbinden, Neu laden) wiederholt nichts. */
export function errorText(e: unknown, polling = false): string {
  if (e instanceof Error && !isNetworkError(e)) return e.message;
  return polling
    ? 'Anbieter gerade nicht erreichbar – neuer Versuch in 1 Minute'
    : 'Anbieter gerade nicht erreichbar – bitte gleich noch einmal versuchen';
}

/** Stabile Kennung aus dem Schlüssel gegen Doppelanlage: nur 0–9 und a–f (passt zu Googles „base32hex“ und als iCal-UID) */
export const writeKey = (writeId: string) => createHash('sha256').update(writeId).digest('hex');

/** JSON-Aufruf an Google/Microsoft (feste, oeffentliche Hosts). Fehler werden verstaendlich uebersetzt. */
export async function api<T>(
  url: string,
  token: string,
  init: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? 'GET',
    signal: AbortSignal.timeout(15_000),
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: { message?: string } }).error?.message ?? `HTTP ${res.status}`;
    const err = new SyncError(
      res.status === 401 ? 'Anmeldung abgelaufen – bitte Konto neu verbinden' : msg,
      res.status,
      res.status === 401,
    );
    err.retryAfterMs = retryAfterMs(res.headers.get('retry-after'));
    throw err;
  }
  return data as T;
}
