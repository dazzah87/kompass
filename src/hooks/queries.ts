// Daten vom Server (React Query): Einstellungen, Personen, Termine, Aufgaben, Wetter …
import { useCallback, useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { addDays, startOfDay } from 'date-fns';
import { backupProblem, findProblems } from '../../shared/problems';
import type { CalendarEvent, Todo } from '../../shared/types';
import { api } from '../api';
import { eventHidden } from '../lib/undo';
import { fetchWeather } from '../lib/weather';
import { useUndoKeys } from '../useUndo';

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
  return useMemo(() => {
    if (!enabled) return [];
    const b = backupProblem(backup.data);
    return [...(b ? [b] : []), ...findProblems(cals.data ?? [], accs.data ?? [])];
  }, [enabled, cals.data, accs.data, backup.data]);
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

export function useEvents(from: Date, to: Date, enabled = true) {
  const f = startOfDay(from);
  const t = startOfDay(addDays(to, 1));
  // gerade geloeschte Termine (noch rueckgaengig machbar) ausblenden
  const keys = useUndoKeys();
  const select = useCallback((d: CalendarEvent[]) => (keys.size ? d.filter((e) => !eventHidden(e, keys)) : d), [keys]);
  return useQuery({
    queryKey: ['events', f.getTime(), t.getTime()],
    queryFn: () => api.events(f, t),
    refetchInterval: 5 * MIN,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    select,
    enabled: enabled && !Number.isNaN(+f) && !Number.isNaN(+t),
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

export const useMeals = (from: string, to: string, enabled: boolean) =>
  useQuery({ queryKey: ['meals', from, to], queryFn: () => api.meals(from, to), enabled });
