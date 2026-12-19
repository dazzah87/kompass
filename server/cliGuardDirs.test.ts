// Datenordner der Notfall-Werkzeuge (server/cliGuard.ts), ohne eigenen Prozess: welcher Ordner gilt, ist es derselbe, hält die Sperre?
import { existsSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
    vi.spyOn(process, 'once').mockReturnValue(process);
    return on;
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
  it('hält ein laufender Kompass die Sperre, bricht das Werkzeug mit Fehler ab', () => {
    const dir = tmp();
    writeFileSync(join(dir, '.lock'), String(process.ppid)); // lebender Node-Prozess, nicht der eigene
    quiet();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    holdDataDir(dir);
    expect(exit).toHaveBeenCalledWith(1);
    expect(String(err.mock.calls[0]![0])).toMatch(/^✘ /);
  });
});
