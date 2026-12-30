// Aenderungen: Einstellungen speichern, Aufgaben (optimistisch – sofort sichtbar, bei Fehler zurueck).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Settings, SettingsPatch, Todo } from '../../shared/types';
import { peopleFields } from '../../shared/todos';
import { api } from '../api';

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    // Nacheinander statt gleichzeitig: jede Änderung baut auf der Antwort der vorigen auf. Hängt die neue Angabe vom alten
    // Stand ab (Reihenfolge der Leiste), eine Funktion übergeben – sonst gingen schnelle Tipps hintereinander verloren.
    scope: { id: 'settings' },
    mutationFn: async (p: SettingsPatch | ((now: Settings) => SettingsPatch)) =>
      api.saveSettings(typeof p === 'function' ? p(qc.getQueryData<Settings>(['settings']) ?? (await api.settings())) : p),
    onSuccess: (s: Settings) => {
      qc.setQueryData(['settings'], s);
      void qc.invalidateQueries({ queryKey: ['events'] }); // Feiertage/Schulferien hängen an den Einstellungen
    },
  });
}

/** Änderung einer Aufgabe; `memberIds` = mehrere Personen (nur To-Do-Liste, der Server teilt sie auf) */
type TodoPatch = Partial<Todo> & { memberIds?: string[]; practise?: boolean };

/** Sofort-Anzeige wie am Server: memberIds wird zu memberId + alsoIds */
function patched(t: Todo, { memberIds, practise: _p, ...p }: TodoPatch): Todo {
  const n: Todo = { ...t, ...p };
  if (!memberIds || t.list !== 'todo') return n;
  delete n.alsoIds;
  return { ...n, ...peopleFields(memberIds, () => true) };
}

/** Aufgaben-Mutationen mit sofortiger (optimistischer) Anzeige – wichtig fuers Touch-Gefuehl. */
/** Anlegen-Ergebnis melden. Über das Promise statt `mutate(…, { onSuccess })`: das feuert nicht mehr, wenn das
 *  Fenster schon zu ist oder gleich der nächste Eintrag folgt – der Hinweis „steht schon drauf“ ginge verloren. */
export function reportAdd(p: Promise<{ title: string }>, toast: (t: { text: string }) => void) {
  void p.then(
    (r) => {
      if ('duplicate' in r) toast({ text: `„${r.title}“ steht schon auf der Liste` });
    },
    (e: unknown) => toast({ text: `Nicht gespeichert – ${e instanceof Error ? e.message : 'bitte erneut versuchen'}` }),
  );
}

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
  // Mehrere Änderungen gleichzeitig (ganze Routine abhaken): nur diese eine Aufgabe zurücksetzen – die ganze Liste von vorhin
  // enthielte die Haken der anderen, auch wenn die ebenfalls scheitern
  const rollbackOne = (_e: unknown, { id }: { id: string }, ctx?: { prev?: Todo[] }) => {
    const before = ctx?.prev?.find((t) => t.id === id);
    if (before) qc.setQueryData<Todo[]>(key, (now) => now?.map((t) => (t.id === id ? before : t)));
  };
  const settle = () => Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ['stars'] })]);
  const toggle = useMutation({
    // by: Aufgabe für alle in „Mein Tag“ abgehakt ⇒ dieses Kind bekommt den Stern
    mutationFn: ({ id, done, by }: { id: string; done: boolean; by?: string }) => api.updateTodo(id, by ? { done, by } : { done }),
    onMutate: ({ id, done }) =>
      optimistic((o) => o.map((t) => (t.id === id ? { ...t, done, doneAt: done ? new Date().toISOString() : null } : t))),
    onError: rollbackOne,
    onSettled: settle,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteTodo(id),
    onMutate: (id) => optimistic((o) => o.filter((t) => t.id !== id)),
    onError: rollback,
    onSettled: settle,
  });
  const add = useMutation({ mutationFn: (t: Parameters<typeof api.addTodo>[0]) => api.addTodo(t), onSettled: settle });
  const update = useMutation({
    mutationFn: ({ id, p }: { id: string; p: TodoPatch }) => api.updateTodo(id, p),
    onMutate: ({ id, p }) => optimistic((o) => o.map((t) => (t.id === id ? patched(t, p) : t))),
    onError: rollbackOne,
    onSettled: settle,
  });
  return { toggle, remove, add, update };
}

/** Gefeierte Stufe merken: sofort hier, dann am Server für alle Geräte. Scheitert es, meldet das der gemeinsame Hinweis unten. */
export function useRankSeen() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, index }: { memberId: string; index: number }) => api.rankSeen(memberId, index),
    onMutate: ({ memberId, index }) => {
      qc.setQueryData<Record<string, { seen: number }>>(['stars'], (o) => o && { ...o, [memberId]: { ...o[memberId], seen: index } });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['stars'] }),
  });
}
