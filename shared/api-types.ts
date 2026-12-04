// Antworten und Eingaben der REST-API, die keine eigenen Daten sind. Ueber shared/types.ts erreichbar.
import type { CalendarEvent, LocalEvent, Meal, Settings, Timetable, Todo, User } from './types.ts';

/** Teil-Aenderung, auch fuer verschachtelte Objekte (z. B. Einstellungen) */
export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };
/** PUT /settings: nur, was sich aendert */
export type SettingsPatch = DeepPartial<Settings>;
/** POST/PATCH /events (und Online-Kalender): was ein Termin enthaelt */
export type EventInput = Pick<LocalEvent, 'title' | 'start' | 'end' | 'allDay' | 'memberIds' | 'repeat' | 'repeatUntil'> & { location?: string; notes?: string; pauseInHolidays?: boolean };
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
