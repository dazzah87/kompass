// Einmalige Kopien (vor Updates, vor dem Zurückspielen) werden nach ONE_TIME_DAYS aufgeräumt, die neuesten bleiben immer (H7).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { backupDir, dailyBackup, ONE_TIME_DAYS, ONE_TIME_KEEP, pruneOneTimeCopies } from './backup.ts';

const DAY = 86400_000;
const now = new Date('2026-12-09T12:00:00Z');
const ago = (days: number) => +now - days * DAY;

function dataDir() {
  const dir = mkdtempSync(join(tmpdir(), 'pk-prune-'));
  mkdirSync(backupDir(dir));
  return dir;
}
const put = (dir: string, name: string) => writeFileSync(join(backupDir(dir), name), '{}');

describe('alte einmalige Kopien', () => {
  it('älter als die Frist ⇒ weg, samt Fotos und beiseitegelegtem Schlüssel; neuere und tägliche bleiben', () => {
    const dir = dataDir();
    const old = ago(ONE_TIME_DAYS + 5),
      fresh = ago(2);
    for (const d of [old, ago(200), ago(300), ago(400), fresh]) put(dir, `vor-update-v30-${d}.json`);
    put(dir, `vor-wiederherstellung-${old}.json`);
    mkdirSync(join(backupDir(dir), `vor-wiederherstellung-${old}-fotos`));
    writeFileSync(join(dir, `secret.key.vor-wiederherstellung-${old}`), 'k');
    for (const d of [ago(1), ago(3), ago(4)]) put(dir, `vor-wiederherstellung-${d}.json`);
    put(dir, 'db-2026-01-01.json'); // tägliche Sicherungen räumt dailyBackup selbst auf
    const gone = pruneOneTimeCopies(dir, now);
    expect(gone).toContain(`vor-wiederherstellung-${old}-fotos`);
    expect(existsSync(join(dir, `secret.key.vor-wiederherstellung-${old}`))).toBe(false);
    const left = readdirSync(backupDir(dir)).sort();
    expect(left.filter((n) => n.startsWith('vor-update'))).toHaveLength(ONE_TIME_KEEP); // neueste 3, darunter die frische
    expect(left).toContain(`vor-update-v30-${fresh}.json`);
    expect(left).not.toContain(`vor-update-v30-${ago(400)}.json`);
    expect(left.filter((n) => n.startsWith('vor-wiederherstellung'))).toHaveLength(3);
    expect(left).toContain('db-2026-01-01.json');
  });

  it('die neuesten je Art bleiben, auch wenn sie alt sind (letzter Rückweg)', () => {
    const dir = dataDir();
    for (const d of [ago(500), ago(600)]) put(dir, `vor-update-v28-${d}.json`);
    expect(pruneOneTimeCopies(dir, now)).toEqual([]);
  });

  it('läuft bei der täglichen Sicherung mit', () => {
    const dir = dataDir();
    for (const d of [1, 2, 3, 4].map((n) => ago(ONE_TIME_DAYS + n))) put(dir, `vor-update-v30-${d}.json`);
    writeFileSync(join(dir, 'db.json'), '{}');
    dailyBackup(dir, join(dir, 'db.json'), now);
    expect(readdirSync(backupDir(dir)).filter((n) => n.startsWith('vor-update'))).toHaveLength(ONE_TIME_KEEP);
  });

  it('beiseitegelegte Schlüssel ohne Kopie daneben (Zurückspielen in einen leeren Ordner) werden auch aufgeräumt', () => {
    const dir = dataDir();
    for (const d of [ago(1), ago(90), ago(100), ago(110)]) writeFileSync(join(dir, `secret.key.vor-wiederherstellung-${d}`), 'k');
    expect(pruneOneTimeCopies(dir, now)).toEqual([`secret.key.vor-wiederherstellung-${ago(110)}`]);
  });
});
