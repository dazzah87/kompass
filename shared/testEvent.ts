// Nur für Tests: Termine aus losen Feldern bauen. CalendarEvent erzwingt je `origin` die passenden Zusatzfelder
// (local/remote) – Tests für Anzeige und Rechnen brauchen das nicht und setzen nur, was sie prüfen.
import type { CalendarEvent, EventOrigin, LocalEvent, RemoteRef } from './types.ts';

export type LooseEvent = Omit<CalendarEvent, 'origin' | 'local' | 'remote'> & {
  origin: EventOrigin;
  local?: LocalEvent;
  remote?: RemoteRef;
};

export const asEvent = (e: LooseEvent): CalendarEvent => e as CalendarEvent;
