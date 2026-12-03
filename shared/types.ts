// Gemeinsame Typen fuer Server, Web-App und (spaeter) iOS-App. Eine Quelle der Wahrheit.

export type { CalView, Settings, ThemeName } from './settings';
export { PASTELS } from './palette';

/** Pro Person koennen bis zu so viele Kalender-Konten (Gmail, Hotmail, …) verknuepft werden. */
export const MAX_CALENDARS_PER_MEMBER = 5;

/** admin = Superadmin, member = Elternteil, display = Wand-iPad (kann Daten pflegen, aber keine Einstellungen) */
export type Role = 'admin' | 'member' | 'display';

/** Person der Familie. Kann ein Login haben (User.memberId) oder nicht (z. B. Kinder). */
export interface Member {
  id: string;
  name: string;
  /** Hex-Farbe, idealerweise aus PASTELS */
  color: string;
  emoji: string;
  /** Version des Profilfotos (fuer Cache), null/fehlt = kein Foto, dann Emoji */
  photo?: string | null;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  /** Optional: welches Familienmitglied ist diese Person (fuer "Meine Termine") */
  memberId: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  /** Einrichtungs-Assistent abgeschlossen */
  onboardedAt: string | null;
}

/** Nur serverseitig */
export interface UserPrivate extends User {
  passwordHash: string;
}

export interface SessionInfo {
  id: string;
  kind: 'session' | 'token';
  name: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string | null;
  current: boolean;
}

export type CalendarProvider = 'google' | 'outlook' | 'icloud' | 'ics' | 'demo';

export interface CalendarSource {
  id: string;
  name: string;
  /** Anzeige, z. B. die E-Mail-Adresse des Kontos */
  account: string;
  provider: CalendarProvider;
  memberId: string | null;
  enabled: boolean;
  lastSync: string | null;
  lastError: string | null;
}

/** Nur serverseitig: enthaelt die geheime Feed-URL. Verlaesst den Server nie. */
export interface CalendarSourcePrivate extends CalendarSource {
  url: string;
}

export type EventOrigin = 'local' | 'feed' | 'demo' | 'remote' | 'holiday';

export interface CalendarEvent {
  id: string;
  title: string;
  /** Ganztaegig: 'YYYY-MM-DD'. Sonst ISO-8601 UTC. */
  start: string;
  /** Ganztaegig: 'YYYY-MM-DD' (exklusiv, wie iCal). Sonst ISO-8601 UTC. */
  end: string;
  allDay: boolean;
  location?: string;
  notes?: string;
  /** Beteiligte Personen; leer = ganze Familie. Die erste bestimmt die Farbe. */
  memberIds: string[];
  /** local = im Dashboard angelegt (bearbeitbar), feed = aus Google/Outlook/iCloud (nur lesen) */
  origin: EventOrigin;
  calendarId: string | null;
  calendarName?: string;
  /** Nur bei eigenen Terminen: der gespeicherte Termin (bei Serien die ganze Serie) */
  local?: LocalEvent;
  /** Nur bei synchronisierten Terminen (Google/Microsoft/iCloud): Verweis zum Bearbeiten */
  remote?: RemoteRef;
}

// ---------- Zwei-Wege-Sync (Google, Microsoft, iCloud/CalDAV) ----------

export type SyncProvider = 'google' | 'microsoft' | 'caldav';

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
}

/** Nur serverseitig: Zugangsdaten. Verlassen den Server nie. */
export interface SyncAccountPrivate extends SyncAccount {
  secret: { accessToken?: string; refreshToken?: string; expiresAt?: number; password?: string };
}

/** Wohin ein neuer Termin geschrieben wird */
export interface WriteTarget { accountId: string; calendarId: string }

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

export type EventRepeat = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly';

/** Im Dashboard angelegter Termin (oder Serie). start/end beschreiben das ERSTE Vorkommen. */
export interface LocalEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  notes?: string;
  memberIds: string[];
  repeat: EventRepeat;
  /** Letzter Tag der Serie (YYYY-MM-DD, inklusive) oder null = unbegrenzt */
  repeatUntil: string | null;
  /** Ausgelassene Vorkommen (YYYY-MM-DD des jeweiligen Beginns) */
  skip: string[];
  createdBy: string | null;
  updatedAt: string;
}

export type TodoList = 'chores' | 'todo' | 'shopping';
export type Repeat = 'none' | 'daily' | 'weekly';

export interface Todo {
  id: string;
  title: string;
  list: TodoList;
  memberId: string | null;
  done: boolean;
  doneAt: string | null;
  repeat: Repeat;
  createdAt: string;
  createdBy: string | null;
}

export type MealSlot = 'breakfast' | 'lunch' | 'dinner';

export interface Meal {
  /** YYYY-MM-DD */
  date: string;
  slot: MealSlot;
  title: string;
  note?: string;
}

export interface AuthStatus {
  /** Noch kein Konto vorhanden -> Ersteinrichtung */
  setupRequired: boolean;
  user: User | null;
}

export interface FeedTestResult {
  ok: boolean;
  events?: number;
  error?: string;
}

export interface SearchResult {
  events: CalendarEvent[];
  todos: Todo[];
  meals: Meal[];
}

/** Live-Aktualisierung: Server meldet, welcher Bereich sich geaendert hat */
export type Topic = 'settings' | 'members' | 'calendars' | 'events' | 'todos' | 'meals' | 'users' | 'timetables';

// ---------- Stundenplan (manuell gepflegt) ----------

/** Eine Schulstunde: Beginn/Ende als HH:MM */
export interface Period { start: string; end: string }
export interface TimetableCell { subject: string; room?: string }
export interface Timetable {
  memberId: string;
  periods: Period[];
  /** Schluessel "<Wochentag 1-5>-<Stunde ab 0>", z. B. "1-0" = Montag, 1. Stunde */
  cells: Record<string, TimetableCell>;
}
