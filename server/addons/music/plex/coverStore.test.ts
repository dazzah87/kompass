// Cover auf der Platte: nur stabile Schlüssel, halbe oder leere Dateien zählen nicht, zu viele werden ausgedünnt.
import { existsSync, mkdirSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DATA_DIR } from '../../../store.ts';
import { testApp } from '../../../test-utils.ts';
import { isStableKey, prune, readCover, writeCover } from './coverStore.ts';

const dir = () => join(DATA_DIR, 'plex-covers');
const jpg = { data: Buffer.from('bild'), type: 'image/jpeg' };
beforeEach(() => {
  testApp();
});

describe('Cover-Speicher', () => {
  it('schreibt und liest ein Cover, ohne Hilfsdatei zu hinterlassen', () => {
    writeCover('c12-1700000000', jpg);
    expect(readCover('c12-1700000000')).toEqual(jpg);
    expect(readdirSync(dir())).toEqual(['c12-1700000000.jpg']);
  });
  it('nimmt nur Schlüssel mit Änderungszeit und bekannte Bildarten', () => {
    expect(isStableKey('c12')).toBe(false);
    expect(isStableKey('../c1-2')).toBe(false);
    writeCover('c12', jpg);
    writeCover('c13-1', { data: jpg.data, type: 'image/gif' });
    expect(existsSync(dir())).toBe(false);
    expect(readCover('c12')).toBeNull();
    expect(readCover('c99-1')).toBeNull();
  });
  it('leere Datei gilt als nicht vorhanden; nicht lesbar ebenso', () => {
    mkdirSync(dir(), { recursive: true });
    writeFileSync(join(dir(), 'c1-1.png'), '');
    expect(readCover('c1-1')).toBeNull();
    mkdirSync(join(dir(), 'c2-2.webp'));
    expect(readCover('c2-2')).toBeNull();
  });
  it('lässt sich der Ordner nicht anlegen, läuft es mit Warnung weiter', () => {
    writeFileSync(dir(), 'kein Ordner');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => writeCover('c5-5', jpg)).not.toThrow();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
  it('räumt von selbst auf: nach 100 gespeicherten Covern wird ausgedünnt', () => {
    mkdirSync(dir(), { recursive: true });
    for (let i = 0; i < 1600; i++) writeFileSync(join(dir(), `alt${i}`), '');
    for (let i = 0; i < 100; i++) writeCover(`c${i}-7`, jpg);
    expect(readdirSync(dir()).length).toBeLessThanOrEqual(1500);
  });
  it('zu viele Dateien: die ältesten gehen, bis 90 % frei sind', () => {
    for (let i = 0; i < 12; i++) {
      writeCover(`c${i}-1`, jpg);
      utimesSync(join(dir(), `c${i}-1.jpg`), 1000 + i, 1000 + i);
    }
    prune(20);
    expect(readdirSync(dir())).toHaveLength(12);
    prune(10);
    expect(readdirSync(dir()).sort()).toEqual([
      'c10-1.jpg',
      'c11-1.jpg',
      'c3-1.jpg',
      'c4-1.jpg',
      'c5-1.jpg',
      'c6-1.jpg',
      'c7-1.jpg',
      'c8-1.jpg',
      'c9-1.jpg',
    ]);
  });
});
