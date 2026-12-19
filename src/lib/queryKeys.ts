import type { Topic } from '../../shared/types';

// Alle Wurzeln der React-Query-Schlüssel an einer Stelle. Live-Sync (src/hooks/live.ts → AFFECTS) und Tagwechsel laden
// über diese Namen neu – ein vertippter Schlüssel würde dort still nichts neu laden. src/lib/queryKeys.test.ts prüft,
// dass jeder Schlüssel im Code hier steht.
export const QUERY_ROOTS = [
  'admin',
  'auth',
  'backup',
  'calendars',
  'contacts',
  'cookidoo',
  'events',
  'geo',
  'health',
  'home',
  'members',
  'pin',
  'plex',
  'problems',
  'push-devices',
  'rewards',
  'search',
  'sessions',
  'settings',
  'stars',
  'sync',
  'timetables',
  'todos',
  'users',
  'weather',
] as const;

export type QueryRoot = (typeof QUERY_ROOTS)[number];

/** Live-Sync: welche Abfragen eine Änderung am Server neu lädt (src/hooks/live.ts). */
// users -> auch members: ein geaenderter Login aendert das „Eltern“-Kennzeichen der Personen
export const AFFECTS: Record<Topic, QueryRoot[]> = {
  settings: ['settings', 'events', 'pin', 'problems'],
  members: ['members', 'todos', 'events'],
  calendars: ['calendars', 'sync', 'events', 'problems'],
  events: ['events'],
  todos: ['todos', 'stars', 'cookidoo'],
  users: ['users', 'auth', 'members'],
  timetables: ['timetables'],
  rewards: ['rewards', 'stars'],
  contacts: ['contacts'],
};
