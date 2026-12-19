// Datenordner der Notfall-Werkzeuge (server/cliGuard.ts), ohne eigenen Prozess: welcher Ordner gilt, ist es derselbe, hält die Sperre?
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { holdDataDir, sameDir, serviceDataDir } from './cliGuard.ts';

const tmp = () => mkdtempSync(join(tmpdir(), 'kompass-guard-'));
afterEach(() => vi.restoreAllMocks());

describe('serviceDataDir', () => {
  it('nimmt DATA_DIR aus der .env, sonst ./data', () => {
    const dir = tmp();
    writeFileSync(join(dir, '.env'), 'DATA_DIR=/srv/kompass-daten\n');
    expect(serviceDataDir(join(dir, '.env'))).toBe('/srv/kompass-daten');
    expect(serviceDataDir(join(dir, 'fehlt.env'))).toBe(resolve('./data'));
  });
});

describe('sameDir', () => {
  it('erkennt denselben Ordner auch über einen Verweis, verschiedene nicht', () => {
    const dir = tmp();
    const link = join(tmp(), 'verweis');
    symlinkSync(dir, link);
    expect(sameDir(dir, link)).toBe(true);
    expect(sameDir(dir, tmp())).toBe(false);
    expect(sameDir(join(dir, 'gibt-es-nicht'), join(dir, 'gibt-es-nicht'))).toBe(true);
  });
});

describe('holdDataDir', () => {
  const quiet = () => {
    const on = vi.spyOn(process, 'on').mockReturnValue(process);
    const once = vi.spyOn(process, 'once').mockReturnValue(process);
    return Object.assign(on, { once });
  };
  it('sperrt den Ordner, nennt ihn und gibt die Sperre beim Beenden frei', () => {
    const dir = tmp();
    const on = quiet();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    holdDataDir(dir);
    expect(existsSync(join(dir, '.lock'))).toBe(true);
    expect(log).toHaveBeenCalledWith(`Datenordner: ${dir}`);
    (on.mock.calls[0]![1] as () => void)(); // was beim Beenden läuft
    expect(existsSync(join(dir, '.lock'))).toBe(false);
  });
  it('Strg-C und Beenden-Signal enden mit Code 130 (gibt die Sperre frei)', () => {
    const on = quiet();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    holdDataDir(tmp());
    expect(on.once.mock.calls.map((c) => c[0])).toEqual(['SIGINT', 'SIGTERM']);
    for (const c of on.once.mock.calls) (c[1] as () => void)();
    expect(exit.mock.calls).toEqual([[130], [130]]);
  });
  it('hält ein laufender Kompass die Sperre, bricht das Werkzeug mit Fehler ab', () => {
    const dir = tmp();
    // ein anderer lebender Node-Prozess (nicht der eigene – dessen Sperre gälte als eigene)
    const other = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
    onTestFinished(() => void other.kill());
    writeFileSync(join(dir, '.lock'), String(other.pid));
    quiet();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    holdDataDir(dir);
    expect(exit).toHaveBeenCalledWith(1);
    expect(String(err.mock.calls[0]![0])).toMatch(/^✘ /);
  });
});
