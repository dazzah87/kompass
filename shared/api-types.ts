// Antworten und Eingaben der REST-API, die keine eigenen Daten sind. Ueber shared/types.ts erreichbar.
import type { CalendarEvent, LocalEvent, Settings, Timetable, Todo } from './types.ts';
import type { JobStatus } from './jobs.ts';
import type { FeatureUsage } from './featureUse.ts';
import type { StorageStatus } from './storage.ts';

/** Teil-Aenderung, auch fuer verschachtelte Objekte (z. B. Einstellungen) */
export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
/** PUT /settings: nur, was sich aendert */
export type SettingsPatch = DeepPartial<Settings>;
/** POST/PATCH /events (und Online-Kalender): was ein Termin enthaelt */
export type EventInput = Pick<LocalEvent, 'title' | 'start' | 'end' | 'allDay' | 'memberIds' | 'repeat' | 'repeatUntil'> & {
  location?: string;
  notes?: string;
  pauseInHolidays?: boolean;
  vacation?: boolean;
  countdown?: boolean;
  schoolFree?: boolean;
  /** Erinnerung je Termin: null = wie im Login eingestellt, [] = keine (shared/eventReminders.ts) */
  reminders?: number[] | null;
};
/** Meldung bei 409 – der Client hängt an, was ein zweites „Speichern“ bewirkt */
export const EVENT_CHANGED = 'Dieser Termin wurde inzwischen auf einem anderen Gerät geändert.';
/** PATCH /events/:id – `baseUpdatedAt`: Stand beim Öffnen; inzwischen woanders geändert ⇒ 409 statt still überschreiben */
export type EventPatch = Partial<EventInput> & { baseUpdatedAt?: string };
/** PUT /timetables/:memberId – `previousValidFrom`: beim Bearbeiten das bisherige „gilt ab“ (ersetzt den alten Plan) */
export type TimetableInput = Omit<Timetable, 'memberId'> & { previousValidFrom?: string | null };

export interface SessionInfo {
  id: string;
  kind: 'session' | 'token';
  name: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string | null;
  current: boolean;
}

/** Einstellungen → Verwaltung → Zustand: ein angemeldetes Gerät (ohne API-Schlüssel) mit seinem App-Stand */
export interface DeviceStatus {
  id: string;
  /** Anzeigename des Logins */
  user: string;
  role: 'admin' | 'member' | 'display';
  /** iPad, iPhone, Mac … (null = noch nicht gemeldet) */
  device: string | null;
  lastSeenAt: string;
  /** „0.3.0+7a15a02“ – null = hat seinen Stand noch nicht gemeldet (ältere App) */
  app: string | null;
  current: boolean;
  /** true = vom Home-Bildschirm als App geöffnet, false = im Browser, null = noch nicht gemeldet (seit dem Start) */
  installed: boolean | null;
  /** Erinnerungen (Push) auf diesem Gerät eingeschaltet */
  push: boolean;
}

/** GET /admin/status */
export interface SystemStatus {
  /** Letzte tägliche Sicherung in data/backups (null = noch keine) */
  localBackupAt: string | null;
  devices: DeviceStatus[];
  /** Hintergrundaufgaben: wann zuletzt geklappt (shared/jobs.ts) */
  jobs: JobStatus[];
  /** Nutzung der Bereiche, die sich selbst ausblenden (shared/featureUse.ts) */
  usage: FeatureUsage[];
  /** Größe der Datenbank und der Ablagen (shared/storage.ts) */
  storage: StorageStatus;
}

export interface FeedTestResult {
  ok: boolean;
  events?: number;
  error?: string;
}

export interface SearchResult {
  events: CalendarEvent[];
  todos: Todo[];
}
