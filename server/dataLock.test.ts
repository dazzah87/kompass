// Nur ein Kompass je Datenordner (server/dataLock.ts)
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lockDataDir } from './dataLock.ts';

const dir = () => mkdtempSync(join(tmpdir(), 'kompass-lock-'));

describe('lockDataDir', () => {
  it('zweiter Kompass auf denselben Daten startet nicht; nach dem Freigeben geht es wieder', () => {
    const d = dir();
    const unlock = lockDataDir(d);
    expect(readFileSync(join(d, '.lock'), 'utf8')).toBe(String(process.pid));
    expect(() => lockDataDir(d, process.pid + 1)).toThrow(/läuft schon auf diesen Daten/);
    unlock();
    expect(existsSync(join(d, '.lock'))).toBe(false);
    lockDataDir(d, process.pid + 1)();
  });

  it('verwaiste Sperre (Absturz) wird übernommen', () => {
    const d = dir();
    writeFileSync(join(d, '.lock'), '999999999');
    const unlock = lockDataDir(d);
    expect(readFileSync(join(d, '.lock'), 'utf8')).toBe(String(process.pid));
    unlock();
  });
});
