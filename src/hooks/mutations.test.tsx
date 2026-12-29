// @vitest-environment happy-dom
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Todo } from '../../shared/types';
import { api } from '../api';
import { familyApi } from '../apiFamily';
import { useFamilyMutation } from './family';
import { reportAdd, useRankSeen, useSaveSettings, useTodoMutations } from './mutations';

const todo = (id: string, p: Partial<Todo> = {}) => ({ id, title: id, list: 'todo', done: false, memberId: null, ...p }) as Todo;

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  qc.setQueryData(['todos'], [todo('a'), todo('b')]);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const todos = () => qc.getQueryData<Todo[]>(['todos'])!;
  return { qc, wrapper, todos };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('useTodoMutations', () => {
  it('Abhaken ist sofort sichtbar und springt bei einem Fehler zurück', async () => {
    const { wrapper, todos } = setup();
    let fail!: (e: Error) => void;
    vi.spyOn(api, 'updateTodo').mockReturnValue(new Promise((_, rej) => (fail = rej)) as never);
    const { result } = renderHook(() => useTodoMutations(), { wrapper });
    act(() => result.current.toggle.mutate({ id: 'a', done: true }));
    await waitFor(() => expect(todos()[0]!.done).toBe(true));
    expect(todos()[1]!.done).toBe(false); // Gegenprobe: nur die eine Aufgabe
    await act(async () => fail(new Error('weg')));
    await waitFor(() => expect(todos()[0]!.done).toBe(false));
  });

  it('mehrere auf einmal abgehakt und alle scheitern: keine bleibt fälschlich erledigt', async () => {
    const { wrapper, todos } = setup();
    vi.spyOn(api, 'updateTodo').mockRejectedValue(new Error('weg'));
    const { result } = renderHook(() => useTodoMutations(), { wrapper });
    await act(async () => {
      await Promise.allSettled(['a', 'b'].map((id) => result.current.toggle.mutateAsync({ id, done: true })));
    });
    expect(todos().map((t) => t.done)).toEqual([false, false]);
  });

  it('Löschen nimmt die Aufgabe sofort heraus; „für mich abgehakt“ schickt das Kind mit', async () => {
    const { wrapper, todos } = setup();
    vi.spyOn(api, 'deleteTodo').mockResolvedValue({ ok: true } as never);
    const upd = vi.spyOn(api, 'updateTodo').mockResolvedValue(todo('b') as never);
    const { result } = renderHook(() => useTodoMutations(), { wrapper });
    act(() => result.current.remove.mutate('a'));
    await waitFor(() => expect(todos().map((t) => t.id)).toEqual(['b']));
    act(() => result.current.toggle.mutate({ id: 'b', done: true, by: 'kind1' }));
    await waitFor(() => expect(upd).toHaveBeenCalledWith('b', { done: true, by: 'kind1' }));
  });

  it('Ändern mit mehreren Personen zeigt sofort Hauptperson und weitere', async () => {
    const { wrapper, todos } = setup();
    vi.spyOn(api, 'updateTodo').mockReturnValue(new Promise(() => {}) as never);
    const { result } = renderHook(() => useTodoMutations(), { wrapper });
    act(() => result.current.update.mutate({ id: 'a', p: { title: 'Neu', memberIds: ['m1', 'm2'] } }));
    await waitFor(() => expect(todos()[0]).toMatchObject({ title: 'Neu', memberId: 'm1', alsoIds: ['m2'] }));
  });
});

describe('useRankSeen', () => {
  const run = async (answer: Promise<unknown>) => {
    const onError = vi.fn();
    const qc = new QueryClient({ mutationCache: new MutationCache({ onError }), defaultOptions: { mutations: { retry: false } } });
    qc.setQueryData(['stars'], { kind1: { seen: 0, total: 10 }, kind2: { seen: 3, total: 40 } });
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    const send = vi.spyOn(api, 'rankSeen').mockReturnValue(answer as never);
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useRankSeen(), { wrapper });
    act(() => result.current.mutate({ memberId: 'kind1', index: 1 }));
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['stars'] }));
    expect(send).toHaveBeenCalledWith('kind1', 1);
    return { onError, stars: qc.getQueryData(['stars']) };
  };

  it('Fehler beim Merken der Stufe kommt beim gemeinsamen Hinweis an', async () => {
    const { onError } = await run(Promise.reject(new Error('weg')));
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('Gegenprobe: klappt es, kein Fehler; nur das eine Kind ändert sich', async () => {
    const { onError, stars } = await run(Promise.resolve({ ok: true }));
    expect(onError).not.toHaveBeenCalled();
    expect(stars).toEqual({ kind1: { seen: 1, total: 10 }, kind2: { seen: 3, total: 40 } });
  });
});

describe('weitere Änderungen', () => {
  it('Einstellungen speichern legt die Antwort ab und lädt Termine neu', async () => {
    const { qc, wrapper } = setup();
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    vi.spyOn(api, 'saveSettings').mockResolvedValue({ familyName: 'Nutzer' } as never);
    const { result } = renderHook(() => useSaveSettings(), { wrapper });
    await act(() => result.current.mutateAsync({} as never));
    expect(qc.getQueryData(['settings'])).toEqual({ familyName: 'Nutzer' });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['events'] });
  });

  it('Einstellungen: schnelle Änderungen hintereinander bauen aufeinander auf', async () => {
    const { qc, wrapper } = setup();
    qc.setQueryData(['settings'], { n: 0 });
    // Server antwortet erst später mit dem gespeicherten Stand
    const send = vi.spyOn(api, 'saveSettings').mockImplementation((p) => new Promise((done) => setTimeout(() => done(p as never), 5)));
    const { result } = renderHook(() => useSaveSettings(), { wrapper });
    const more = (now: unknown) => ({ n: (now as { n: number }).n + 1 }) as never;
    await act(() => Promise.all([1, 2, 3].map(() => result.current.mutateAsync(more))));
    expect(send.mock.calls.map(([p]) => p)).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
    expect(qc.getQueryData(['settings'])).toEqual({ n: 3 });
  });

  it('useFamilyMutation lädt danach die genannten Daten neu und trägt errorShown weiter', async () => {
    const { qc, wrapper } = setup();
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    const fn = vi.spyOn(familyApi, 'deleteContact').mockResolvedValue({ ok: true } as never);
    const { result } = renderHook(() => useFamilyMutation(familyApi.deleteContact, [['contacts']], true), { wrapper });
    await act(() => result.current.mutateAsync(['c1']));
    expect(fn).toHaveBeenCalledWith('c1');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['contacts'] });
    expect(qc.getMutationCache().getAll().at(-1)!.meta).toEqual({ errorShown: true });
  });

  it('reportAdd meldet Doppeltes und Fehler, sonst nichts', async () => {
    const toast = vi.fn();
    reportAdd(Promise.resolve({ title: 'Brot', duplicate: true } as never), toast);
    reportAdd(Promise.reject(new Error('Server weg')), toast);
    reportAdd(Promise.resolve({ title: 'Käse' }), toast);
    await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(2));
    expect(toast).toHaveBeenCalledWith({ text: '„Brot“ steht schon auf der Liste' });
    expect(toast).toHaveBeenCalledWith({ text: 'Nicht gespeichert – Server weg' });
  });
});
