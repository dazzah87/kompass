import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LAZY_SAVE_MS, flush, getDb, initStore, save, saveLater } from './store';

// Statusfelder (zuletzt abgeglichen, Push zugestellt) schreiben db.json nicht jede Minute neu
describe('saveLater', () => {
  let dir = '';
  const onDisk = () => JSON.parse(readFileSync(join(dir, 'db.json'), 'utf8')).remindersCheckedAt;
  beforeEach(() => {
    vi.useFakeTimers();
    dir = mkdtempSync(join(tmpdir(), 'kompass-lazy-'));
    initStore(dir);
  });
  afterEach(() => {
    flush();
    vi.useRealTimers();
  });

  it('schreibt erst nach LAZY_SAVE_MS', () => {
    getDb().remindersCheckedAt = '2026-12-06T10:00:00.000Z';
    saveLater();
    vi.advanceTimersByTime(LAZY_SAVE_MS - 1_000);
    expect(onDisk()).not.toBe('2026-12-06T10:00:00.000Z');
    vi.advanceTimersByTime(1_000);
    expect(onDisk()).toBe('2026-12-06T10:00:00.000Z');
  });

  it('ein echtes Speichern nimmt den Status gleich mit', () => {
    getDb().remindersCheckedAt = '2026-12-06T11:00:00.000Z';
    saveLater();
    save();
    vi.advanceTimersByTime(300);
    expect(onDisk()).toBe('2026-12-06T11:00:00.000Z');
  });

  it('beim Beenden (flush) geht nichts verloren', () => {
    getDb().remindersCheckedAt = '2026-12-06T12:00:00.000Z';
    saveLater();
    expect(flush()).toBe(true);
    expect(onDisk()).toBe('2026-12-06T12:00:00.000Z');
  });
});
