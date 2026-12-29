import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_STALE_MS,
  backupProblem,
  backupProblems,
  cookidooBadge,
  cookidooProblem,
  findProblems,
  saveProblem,
  kindFromText,
  plain,
  STALE_MS,
} from './problems.ts';
import type { CalendarSource, SyncAccount } from './types.ts';

const now = Date.UTC(2026, 11, 4, 12);
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
const cal = (p: Partial<CalendarSource>): CalendarSource => ({
  id: 'c1',
  name: 'Schule',
  account: 'schule.ics',
  provider: 'ics',
  memberId: null,
  memberIds: [],
  enabled: true,
  lastSync: iso(60_000),
  lastError: null,
  lastErrorKind: null,
  ...p,
});
const acc = (p: Partial<SyncAccount>): SyncAccount => ({
  id: 'a1',
  memberId: 'm-1',
  provider: 'google',
  email: 'nutzer1@example.org',
  calendars: [],
  defaultCalendarId: null,
  lastSync: iso(60_000),
  lastError: null,
  lastErrorKind: null,
  ...p,
});

describe('findProblems', () => {
  it('kurze Aussetzer nicht melden, längere schon', () => {
    expect(findProblems([cal({ lastError: 'Zeitüberschreitung' })], [], now)).toEqual([]);
    expect(findProblems([cal({ lastError: 'Zeitüberschreitung', lastSync: iso(STALE_MS + 1) })], [], now)).toMatchObject([
      { id: 'cal:c1', action: 'look', title: '„schule.ics“ lädt nicht' },
    ]);
    expect(findProblems([cal({ lastError: 'HTTP 404', lastSync: null })], [], now)).toHaveLength(1); // noch nie geladen
  });
  it('abgelaufener Zugang sofort, mit Neu-verbinden', () => {
    expect(
      findProblems([], [acc({ lastError: 'Zugang abgelaufen – bitte Konto neu verbinden', lastErrorKind: 'reconnect' })], now),
    ).toEqual([
      {
        id: 'acc:a1',
        action: 'reconnect',
        title: 'nutzer1@example.org: Zugang abgelaufen',
        detail: 'Zugang abgelaufen – bitte Konto neu verbinden',
        provider: 'google',
        memberId: 'm-1',
      },
    ]);
    expect(
      findProblems(
        [],
        [
          acc({
            provider: 'caldav',
            lastError: 'Anmeldung abgelaufen – bitte Konto neu verbinden',
            lastErrorKind: 'reconnect',
            lastSync: iso(STALE_MS + 1),
          }),
        ],
        now,
      )[0]!.action,
    ).toBe('look');
  });
  it('verbundenes Konto: Hinweis schon nach 30 Min. statt 2 Std.', () => {
    const err = 'Anbieter bremst gerade zu viele Abfragen – Kompass pausiert den Abgleich bis 13:00 Uhr';
    expect(findProblems([], [acc({ lastError: err, lastSync: iso(ACCOUNT_STALE_MS - 60_000) })], now)).toEqual([]);
    expect(findProblems([], [acc({ lastError: err, lastSync: iso(ACCOUNT_STALE_MS + 1) })], now)).toMatchObject([
      { id: 'acc:a1', action: 'look', detail: err },
    ]);
    expect(ACCOUNT_STALE_MS).toBeLessThan(STALE_MS);
  });
  it('ausgeschaltete Kalender, Demo und fehlerfreie zählen nicht', () => {
    expect(
      findProblems(
        [cal({ enabled: false, lastError: 'x', lastSync: null }), cal({ provider: 'demo', lastError: 'x', lastSync: null }), cal({})],
        [acc({})],
        now,
      ),
    ).toEqual([]);
  });
});

describe('findProblems gleich nach einem Neustart', () => {
  it('fehlt von der Quelle jeder Stand, wird trotz frischem „zuletzt geladen“ sofort gemeldet', () => {
    const absent = (id: string) => id === 'c1' || id === 'a1';
    expect(findProblems([cal({ lastError: 'Zeitüberschreitung' })], [], now, absent)).toMatchObject([{ id: 'cal:c1' }]);
    expect(findProblems([], [acc({ lastError: 'x' })], now, absent)).toMatchObject([{ id: 'acc:a1' }]);
    // Gegenprobe: ein alter Stand liegt vor ⇒ weiter Schonfrist
    expect(findProblems([cal({ lastError: 'Zeitüberschreitung' })], [acc({ lastError: 'x' })], now, () => false)).toEqual([]);
    // ohne Fehler kein Hinweis, auch wenn noch nichts geladen ist
    expect(findProblems([cal({})], [acc({})], now, () => true)).toEqual([]);
  });
});

describe('plain', () => {
  it('übersetzt nach dem gespeicherten Grund, nicht nach dem Text', () => {
    expect(plain('Kalender-Server antwortet mit HTTP 404', 'notFound')).toMatch(/^Adresse nicht gefunden/);
    expect(plain('HTTP 403 Forbidden', 'denied')).toMatch(/^Zugriff verweigert/);
    expect(plain('getaddrinfo ENOTFOUND verein.example', 'network')).toMatch(/^Server nicht erreichbar, Kompass versucht es/);
    expect(plain('Zugang abgelaufen – bitte Konto neu verbinden', 'reconnect')).toBe('Zugang abgelaufen – bitte Konto neu verbinden');
    expect(plain('getaddrinfo ENOTFOUND verein.example', null)).toBe('getaddrinfo ENOTFOUND verein.example'); // ohne Grund kein Raten
  });
  it('Grund nennt „neu verbinden“, nicht der Text: ohne Grund kein Neu-verbinden-Knopf', () => {
    const a = acc({ lastError: 'Zugang abgelaufen – bitte Konto neu verbinden', lastSync: iso(ACCOUNT_STALE_MS + 1) });
    expect(findProblems([], [a], now)[0]!.action).toBe('look');
  });
});

describe('kindFromText (nur Migration alter Daten)', () => {
  it('wie früher erraten', () => {
    expect(kindFromText('HTTP 404')).toBe('notFound');
    expect(kindFromText('HTTP 401')).toBe('denied');
    expect(kindFromText('fetch failed')).toBe('network');
    expect(kindFromText('Zugang abgelaufen – bitte Konto neu verbinden')).toBe('reconnect');
    expect(kindFromText('Das ist kein gültiger iCal-Feed')).toBe('other');
  });
});

describe('backupProblem', () => {
  const off = { configured: false, dir: null, lastOkAt: null, lastError: null };
  it('Speichern klappt nicht: Hinweis auch ohne zweiten Ort', () => {
    expect(backupProblem({ ...off, saveError: 'ENOSPC: no space left on device' })).toMatchObject({
      id: 'save',
      action: 'data',
      title: 'Kompass kann gerade nicht speichern',
    });
    expect(backupProblem({ ...off, saveError: null })).toBeNull();
    expect(backupProblem({ ...off, localError: 'EACCES: permission denied' })).toMatchObject({
      id: 'local-backup',
      action: 'data',
      title: 'Tägliche Sicherung klappt nicht',
    });
    expect(backupProblem({ ...off, localError: null })).toBeNull();
    expect(backupProblem({ ...off, restoredFrom: 'db-2026-12-02.json' })?.detail).toMatch(/db-2026-12-02\.json/);
  });
  it('mehrere Störungen: alle Hinweise, keiner verdeckt den anderen', () => {
    const now = Date.parse('2026-12-10T12:00:00Z');
    const all = backupProblems(
      { configured: true, dir: '/x', lastOkAt: null, lastError: 'Ordner fehlt', restoredFrom: 'db-2026-12-02.json', localError: 'EACCES' },
      now,
    );
    expect(all.map((p) => p.id)).toEqual(['restored', 'local-backup', 'backup']);
    expect(backupProblems({ ...off }, now)).toEqual([]);
  });
  it('„kann nicht speichern“ für Eltern ohne Verwalter-Rechte: ohne Ursache, nur Hinweis', () => {
    expect(saveProblem(null)).toMatchObject({ id: 'save', action: 'info' });
    expect(saveProblem(null).detail).not.toMatch(/Ursache/);
    expect(saveProblem('ENOSPC').detail).toMatch(/Ursache: ENOSPC/);
  });
});

describe('cookidooProblem', () => {
  const at = (ms: number) => new Date(now - ms).toISOString();
  it('Anmeldung abgelaufen sofort, andere Fehler erst nach 30 Min. ohne Erfolg – führt zu „Funktionen“', () => {
    expect(cookidooProblem({ reconnect: true, error: 'x', failingSince: at(0) }, now)).toMatchObject({
      action: 'features',
      title: 'Cookidoo: Anmeldung abgelaufen',
    });
    expect(
      cookidooProblem({ reconnect: false, error: 'Cookidoo: gerade zu viele Anfragen', failingSince: at(ACCOUNT_STALE_MS - 1) }, now),
    ).toBeNull();
    expect(
      cookidooProblem({ reconnect: false, error: 'Cookidoo: gerade zu viele Anfragen', failingSince: at(ACCOUNT_STALE_MS) }, now),
    ).toMatchObject({ title: 'Cookidoo: Abgleich klappt nicht', detail: 'Cookidoo: gerade zu viele Anfragen' });
    expect(cookidooProblem({ reconnect: false, error: null, failingSince: null }, now)).toBeNull();
  });
});

describe('cookidooBadge', () => {
  const at = (ms: number) => new Date(now - ms).toISOString();
  it('aus ohne Verbindung; kurze Aussetzer bleiben „läuft“, abgelaufene Anmeldung oder 30 Min. ohne Erfolg ⇒ unterbrochen', () => {
    expect(cookidooBadge({ connected: false, reconnect: false, error: null, failingSince: null }, now)).toBe('off');
    expect(cookidooBadge({ connected: true, reconnect: false, error: null, failingSince: null }, now)).toBe('on');
    expect(cookidooBadge({ connected: true, reconnect: false, error: 'x', failingSince: at(ACCOUNT_STALE_MS - 1) }, now)).toBe('on');
    expect(cookidooBadge({ connected: true, reconnect: false, error: 'x', failingSince: at(ACCOUNT_STALE_MS) }, now)).toBe('paused');
    expect(cookidooBadge({ connected: true, reconnect: true, error: 'x', failingSince: at(0) }, now)).toBe('paused');
  });
});
