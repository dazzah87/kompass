// Daten vom Server (React Query): Einstellungen, Personen, Termine, Aufgaben, Wetter …
import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { addDays, startOfDay } from 'date-fns';
import type { Problem } from '../../shared/problems';
import type { CalendarEvent, Todo } from '../../shared/types';
import { api, ApiError } from '../api';
import { coveredEvents, keepFromCache, loadedRanges } from '../lib/eventCache';
import { eventHidden } from '../lib/undo';
import { fetchWeather } from '../lib/weather';
import { useUndoKeys } from '../useUndo';

const MIN = 60_000;

export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: api.settings });
export const useMembers = () => useQuery({ queryKey: ['members'], queryFn: api.members });
export const useCalendars = () => useQuery({ queryKey: ['calendars'], queryFn: api.calendars });
export const useSyncAccounts = () => useQuery({ queryKey: ['sync', 'accounts'], queryFn: api.syncAccounts });

/** Was klappt im Hintergrund nicht? (nur fuer Eltern – nur sie koennen es beheben) */
/** Hinweise am Zahnrad – fertig vom Server (server/problems.ts, Sicherung nur für Admins). Jede Minute neu: Schonfristen
 *  (5 Min., 30 Min., 7 Tage) laufen ab, ohne dass sich etwas ändert – sonst erschiene ein gleichbleibender Ausfall am
 *  dauerhaft offenen Gerät nie. Wechsel (Kalender, Einstellungen) kommen sofort über die Live-Verbindung. */
export function useProblems(enabled: boolean): Problem[] {
  const q = useQuery({ queryKey: ['problems'], queryFn: api.problems, enabled, refetchInterval: MIN });
  return enabled ? (q.data ?? NONE) : NONE;
}
const NONE: Problem[] = [];
export const useBackupStatus = (enabled = true) =>
  useQuery({ queryKey: ['backup'], queryFn: api.backupStatus, enabled, refetchInterval: 30 * MIN });
export const useSyncStatus = () => useQuery({ queryKey: ['sync', 'status'], queryFn: api.syncStatus, staleTime: Infinity });
export const useStars = () => useQuery({ queryKey: ['stars'], queryFn: api.stars, refetchInterval: 10 * MIN });
/** Vorschläge „Sitzt schon?“ (nur Eltern) – unter ['stars'], lädt also mit den Sternen neu */
export const useSettled = () => useQuery({ queryKey: ['stars', 'settled'], queryFn: api.settled });
/** Startseite: Aufgaben und Stundenplan schon neben den Einstellungen her holen – sonst erscheinen die Kacheln leer und
 *  wachsen gleich danach (Termine liefert der Vorrat, `useEventsReserve`) */
export function useStartData(on: boolean) {
  const qc = useQueryClient();
  const [first] = useState(on);
  useEffect(() => {
    if (!first) return;
    void qc.prefetchQuery({ queryKey: ['todos'], queryFn: api.todos });
    void qc.prefetchQuery({ queryKey: ['timetables'], queryFn: api.timetables });
  }, [qc, first]);
}
export const useTimetables = () => useQuery({ queryKey: ['timetables'], queryFn: api.timetables });
/** Aufgaben – ohne die gerade geloeschten (noch rueckgaengig machbar). Gefiltert per `select`:
 *  so bleibt die Abfrage dieselbe und es wird nur neu gezeichnet, wenn sich das Ergebnis aendert. */
export function useTodos() {
  const keys = useUndoKeys();
  const select = useCallback((d: Todo[]) => (keys.size ? d.filter((t) => !keys.has(`todo:${t.id}`)) : d), [keys]);
  return useQuery({ queryKey: ['todos'], queryFn: api.todos, refetchInterval: 10 * MIN, select });
}

/** Abfrage-Schlüssel für Termine von `from` bis einschließlich `to` (ganze Tage) */
export const eventsKey = (from: Date, to: Date) => ['events', startOfDay(from).getTime(), startOfDay(addDays(to, 1)).getTime()] as const;

/** Schon geladene Termin-Zeiträume, die [f, t) lückenlos abdecken (src/lib/eventCache.ts) – sonst undefined */
const fromCache = (qc: QueryClient, f: number, t: number) => coveredEvents(loadedRanges(qc), f, t);

export function useEvents(from: Date, to: Date, enabled = true) {
  const qc = useQueryClient();
  const key = eventsKey(from, to);
  const [, f, t] = key;
  // gerade geloeschte Termine (noch rueckgaengig machbar) ausblenden
  const keys = useUndoKeys();
  const select = useCallback((d: CalendarEvent[]) => (keys.size ? d.filter((e) => !eventHidden(e, keys)) : d), [keys]);
  return useQuery({
    queryKey: key,
    // Kompass-Rechner nicht erreichbar (keine Antwort, kein Fehlertext): aus schon Geladenem, wenn es den Zeitraum
    // abdeckt – mit seinem echten Alter (src/lib/eventCache.ts), damit der alte Stand nicht als frisch gilt
    queryFn: () =>
      api.events(new Date(f), new Date(t)).catch((e: unknown) => {
        if (!(e instanceof ApiError)) keepFromCache(qc, key);
        throw e;
      }),
    refetchInterval: 5 * MIN,
    staleTime: 30_000,
    // beim Blättern: sofort aus Geladenem (z. B. Woche im Monat), sonst wie bisher die vorige Ansicht stehen lassen
    placeholderData: (prev) => fromCache(qc, f, t) ?? prev,
    select,
    enabled: enabled && !Number.isNaN(f) && !Number.isNaN(t),
  });
}

/** Vorrat für den Ausfall: Termine von vor einer Woche bis in zwei Monaten (alle 30 Min. neu) – Blättern geht dann auch offline */
export function useEventsReserve() {
  const today = new Date();
  const key = eventsKey(addDays(today, -7), addDays(today, 62));
  return useQuery({
    queryKey: key,
    queryFn: () => api.events(new Date(key[1]), new Date(key[2])),
    refetchInterval: 30 * MIN,
    staleTime: 30 * MIN,
  });
}

export function useWeather(lat?: number, lon?: number, unit: 'c' | 'f' = 'c') {
  return useQuery({
    queryKey: ['weather', lat, lon, unit],
    queryFn: () => fetchWeather(lat!, lon!, unit),
    enabled: lat !== undefined && lon !== undefined,
    refetchInterval: 15 * MIN,
    staleTime: 10 * MIN,
    retry: 2,
  });
}
