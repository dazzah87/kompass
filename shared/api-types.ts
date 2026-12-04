// Antworten der REST-API, die keine eigenen Daten sind. Ueber shared/types.ts erreichbar.
import type { CalendarEvent, Meal, Todo, User } from './types.ts';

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
