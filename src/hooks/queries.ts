// Daten vom Server (React Query): Einstellungen, Personen, Termine, Aufgaben, Wetter …
import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { addDays, startOfDay } from 'date-fns';
import { backupProblem, findProblems } from '../../shared/problems';
import { sleepProblems } from '../../shared/sleep';
import { deliveryProblems, holidayProblem } from '../../shared/health';
import type { CalendarEvent, Todo } from '../../shared/types';
import { api, ApiError } from '../api';
import { familyApi } from '../apiFamily';
import { coveredEvents, keepFromCache, loadedRanges } from '../lib/eventCache';
import { eventHidden } from '../lib/undo';
import { fetchWeather } from '../lib/weather';
import { useUndoKeys } from '../useUndo';
import { useNow } from './time';

const MIN = 60_000;

export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: api.settings });
export const useMembers = () => useQuery({ queryKey: ['members'], queryFn: api.members });
export const useCalendars = () => useQuery({ queryKey: ['calendars'], queryFn: api.calendars });
export const useSyncAccounts = () => useQuery({ queryKey: ['sync', 'accounts'], queryFn: api.syncAccounts });

/** Was klappt im Hintergrund nicht? (nur fuer Eltern – nur sie koennen es beheben) */
export function useProblems(enabled: boolean, admin = false) {
  const cals = useQuery({ queryKey: ['calendars'], queryFn: api.calendars, enabled, refetchInterval: 10 * MIN });
  const accs = useQuery({ queryKey: ['sync', 'accounts'], queryFn: api.syncAccounts, enabled, refetchInterval: 10 * MIN });
  // Sicherung: nur Admins (nur sie kommen an den Mac bzw. die .env)
  const backup = useBackupStatus(enabled && admin);
  // Erinnerungen: verpasste (Rechner schlief), Zustellung scheitert (`failing`), Prüfung scheitert (`checkError`)
  const push = useQuery({ queryKey: ['push-health'], queryFn: api.pushHealth, enabled, refetchInterval: 10 * MIN });
  // Schulferien fehlen ⇒ Aufgaben „an Schultagen“ erschienen auch in den Ferien
  const hol = useQuery({ queryKey: ['holiday-health'], queryFn: familyApi.holidayHealth, enabled, refetchInterval: 30 * MIN });
  // Schonfristen (5 Min., 30 Min., 7 Tage) laufen ab, ohne dass sich die Antwort des Servers ändert: jede Minute neu
  // bewerten – sonst erschiene ein gleichbleibender Ausfall am dauerhaft offenen Wand-iPad nie
  const now = +useNow(MIN);
  return useMemo(() => {
    if (!enabled) return [];
    const b = backupProblem(backup.data, now), h = holidayProblem(hol.data, now);
    return [...(b ? [b] : []), ...deliveryProblems(push.data, now), ...sleepProblems(push.data, now), ...(h ? [h] : []), ...findProblems(cals.data ?? [], accs.data ?? [], now)];
  }, [enabled, cals.data, accs.data, backup.data, push.data, hol.data, now]);
}
export const useBackupStatus = (enabled = true) => useQuery({ queryKey: ['backup'], queryFn: api.backupStatus, enabled, refetchInterval: 30 * MIN });
export const useSyncStatus = () => useQuery({ queryKey: ['sync', 'status'], queryFn: api.syncStatus, staleTime: Infinity });
export const useStars = () => useQuery({ queryKey: ['stars'], queryFn: api.stars, refetchInterval: 10 * MIN });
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
    queryFn: () => api.events(new Date(f), new Date(t)).catch((e: unknown) => {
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
  return useQuery({ queryKey: key, queryFn: () => api.events(new Date(key[1]), new Date(key[2])), refetchInterval: 30 * MIN, staleTime: 30 * MIN });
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

export const useMeals = (from: string, to: string, enabled: boolean) =>
  useQuery({ queryKey: ['meals', from, to], queryFn: () => api.meals(from, to), enabled });
