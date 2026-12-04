// Gemeinsame Typen fuer Server, Web-App und (spaeter) iOS-App. Eine Quelle der Wahrheit.

export type { CalView, Settings, ThemeName } from './settings.ts';
export { PASTELS } from './palette.ts';
export type * from './sync-types.ts';
export type * from './school-types.ts';
export type * from './api-types.ts';
import type { RemoteRef } from './sync-types.ts';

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
  /** Geburtsdatum YYYY-MM-DD (optional): Alter + Geburtstag jaehrlich im Kalender */
  birthday?: string | null;
  /** Nur in API-Antworten (nicht gespeichert): Person hat einen Eltern-Login (Superadmin/Eltern) */
  parent?: boolean;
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
  /** Erinnerungen per Push (gelten fuer alle Geraete dieser Person, die sie eingeschaltet haben) */
  reminders: ReminderPrefs;
}

/** lead = Minuten vor Beginn (0 = zum Beginn) · mine = eigene + Familien-Termine, all = alle */
export interface ReminderPrefs {
  lead: number;
  scope: 'mine' | 'all';
  /** Sonntags Vorschau auf die Woche … */
  weekly: boolean;
  /** … um diese Uhrzeit (HH:MM) */
  weeklyAt: string;
}

/** Ein Geraet, das Erinnerungen bekommt (ohne Schluessel/Adresse – die bleiben auf dem Server) */
export interface PushDevice { id: string; device: string; createdAt: string; lastOkAt: string | null }

/** Nur serverseitig */
export interface UserPrivate extends User {
  passwordHash: string;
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

export type EventOrigin = 'local' | 'feed' | 'demo' | 'remote' | 'holiday' | 'birthday';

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
  /** Serie faellt in den Schulferien aus (z. B. Training, AG) – nach den eingestellten Bundeslaendern */
  pauseInHolidays?: boolean;
  createdBy: string | null;
  updatedAt: string;
}

export type TodoList = 'chores' | 'todo' | 'shopping';
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly';

export interface Todo {
  id: string;
  title: string;
  list: TodoList;
  memberId: string | null;
  done: boolean;
  doneAt: string | null;
  repeat: Repeat;
  /** Erinnerung per Push (nur solange offen); null = keine */
  remind: TodoRemind | null;
  createdAt: string;
  createdBy: string | null;
}

/** Uhrzeit HH:MM; dazu je nach Rhythmus: einmalig = Datum, wöchentlich = Wochentag (1 = Mo), monatlich = Tag im Monat */
export interface TodoRemind { time: string; date?: string; weekday?: number; monthDay?: number }

export type MealSlot = 'breakfast' | 'lunch' | 'dinner';

export interface Meal {
  /** YYYY-MM-DD */
  date: string;
  slot: MealSlot;
  title: string;
  note?: string;
}

/** Live-Aktualisierung: Server meldet, welcher Bereich sich geaendert hat */
export type Topic = 'settings' | 'members' | 'calendars' | 'events' | 'todos' | 'meals' | 'users' | 'timetables';
