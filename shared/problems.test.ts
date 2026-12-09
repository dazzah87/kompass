import { describe, expect, it } from 'vitest';
import { ACCOUNT_STALE_MS, backupProblem, findProblems, plain, STALE_MS } from './problems.ts';
import type { CalendarSource, SyncAccount } from './types.ts';

const now = Date.UTC(2026, 11, 4, 12);
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const cal = (p: Partial<CalendarSource>): CalendarSource => ({ id: 'c1', name: 'Schule', account: 'schule.ics', provider: 'ics', memberId: null, memberIds: [], enabled: true, lastSync: iso(60_000), lastError: null, ...p });
const acc = (p: Partial<SyncAccount>): SyncAccount => ({ id: 'a1', memberId: 'm-1', provider: 'google', email: 'nutzer1@example.org', calendars: [], defaultCalendarId: null, lastSync: iso(60_000), lastError: null, ...p });

describe('findProblems', () => {
  it('kurze Aussetzer nicht melden, längere schon', () => {
    expect(findProblems([cal({ lastError: 'Zeitüberschreitung' })], [], now)).toEqual([]);
    expect(findProblems([cal({ lastError: 'Zeitüberschreitung', lastSync: iso(STALE_MS + 1) })], [], now)).toMatchObject([{ id: 'cal:c1', action: 'look', title: '„schule.ics“ lädt nicht' }]);
    expect(findProblems([cal({ lastError: 'HTTP 404', lastSync: null })], [], now)).toHaveLength(1); // noch nie geladen
  });
  it('abgelaufener Zugang sofort, mit Neu-verbinden', () => {
    expect(findProblems([], [acc({ lastError: 'Zugang abgelaufen – bitte Konto neu verbinden' })], now)).toEqual([{
      id: 'acc:a1', action: 'reconnect', title: 'nutzer1@example.org: Zugang abgelaufen', detail: 'Zugang abgelaufen – bitte Konto neu verbinden', provider: 'google', memberId: 'm-1',
    }]);
    expect(findProblems([], [acc({ provider: 'caldav', lastError: 'Anmeldung abgelaufen – bitte Konto neu verbinden', lastSync: iso(STALE_MS + 1) })], now)[0]!.action).toBe('look');
  });
  it('verbundenes Konto: Hinweis schon nach 30 Min. statt 2 Std.', () => {
    const err = 'Anbieter bremst gerade zu viele Abfragen – Kompass pausiert den Abgleich bis 13:00 Uhr';
    expect(findProblems([], [acc({ lastError: err, lastSync: iso(ACCOUNT_STALE_MS - 60_000) })], now)).toEqual([]);
    expect(findProblems([], [acc({ lastError: err, lastSync: iso(ACCOUNT_STALE_MS + 1) })], now)).toMatchObject([{ id: 'acc:a1', action: 'look', detail: err }]);
    expect(ACCOUNT_STALE_MS).toBeLessThan(STALE_MS);
  });
  it('ausgeschaltete Kalender, Demo und fehlerfreie zählen nicht', () => {
    expect(findProblems([cal({ enabled: false, lastError: 'x', lastSync: null }), cal({ provider: 'demo', lastError: 'x', lastSync: null }), cal({})], [acc({})], now)).toEqual([]);
  });
});

describe('plain', () => {
  it('übersetzt Technisches', () => {
    expect(plain('HTTP 404')).toMatch(/^Adresse nicht gefunden/);
    expect(plain('HTTP 403 Forbidden')).toMatch(/^Zugriff verweigert/);
    expect(plain('fetch failed')).toMatch(/^Server nicht erreichbar/);
    expect(plain('getaddrinfo ENOTFOUND verein.example')).toMatch(/^Server nicht erreichbar/); // so stand es bisher am Kalender-Link
    expect(plain('Zugang abgelaufen – bitte Konto neu verbinden')).toBe('Zugang abgelaufen – bitte Konto neu verbinden');
  });
});

describe('backupProblem', () => {
  const off = { configured: false, dir: null, lastOkAt: null, lastError: null };
  it('Speichern klappt nicht: Hinweis auch ohne zweiten Ort', () => {
    expect(backupProblem({ ...off, saveError: 'ENOSPC: no space left on device' })).toMatchObject({ id: 'save', action: 'data', title: 'Kompass kann gerade nicht speichern' });
    expect(backupProblem({ ...off, saveError: null })).toBeNull();
    expect(backupProblem({ ...off, localError: 'EACCES: permission denied' })).toMatchObject({ id: 'local-backup', action: 'data', title: 'Tägliche Sicherung klappt nicht' });
    expect(backupProblem({ ...off, localError: null })).toBeNull();
    expect(backupProblem({ ...off, restoredFrom: 'db-2026-12-02.json' })?.detail).toMatch(/db-2026-12-02\.json/);
  });
});
