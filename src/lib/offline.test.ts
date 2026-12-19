// Datenschutz: Familiendaten bleiben nach dem Abmelden nicht auf dem Gerät (src/lib/offline.ts).
import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepOffline } from './offline';
import { MAX_AGE_MS, SNAPSHOT_KEY } from './snapshot';

const mem = new Map<string, string>();
const fakeStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};
const auth = (id: string | null) => ({ user: id ? { id, role: 'admin' } : null });
const saved = () => mem.get(SNAPSHOT_KEY);

beforeEach(() => {
  mem.clear();
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', fakeStorage);
  vi.stubGlobal('window', globalThis); // window.setTimeout = gefälschte Uhr
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Letzter Stand auf dem Gerät', () => {
  it('angemeldet: merkt Familiendaten gebündelt nach 2 s', () => {
    const qc = new QueryClient();
    keepOffline(qc);
    qc.setQueryData(['auth'], auth('u1'));
    qc.setQueryData(['members'], [{ id: 'm1', name: 'Nutzer 1' }]);
    expect(saved()).toBeUndefined();
    vi.advanceTimersByTime(2000);
    const snap = JSON.parse(saved()!);
    expect(snap.user).toBe('u1');
    expect(snap.entries.map((e: { key: string[] }) => e.key[0]).sort()).toEqual(['auth', 'members']);
  });

  it('Abmelden löscht sofort – auch vor Ablauf der 2-s-Wartezeit', () => {
    const qc = new QueryClient();
    keepOffline(qc);
    qc.setQueryData(['auth'], auth('u1'));
    vi.advanceTimersByTime(2000);
    expect(saved()).toBeDefined();
    qc.setQueryData(['todos'], [{ id: 't1' }]); // Speichern steht an …
    qc.setQueryData(['auth'], auth(null)); // … dann abgemeldet
    expect(saved()).toBeUndefined();
    vi.advanceTimersByTime(5000);
    expect(saved()).toBeUndefined(); // der wartende Speicher-Lauf schreibt nichts zurück
  });

  it('ohne Login wird nie etwas gemerkt', () => {
    const qc = new QueryClient();
    keepOffline(qc);
    qc.setQueryData(['members'], [{ id: 'm1' }]);
    vi.advanceTimersByTime(2000);
    expect(saved()).toBeUndefined();
  });

  it('beim Start: gemerkter Stand wird zurückgelegt; zu alter oder kaputter Stand wird gelöscht', () => {
    const now = Date.parse('2026-12-06T12:00:00Z');
    const entry = { key: ['members'], data: [{ id: 'm1' }], at: now - 1000 };
    mem.set(SNAPSHOT_KEY, JSON.stringify({ v: 1, user: 'u1', savedAt: now - 1000, entries: [entry] }));
    const qc = new QueryClient();
    keepOffline(qc, now);
    expect(qc.getQueryData(['members'])).toEqual([{ id: 'm1' }]);

    mem.set(SNAPSHOT_KEY, JSON.stringify({ v: 1, user: 'u1', savedAt: now - MAX_AGE_MS - 1, entries: [entry] }));
    keepOffline(new QueryClient(), now);
    expect(saved()).toBeUndefined();

    mem.set(SNAPSHOT_KEY, '{kaputt');
    keepOffline(new QueryClient(), now);
    expect(saved()).toBeUndefined();
  });

  it('voller Speicher oder privater Modus: kein Absturz', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('gesperrt');
      },
      setItem: () => {
        throw new Error('voll');
      },
      removeItem: () => {
        throw new Error('gesperrt');
      },
    });
    const qc = new QueryClient();
    expect(() => keepOffline(qc)).not.toThrow();
    qc.setQueryData(['auth'], auth('u1'));
    expect(() => vi.advanceTimersByTime(2000)).not.toThrow();
  });

  it('Speicher voll: alter Stand wird gelöscht, statt später als aktuell zu erscheinen', () => {
    const qc = new QueryClient();
    keepOffline(qc);
    qc.setQueryData(['auth'], auth('u1'));
    vi.advanceTimersByTime(2000);
    expect(saved()).toBeDefined();
    vi.stubGlobal('localStorage', {
      ...fakeStorage,
      setItem: () => {
        throw new Error('voll');
      },
    });
    qc.setQueryData(['members'], [{ id: 'm1', name: 'Nutzer 1' }]);
    vi.advanceTimersByTime(2000);
    expect(saved()).toBeUndefined();
  });
});
