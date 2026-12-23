// Termine und Kalender-Quellen (über shared/types.ts erreichbar).
import type { ErrorKind, RemoteRef } from './sync-types.ts';
import type { RideInfo } from './rides.ts';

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

/** Gemeinsame Felder aller Termine; welche Zusatzfelder es gibt, legt `origin` fest (CalendarEvent) */
interface EventBase {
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
  calendarId: string | null;
  calendarName?: string;
  /** Nur bei Online-Terminen, die zu einer Serie gehören: Kennung der Serie für „Für wen?“ (shared/eventPeople.ts) */
  series?: string;
  /** „series“: „Für wen?“ gilt gerade für die ganze Serie (beim Öffnen so vorgewählt) */
  peopleScope?: 'series';
  /** „Wer fährt, wer holt ab?“ – nur, wenn eingetragen (shared/rides.ts) */
  ride?: RideInfo;
  /** Kalender-Abo: Link zum Termin im Original (iCal URL, nur https) – z. B. SpielerPlus zum Zu-/Absagen */
  link?: string;
  /** Erinnerungen aus dem Online-Kalender (bisher nur Google): Minuten vor Beginn, aufsteigend.
   *  Ganztags: vor Mitternacht des ersten Tages (900 = Vortag 09:00). */
  reminders?: number[];
  /** Vom Server erkannt: Reise eines Elternteils am Titel „Name in Ort“ (shared/tripTitle.ts); nie gespeichert */
  trip?: true;
}

/**
 * Was die App anzeigt. `origin` entscheidet, was dabei ist (der Typ erzwingt es):
 * local = im Dashboard angelegt, mit dem gespeicherten Termin `local` (bei Serien die ganze Serie);
 * remote = Google/Microsoft/iCloud verbunden, mit Verweis `remote` zum Bearbeiten;
 * feed = Kalender-Link (nur lesen), demo, holiday (Feiertage/Ferien), birthday – ohne beides.
 */
export type CalendarEvent = EventBase &
  (
    | { origin: 'local'; local: LocalEvent; remote?: undefined }
    | { origin: 'remote'; remote: RemoteRef; local?: undefined }
    | { origin: Exclude<EventOrigin, 'local' | 'remote'>; local?: undefined; remote?: undefined }
  );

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
