import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, startOfDay } from 'date-fns';
import type { Settings, Todo, Topic } from '../shared/types';
import { api } from './api';
import { fetchWeather } from './lib/weather';
import { eventHidden } from './lib/undo';
import { useUndoKeys } from './useUndo';
import { findProblems } from '../shared/problems';

const MIN = 60_000;

/** Aktuelle Zeit; tickt in `ms`-Schritten (ausgerichtet). */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id: number;
    const tick = () => { setNow(new Date()); id = window.setTimeout(tick, ms - (Date.now() % ms) + 5); };
    id = window.setTimeout(tick, ms - (Date.now() % ms) + 5);
    const onVis = () => setNow(new Date());
    document.addEventListener('visibilitychange', onVis);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', onVis); };
  }, [ms]);
  return now;
}

export function useMedia(query: string) {
  const [m, setM] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const mq = matchMedia(query);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return m;
}

// users -> auch members: ein geaenderter Login aendert das „Eltern“-Kennzeichen der Personen
const AFFECTS: Record<Topic, string[]> = {
  settings: ['settings'], members: ['members', 'todos', 'events'], calendars: ['calendars', 'sync', 'events'],
  events: ['events'], todos: ['todos'], meals: ['meals'], users: ['users', 'auth', 'members'], timetables: ['timetables'],
};
/** Live-Verbindung: Aenderungen von anderen Geraeten (iPhone, App) erscheinen sofort. */
export function useLive() {
  const qc = useQueryClient();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let es: EventSource | null = null;
    let retry: number | undefined;
    const open = () => {
      es = new EventSource('/api/stream');
      es.addEventListener('hello', () => { setOnline(true); void qc.invalidateQueries(); });
      es.addEventListener('change', (e) => {
        for (const k of AFFECTS[(e as MessageEvent).data as Topic] ?? []) void qc.invalidateQueries({ queryKey: [k] });
      });
      es.onerror = () => {
        setOnline(false);
        es?.close();
        void qc.invalidateQueries({ queryKey: ['auth'] }); // evtl. abgemeldet
        retry = window.setTimeout(open, 5000);
      };
    };
    open();
    return () => { es?.close(); clearTimeout(retry); };
  }, [qc]);
  return online;
}

export const useSettings = () => useQuery({ queryKey: ['settings'], queryFn: api.settings });
export const useMembers = () => useQuery({ queryKey: ['members'], queryFn: api.members });
export const useCalendars = () => useQuery({ queryKey: ['calendars'], queryFn: api.calendars });
export const useSyncAccounts = () => useQuery({ queryKey: ['sync', 'accounts'], queryFn: api.syncAccounts });

/** Was klappt im Hintergrund nicht? (nur fuer Eltern – nur sie koennen es beheben) */
export function useProblems(enabled: boolean) {
  const cals = useQuery({ queryKey: ['calendars'], queryFn: api.calendars, enabled, refetchInterval: 10 * MIN });
  const accs = useQuery({ queryKey: ['sync', 'accounts'], queryFn: api.syncAccounts, enabled, refetchInterval: 10 * MIN });
  return useMemo(() => (enabled ? findProblems(cals.data ?? [], accs.data ?? []) : []), [enabled, cals.data, accs.data]);
}
export const useSyncStatus = () => useQuery({ queryKey: ['sync', 'status'], queryFn: api.syncStatus, staleTime: Infinity });
export const useStars = () => useQuery({ queryKey: ['stars'], queryFn: api.stars, refetchInterval: 10 * MIN });
export const useTimetables = () => useQuery({ queryKey: ['timetables'], queryFn: api.timetables });
/** Aufgaben – ohne die gerade geloeschten (noch rueckgaengig machbar) */
export function useTodos() {
  const q = useQuery({ queryKey: ['todos'], queryFn: api.todos, refetchInterval: 10 * MIN });
  const keys = useUndoKeys();
  const data = useMemo(() => (keys.size && q.data ? q.data.filter((t) => !keys.has(`todo:${t.id}`)) : q.data), [q.data, keys]);
  return { ...q, data };
}

export function useEvents(from: Date, to: Date) {
  const f = startOfDay(from);
  const t = startOfDay(addDays(to, 1));
  const q = useQuery({
    queryKey: ['events', f.getTime(), t.getTime()],
    queryFn: () => api.events(f, t),
    refetchInterval: 5 * MIN,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  // gerade geloeschte Termine (noch rueckgaengig machbar) ausblenden
  const keys = useUndoKeys();
  const data = useMemo(() => (keys.size && q.data ? q.data.filter((e) => !eventHidden(e, keys)) : q.data), [q.data, keys]);
  return { ...q, data };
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

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.saveSettings, onSuccess: (s: Settings) => qc.setQueryData(['settings'], s) });
}

/** Aufgaben-Mutationen mit sofortiger (optimistischer) Anzeige – wichtig fuers Touch-Gefuehl. */
export function useTodoMutations() {
  const qc = useQueryClient();
  const key = ['todos'];
  const optimistic = async (fn: (old: Todo[]) => Todo[]) => {
    await qc.cancelQueries({ queryKey: key });
    const prev = qc.getQueryData<Todo[]>(key);
    qc.setQueryData<Todo[]>(key, (old) => fn(old ?? []));
    return { prev };
  };
  const rollback = (_e: unknown, _v: unknown, ctx?: { prev?: Todo[] }) => ctx?.prev && qc.setQueryData(key, ctx.prev);
  const settle = () => Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ['stars'] })]);
  const toggle = useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => api.updateTodo(id, { done }),
    onMutate: ({ id, done }) => optimistic((o) => o.map((t) => (t.id === id ? { ...t, done, doneAt: done ? new Date().toISOString() : null } : t))),
    onError: rollback, onSettled: settle,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteTodo(id),
    onMutate: (id) => optimistic((o) => o.filter((t) => t.id !== id)),
    onError: rollback, onSettled: settle,
  });
  const add = useMutation({ mutationFn: api.addTodo, onSettled: settle });
  const update = useMutation({
    mutationFn: ({ id, p }: { id: string; p: Partial<Todo> }) => api.updateTodo(id, p),
    onMutate: ({ id, p }) => optimistic((o) => o.map((t) => (t.id === id ? { ...t, ...p } : t))),
    onError: rollback, onSettled: settle,
  });
  return { toggle, remove, add, update };
}
