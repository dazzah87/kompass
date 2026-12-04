// Gemeinsame Schnittstelle aller Anbieter. Jeder Adapter uebersetzt nur – Cache, Tokens und Rechte liegen in service.ts.
import type { SyncAccountPrivate, SyncCalendar } from '../../shared/types.ts';
import type { EventWrite } from './ics.ts';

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
}

export type RemoteHandle = Pick<RemoteEvent, 'id' | 'seriesId' | 'href' | 'etag' | 'recurring' | 'start' | 'allDay'>;

export interface Adapter {
  calendars(acc: SyncAccountPrivate): Promise<SyncCalendar[]>;
  list(acc: SyncAccountPrivate, calendarId: string, from: Date, to: Date): Promise<RemoteEvent[]>;
  create(acc: SyncAccountPrivate, calendarId: string, ev: EventWrite): Promise<void>;
  /** Aendert genau dieses Vorkommen bzw. diesen Termin */
  update(acc: SyncAccountPrivate, calendarId: string, target: RemoteHandle, ev: EventWrite): Promise<void>;
  remove(acc: SyncAccountPrivate, calendarId: string, target: RemoteHandle, scope: 'one' | 'series'): Promise<void>;
}

export class SyncError extends Error {
  readonly status: number;
  readonly reconnect: boolean;
  constructor(message: string, status = 0, reconnect = false) {
    super(message);
    this.status = status;
    this.reconnect = reconnect;
  }
}

/** Fehler fuer Menschen: eigene Meldungen bleiben, Netz-/Technikfehler werden uebersetzt. */
export function errorText(e: unknown): string {
  // fetch: TypeError "fetch failed"; Node-Netzfehler tragen einen code (ENOTFOUND, ECONNRESET, …)
  const network = e instanceof TypeError || (e instanceof Error && 'code' in e) || (e instanceof Error && e.name === 'TimeoutError');
  if (e instanceof Error && !network) return e.message;
  return 'Anbieter gerade nicht erreichbar – neuer Versuch in 1 Minute';
}

/** JSON-Aufruf an Google/Microsoft (feste, oeffentliche Hosts). Fehler werden verstaendlich uebersetzt. */
export async function api<T>(url: string, token: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  const res = await fetch(url, {
    method: init.method ?? 'GET',
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: { message?: string } }).error?.message ?? `HTTP ${res.status}`;
    throw new SyncError(res.status === 401 ? 'Anmeldung abgelaufen – bitte Konto neu verbinden' : msg, res.status, res.status === 401);
  }
  return data as T;
}
