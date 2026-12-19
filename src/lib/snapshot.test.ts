import { describe, expect, it } from 'vitest';
import { keeps, makeSnapshot, MAX_AGE_MS, readSnapshot, userOf, type Entry } from './snapshot';

const e = (key: unknown[], at: number, data: unknown = { x: 1 }): Entry => ({ key, data, at });

describe('Letzter Stand (snapshot)', () => {
  it('behält nur Familiendaten zum Anzeigen – keine Kalender-Links, Logins, Sitzungen, Suche, Wetter', () => {
    for (const k of ['auth', 'settings', 'members', 'events', 'todos', 'timetables', 'contacts', 'rewards', 'stars'])
      expect(keeps([k])).toBe(true);
    for (const k of ['calendars', 'users', 'sessions', 'sync', 'search', 'weather', 'backup', 'push-devices', 'pin', 'geo'])
      expect(keeps([k])).toBe(false);
  });
  it('Wichtiges zuerst, dann das Neueste; Größengrenze wird eingehalten', () => {
    const big = 'x'.repeat(400);
    const all = [e(['events', 1, 2], 50, big), e(['events', 3, 4], 90, big), e(['calendars'], 99), e(['auth'], 1), e(['settings'], 2)];
    const s = makeSnapshot('u1', all, 1000, '', 600);
    expect(
      s.entries
        .slice(0, 2)
        .map((x) => x.key[0])
        .sort(),
    ).toEqual(['auth', 'settings']); // ohne sie startet nichts
    expect(s.entries.map((x) => x.key[0])).toHaveLength(3);
    expect(s.entries[2]!.key).toEqual(['events', 3, 4]); // das zuletzt geladene passt noch, das ältere nicht
    expect(s).toMatchObject({ v: 1, user: 'u1', savedAt: 1000 });
  });
  it('lesen: kaputt, fremd oder älter als 30 Tage ⇒ nichts; Fremdes in den Einträgen fällt heraus', () => {
    const now = 10 * MAX_AGE_MS;
    const ok = JSON.stringify({ v: 1, user: 'u1', savedAt: now - 1000, entries: [e(['todos'], 5), e(['sessions'], 6), { key: 'kaputt' }] });
    expect(readSnapshot(ok, now)?.entries.map((x) => x.key[0])).toEqual(['todos']);
    expect(readSnapshot(JSON.stringify({ v: 1, user: 'u1', savedAt: now - MAX_AGE_MS - 1, entries: [] }), now)).toBeNull();
    expect(readSnapshot('{kaputt', now)).toBeNull();
    expect(readSnapshot(JSON.stringify({ v: 2 }), now)).toBeNull();
    expect(readSnapshot(null, now)).toBeNull();
  });
  it('lesen: Stand einer anderen App-Version (auch ohne Angabe) ⇒ verworfen', () => {
    const now = 10 * MAX_AGE_MS;
    const raw = (app?: string) => JSON.stringify({ v: 1, user: 'u1', app, savedAt: now - 1000, entries: [e(['todos'], 5)] });
    expect(readSnapshot(raw('0.5.0+abc'), now, '0.5.0+abc')?.entries).toHaveLength(1);
    expect(readSnapshot(raw('0.4.0+old'), now, '0.5.0+abc')).toBeNull();
    expect(readSnapshot(raw(), now, '0.5.0+abc')).toBeNull();
  });
  it('Login aus der Anmelde-Abfrage', () => {
    expect(userOf({ user: { id: 'u1' } })).toBe('u1');
    expect(userOf({ user: null })).toBeNull();
    expect(userOf(undefined)).toBeNull();
  });
});
