// Kopie vor dem Anheben des Datenstands: ein Neustart nach dem anderen (systemd) darf die Platte nicht füllen.
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { backupBeforeMigration, backupDir } from './backup.ts';

const copies = (dir: string) =>
  readdirSync(backupDir(dir))
    .filter((f) => f.startsWith('vor-update-'))
    .sort();

afterEach(() => {
  vi.useRealTimers();
});

describe('Kopie vor dem Anheben des Datenstands', () => {
  it('wiederholter Start mit gleichem Stand: nur eine Kopie, mit dem Zeitstempel des letzten Versuchs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kompass-mig-'));
    const db = join(dir, 'db.json');
    writeFileSync(db, '{"version":3}');
    vi.useFakeTimers();
    for (let t = 1000; t <= 5000; t += 1000) {
      vi.setSystemTime(t);
      backupBeforeMigration(dir, db, 3);
    }
    expect(copies(dir)).toEqual(['vor-update-v3-5000.json']);
    expect(readFileSync(join(backupDir(dir), 'vor-update-v3-5000.json'), 'utf8')).toBe('{"version":3}');
  });

  it('anderer Inhalt oder anderer Datenstand ⇒ eigene Kopie, die alte bleibt', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kompass-mig-'));
    const db = join(dir, 'db.json');
    vi.useFakeTimers();
    writeFileSync(db, '{"version":3,"a":1}');
    vi.setSystemTime(1000);
    backupBeforeMigration(dir, db, 3);
    writeFileSync(db, '{"version":3,"a":2}');
    vi.setSystemTime(2000);
    backupBeforeMigration(dir, db, 3);
    vi.setSystemTime(3000);
    backupBeforeMigration(dir, db, 4);
    expect(copies(dir)).toEqual(['vor-update-v3-1000.json', 'vor-update-v3-2000.json', 'vor-update-v4-3000.json']);
  });
});
