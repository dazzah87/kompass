// Aenderungen: Einstellungen speichern, Aufgaben (optimistisch – sofort sichtbar, bei Fehler zurueck).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Settings, Todo } from '../../shared/types';
import { api } from '../api';

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: api.saveSettings, onSuccess: (s: Settings) => {
    qc.setQueryData(['settings'], s);
    void qc.invalidateQueries({ queryKey: ['events'] }); // Feiertage/Schulferien hängen an den Einstellungen
  } });
}

/** Aufgaben-Mutationen mit sofortiger (optimistischer) Anzeige – wichtig fuers Touch-Gefuehl. */
/** Anlegen-Ergebnis melden. Über das Promise statt `mutate(…, { onSuccess })`: das feuert nicht mehr, wenn das
 *  Fenster schon zu ist oder gleich der nächste Eintrag folgt – der Hinweis „steht schon drauf“ ginge verloren. */
export function reportAdd(p: Promise<{ title: string }>, toast: (t: { text: string }) => void) {
  void p.then((r) => { if ('duplicate' in r) toast({ text: `„${r.title}“ steht schon auf der Liste` }); },
    (e: unknown) => toast({ text: `Nicht gespeichert – ${e instanceof Error ? e.message : 'bitte erneut versuchen'}` }));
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
  const settle = () => Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: ['stars'] })]);
  const toggle = useMutation({
    // by: Aufgabe für alle in „Mein Tag“ abgehakt ⇒ dieses Kind bekommt den Stern
    mutationFn: ({ id, done, by }: { id: string; done: boolean; by?: string }) => api.updateTodo(id, by ? { done, by } : { done }),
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
