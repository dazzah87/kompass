// Gemeinsame Typen fuer Server, Web-App und (spaeter) iOS-App. Eine Quelle der Wahrheit.

export type { CalView, Settings, ThemeName } from './settings.ts';
export { PASTELS } from './palette.ts';
export type * from './sync-types.ts';
export type * from './school-types.ts';
export type * from './api-types.ts';
export type * from './todo-types.ts';
import type { RemoteRef } from './sync-types.ts';

/** Pro Person koennen bis zu so viele Kalender-Konten (Gmail, Hotmail, …) verknuepft werden. */
export const MAX_CALENDARS_PER_MEMBER = 5;
/** Eigene Termine (inkl. Serien) insgesamt bzw. vom Wand-iPad ohne Eltern-PIN – jede Serie kostet bei jedem Laden Rechenzeit */
export const MAX_EVENTS = 3000;
export const MAX_WALL_EVENTS = 200;

/** admin = Superadmin, member = Elternteil, display = Wand-iPad (Kinder: abhaken, „Mein Tag“; Ändern und Einstellungen nur nach Eltern-PIN) */
export type Role = 'admin' | 'member' | 'display';

/** Person der Familie. Kann ein Login haben (User.memberId) oder nicht (z. B. Kinder). */
export interface Member {
  id: string;
  name: string;
  /** Hex-Farbe, idealerweise aus PASTELS */
  color: string;
  /** Symbol (Emoji); '' = keins gewählt ⇒ Anfangsbuchstabe auf der Personenfarbe */
  emoji: string;
  /** Version des Profilfotos (fuer Cache), null/fehlt = kein Foto, dann Emoji */
  photo?: string | null;
  /** Geburtsdatum YYYY-MM-DD (optional): Alter + Geburtstag jaehrlich im Kalender */
  birthday?: string | null;
  /** Urlaubstage im Jahr (Jahresanspruch, z. B. 30) – Urlaubsansicht zeigt, wie viele noch übrig sind. Fehlt = nicht verfolgt */
  vacationDays?: number;
  /** Verwandte (z. B. Großeltern, optional): zählt nie als Kind – kein „Mein Tag“, keine Sterne, kein Stundenplan, Termine nicht wie Kindertermine bei den Erinnerungen. Fehlt = nein */
  relative?: boolean;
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
export interface PushDevice { id: string; device: string; createdAt: string; lastOkAt: string | null; /** zuletzt nicht zugestellt, seit … (sonst null) */ failedSince?: string | null }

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
  /** Bei wem der Kalender eingeordnet ist (Einstellungen → Familie; null = „ganze Familie“), zählt zum Limit */
  memberId: string | null;
  /** Für wen die Termine sind; leer = ganze Familie. Die erste Person bestimmt die Farbe. */
  memberIds: string[];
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
  /** Nur bei Online-Terminen, die zu einer Serie gehören: Kennung der Serie für „Für wen?“ (shared/eventPeople.ts) */
  series?: string;
  /** „series“: „Für wen?“ gilt gerade für die ganze Serie (beim Öffnen so vorgewählt) */
  peopleScope?: 'series';
  /** Kalender-Abo: Link zum Termin im Original (iCal URL, nur https) – z. B. SpielerPlus zum Zu-/Absagen */
  link?: string;
  /** Erinnerungen aus dem Online-Kalender (bisher nur Google): Minuten vor Beginn, aufsteigend.
   *  Ganztags: vor Mitternacht des ersten Tages (900 = Vortag 09:00). */
  reminders?: number[];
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
  /** Urlaub: erscheint in der Urlaubsansicht (Jahresüberblick zum Planen) */
  vacation?: boolean;
  /** Vorfreude: erscheint im Countdown in „Mein Tag“ („noch 3-mal schlafen bis Oma kommt“) */
  countdown?: boolean;
  /** Schulfrei (nur ganztägig): Stundenplan und Aufgaben „an Schultagen“ setzen für die Personen des Termins aus */
  schoolFree?: boolean;
  createdBy: string | null;
  updatedAt: string;
}

/** Live-Aktualisierung: Server meldet, welcher Bereich sich geaendert hat */
export type Topic = 'settings' | 'members' | 'calendars' | 'events' | 'todos' | 'meals' | 'users' | 'timetables' | 'rewards' | 'contacts';
