import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { autoUpdateOn, readAutoUpdate } from './autoUpdate.ts';

const dirWith = (body: string | null) => {
  const dir = mkdtempSync(join(tmpdir(), 'pk-auto-'));
  if (body !== null) {
    mkdirSync(join(dir, '.update'));
    writeFileSync(join(dir, '.update', 'auto.json'), body);
  }
  return dir;
};

describe('readAutoUpdate', () => {
  it('liest die letzte Runde, Text bereinigt', () => {
    const r = readAutoUpdate(dirWith('{"at":"2026-12-21T03:00:05Z","code":2,"message":"neu\\u0007 funktioniert nicht"}'));
    expect(r).toEqual({ at: '2026-12-21T03:00:05Z', code: 2, message: 'neu funktioniert nicht' });
  });
  it('fehlt, kaputt oder falsche Felder ⇒ null', () => {
    expect(readAutoUpdate(dirWith(null))).toBeNull();
    expect(readAutoUpdate(dirWith('{kaputt'))).toBeNull();
    expect(readAutoUpdate(dirWith('{"at":"x","code":"1"}'))).toBeNull();
    expect(readAutoUpdate(dirWith('null'))).toBeNull();
  });
  it('ohne Meldung: leerer Text', () => {
    expect(readAutoUpdate(dirWith('{"at":"2026-12-21T03:00:05Z","code":0}'))?.message).toBe('');
  });
});

describe('autoUpdateOn', () => {
  it('nur mit AUTO_UPDATE=1', () => {
    expect(autoUpdateOn({ AUTO_UPDATE: '1' })).toBe(true);
    expect(autoUpdateOn({ AUTO_UPDATE: ' 1 ' })).toBe(true);
    expect(autoUpdateOn({ AUTO_UPDATE: '0' })).toBe(false);
    expect(autoUpdateOn({})).toBe(false);
  });
});
