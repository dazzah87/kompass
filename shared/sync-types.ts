// Typen fuer den Zwei-Wege-Sync (Google, Microsoft, iCloud/CalDAV). Ueber shared/types.ts erreichbar.

export type SyncProvider = 'google' | 'microsoft' | 'caldav';

/** Grund der letzten Störung, beim Fehler auf dem Server festgehalten (server/errorKind.ts) – Hinweise lesen ihn,
 *  statt ihn aus dem Text zu erraten: reconnect = neu anmelden, denied = 401/403, notFound = 404, network = nicht erreichbar */
export type ErrorKind = 'reconnect' | 'denied' | 'notFound' | 'network' | 'other';

export interface SyncCalendar {
  id: string;
  name: string;
  /** Im Dashboard anzeigen */
  enabled: boolean;
  /** Darf beschrieben werden (eigener Kalender, nicht z. B. Feiertage) */
  writable: boolean;
}

/** Verbundenes Konto einer Person (zaehlt zu den max. 5 Kalender-Konten) */
export interface SyncAccount {
  id: string;
  memberId: string | null;
  provider: SyncProvider;
  email: string;
  /** Nur CalDAV: Server, z. B. https://caldav.icloud.com */
  serverUrl?: string;
  calendars: SyncCalendar[];
  /** Hierhin werden neue Termine geschrieben */
  defaultCalendarId: string | null;
  lastSync: string | null;
  lastError: string | null;
  lastErrorKind: ErrorKind | null;
}

/** Nur serverseitig: Zugangsdaten. Verlassen den Server nie. */
export interface SyncAccountPrivate extends SyncAccount {
  secret: { accessToken?: string; refreshToken?: string; expiresAt?: number; password?: string };
}

/** Wohin ein neuer Termin geschrieben wird */
export interface WriteTarget {
  accountId: string;
  calendarId: string;
}

/** Verweis auf einen synchronisierten Termin */
export interface RemoteRef extends WriteTarget {
  eventId: string;
  /** Serie, zu der dieses Vorkommen gehoert */
  seriesId?: string;
  /** CalDAV: Ressource + Version */
  href?: string;
  etag?: string;
  recurring: boolean;
}

export interface SyncStatus {
  /** Ist der Zugang beim Server eingerichtet (Client-ID/Secret)? */
  google: boolean;
  microsoft: boolean;
  /** Diese Adressen muessen bei Google/Microsoft als Redirect-URI eingetragen sein */
  redirect: { google: string; microsoft: string };
}
