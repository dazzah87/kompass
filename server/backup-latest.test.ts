import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { latestBackupAt } from './backup';

describe('letzte tägliche Sicherung', () => {
  it('Zeit der neuesten Datei – ohne Sicherungen null', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kompass-latest-'));
    expect(latestBackupAt(dir)).toBeNull();
    mkdirSync(join(dir, 'backups'));
    for (const [d, t] of [
      ['2026-12-06', '2026-12-06T03:00:00Z'],
      ['2026-12-07', '2026-12-07T03:00:00Z'],
    ] as const) {
      const f = join(dir, 'backups', `db-${d}.json`);
      writeFileSync(f, '{}');
      utimesSync(f, new Date(t), new Date(t));
    }
    writeFileSync(join(dir, 'backups', 'vor-update-v3-1.json'), '{}'); // zählt nicht als tägliche Sicherung
    expect(latestBackupAt(dir)).toBe('2026-12-07T03:00:00.000Z');
  });
});
