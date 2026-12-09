// Termine und Kalender-Quellen (über shared/types.ts erreichbar).
import type { ErrorKind, RemoteRef } from './sync-types.ts';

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
  lastErrorKind: ErrorKind | null;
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
  /** Erinnerung je Termin (shared/eventReminders.ts): fehlt = wie im Login eingestellt, [] = keine, sonst Minuten vor Beginn */
  reminders?: number[];
  createdBy: string | null;
  updatedAt: string;
}
