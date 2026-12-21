import { describe, expect, it } from 'vitest';
import { AUTO_UPDATE_STALE_MS, autoUpdateProblem, type AutoUpdateResult } from './autoUpdate.ts';

const now = Date.UTC(2026, 11, 21, 9);
const started = now - 3600_000; // Server läuft seit einer Stunde
const tz = 'Europe/Berlin';
const res = (p: Partial<AutoUpdateResult>): AutoUpdateResult => ({
  at: new Date(now - 1800_000).toISOString(),
  code: 0,
  message: '',
  ...p,
});

describe('autoUpdateProblem', () => {
  it('aus: nie ein Hinweis, auch nicht bei Fehlschlag', () => {
    expect(autoUpdateProblem(false, res({ code: 1 }), started, now, tz)).toBeNull();
  });
  it('gelungen oder „kann nicht speichern“ (eigener Hinweis): kein Hinweis', () => {
    expect(autoUpdateProblem(true, res({ code: 0 }), started, now, tz)).toBeNull();
    expect(autoUpdateProblem(true, res({ code: 3 }), started, now, tz)).toBeNull();
  });
  it('fehlgeschlagen: Hinweis mit Grund', () => {
    const p = autoUpdateProblem(true, res({ code: 1, message: 'Holen fehlgeschlagen' }), started, now, tz);
    expect(p).toMatchObject({ id: 'auto-update', action: 'info', title: 'Automatisches Update fehlgeschlagen' });
    expect(p!.detail).toContain('Holen fehlgeschlagen');
  });
  it('zurückgenommen: eigener Hinweis', () => {
    expect(autoUpdateProblem(true, res({ code: 2 }), started, now, tz)?.title).toBe('Update zurückgenommen');
  });
  it('Fehlschlag vor dem Start des laufenden Servers (danach von Hand aktualisiert): kein Hinweis', () => {
    expect(autoUpdateProblem(true, res({ code: 1, at: new Date(started - 60_000).toISOString() }), started, now, tz)).toBeNull();
  });
  it('seit drei Tagen keine Runde: Zeitplan fehlt oder hängt', () => {
    const old = new Date(now - AUTO_UPDATE_STALE_MS).toISOString();
    expect(autoUpdateProblem(true, res({ at: old }), started, now, tz)?.title).toBe('Automatisches Update läuft nicht mehr');
    expect(autoUpdateProblem(true, res({ at: new Date(now - AUTO_UPDATE_STALE_MS + 60_000).toISOString() }), started, now, tz)).toBeNull();
  });
  it('noch keine Runde: erst nach drei Tagen Laufzeit melden', () => {
    expect(autoUpdateProblem(true, null, started, now, tz)).toBeNull();
    expect(autoUpdateProblem(true, null, now - AUTO_UPDATE_STALE_MS, now, tz)?.title).toBe('Automatisches Update lief noch nie');
    expect(autoUpdateProblem(true, res({ at: 'kaputt' }), now - AUTO_UPDATE_STALE_MS, now, tz)?.title).toBe(
      'Automatisches Update lief noch nie',
    );
  });
});
