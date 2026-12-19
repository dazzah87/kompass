import { describe, expect, it, vi } from 'vitest';
import { createUndoQueue, eventHidden, eventKeys } from './undo';

function fakeTimers() {
  let next = 1;
  const t = new Map<number, () => void>();
  return {
    timers: {
      set: (f: () => void) => {
        t.set(next, f);
        return next++;
      },
      clear: (id: number) => void t.delete(id),
    },
    fire: () => [...t.values()].forEach((f) => f()),
    count: () => t.size,
  };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createUndoQueue', () => {
  it('fuehrt erst nach Ablauf aus; bis dahin ausgeblendet', async () => {
    const ft = fakeTimers();
    const q = createUndoQueue(ft.timers);
    const commit = vi.fn();
    q.defer('a', commit);
    expect(q.isPending('a')).toBe(true);
    expect(q.keys().has('a')).toBe(true);
    expect(commit).not.toHaveBeenCalled();
    ft.fire();
    await tick();
    expect(commit).toHaveBeenCalledTimes(1);
    expect(q.isPending('a')).toBe(false);
  });

  it('bleibt ausgeblendet, bis die Anfrage fertig ist (kein kurzes Wiederauftauchen)', async () => {
    const ft = fakeTimers();
    const q = createUndoQueue(ft.timers);
    let finish!: () => void;
    q.defer(
      'a',
      () =>
        new Promise<void>((r) => {
          finish = r;
        }),
    );
    ft.fire();
    await tick();
    expect(q.isPending('a')).toBe(false);
    expect(q.keys().has('a')).toBe(true);
    finish();
    await tick();
    expect(q.keys().has('a')).toBe(false);
  });

  it('Rückgängig nach dem Ausführen (App kurz verlassen): Ersatz statt stiller Nichtreaktion', async () => {
    const q = createUndoQueue(fakeTimers().timers);
    const late = vi.fn();
    const undo = q.defer('a', vi.fn(), late);
    q.flush();
    undo();
    expect(late).toHaveBeenCalledTimes(1);
    // derselbe Schlüssel neu gelöscht: altes Rückgängig darf das neue nicht abbrechen
    const late2 = vi.fn();
    const old = q.defer('b', vi.fn(), late2);
    q.defer('b', vi.fn());
    old();
    expect(late2).toHaveBeenCalled();
    expect(q.isPending('b')).toBe(true);
  });

  it('Rückgängig verhindert die Ausführung', async () => {
    const ft = fakeTimers();
    const q = createUndoQueue(ft.timers);
    const commit = vi.fn();
    const undo = q.defer('a', commit);
    undo();
    undo(); // doppelt harmlos
    expect(ft.count()).toBe(0);
    q.flush();
    await tick();
    expect(commit).not.toHaveBeenCalled();
    expect(q.keys().size).toBe(0);
  });

  it('Seite verlassen: alles Ausstehende sofort ausführen', async () => {
    const q = createUndoQueue(fakeTimers().timers);
    const a = vi.fn();
    const b = vi.fn();
    q.defer('a', a);
    q.defer('b', b);
    q.flush();
    await tick();
    expect(a).toHaveBeenCalled();
    expect(b).toHaveBeenCalled();
  });

  it('gleicher Schlüssel erneut: der alte wird sofort ausgeführt, nicht vergessen', async () => {
    const q = createUndoQueue(fakeTimers().timers);
    const first = vi.fn();
    const second = vi.fn();
    q.defer('a', first);
    q.defer('a', second);
    await tick();
    expect(first).toHaveBeenCalled();
    expect(second).not.toHaveBeenCalled();
  });

  it('Fehler beim Ausführen bricht nichts', async () => {
    const q = createUndoQueue(fakeTimers().timers);
    q.defer('a', () => Promise.reject(new Error('offline')));
    q.defer('b', () => {
      throw new Error('kaputt');
    });
    expect(() => q.flush()).not.toThrow();
    await tick();
  });

  it('Fehler beim Ausführen werden gemeldet statt verschluckt', async () => {
    const q = createUndoQueue(fakeTimers().timers);
    const onError = vi.fn();
    q.defer('a', () => Promise.reject(new Error('offline')), undefined, onError);
    q.defer(
      'b',
      () => {
        throw new Error('kaputt');
      },
      undefined,
      onError,
    );
    q.defer('c', () => Promise.resolve(), undefined, onError);
    q.flush();
    await tick();
    expect(onError.mock.calls.map(([e]) => (e as Error).message).sort()).toEqual(['kaputt', 'offline']);
  });

  it('beim Verlassen startet die Anfrage noch im selben Moment (synchron)', () => {
    const q = createUndoQueue(fakeTimers().timers);
    const commit = vi.fn();
    q.defer('a', commit);
    q.flush();
    expect(commit).toHaveBeenCalled(); // ohne await
  });

  it('meldet Änderungen an Zuhörer', () => {
    const q = createUndoQueue(fakeTimers().timers);
    const l = vi.fn();
    const off = q.subscribe(l);
    q.defer('a', () => undefined);
    off();
    q.flush();
    expect(l).toHaveBeenCalledTimes(1);
  });
});

describe('eventHidden', () => {
  const occ = { id: 'loc1:2026-03-10', local: { id: 'loc1' } };
  it('ein Vorkommen oder die ganze Serie', () => {
    expect(eventHidden(occ, new Set([eventKeys(occ).one]))).toBe(true);
    expect(eventHidden({ id: 'loc1:2026-03-17', local: { id: 'loc1' } }, new Set([eventKeys(occ).one]))).toBe(false);
    expect(eventHidden({ id: 'loc1:2026-03-17', local: { id: 'loc1' } }, new Set([eventKeys(occ).series]))).toBe(true);
    expect(eventHidden({ id: 'r1', remote: { eventId: 'x', seriesId: 'S' } }, new Set(['evs:S']))).toBe(true);
    expect(eventHidden(occ, new Set())).toBe(false);
  });
});
