import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { backupDir, dailyBackup, KEEP_BACKUPS, listBackups } from './backup';
import { DB_VERSION, getDb, initStore, seed } from './store';

const tmp = () => mkdtempSync(join(tmpdir(), 'kompass-backup-'));

describe('automatische Sicherungen', () => {
  it('sichert einmal pro Tag, nur für den Besitzer lesbar, und behält die neuesten 14', () => {
    const dir = tmp();
    const db = join(dir, 'db.json');
    writeFileSync(db, '{}', { mode: 0o600 });
    expect(dailyBackup(dir, db, new Date('2026-12-01T10:00:00'))).toMatch(/db-2026-12-01\.json$/);
    expect(dailyBackup(dir, db, new Date('2026-12-01T18:00:00'))).toBeNull(); // gleicher Tag
    expect(statSync(join(backupDir(dir), 'db-2026-12-01.json')).mode & 0o777).toBe(0o600);
    for (let d = 2; d <= 20; d++) dailyBackup(dir, db, new Date(`2026-12-${String(d).padStart(2, '0')}T10:00:00`));
    const list = listBackups(dir);
    expect(list).toHaveLength(KEEP_BACKUPS);
    expect(list[0]).toBe('db-2026-12-20.json');
    expect(list.at(-1)).toBe('db-2026-12-07.json');
  });

  it('defekte db.json: letzte lesbare Sicherung wird wiederhergestellt', () => {
    const dir = tmp();
    mkdirSync(backupDir(dir), { recursive: true });
    writeFileSync(join(backupDir(dir), 'db-2026-12-02.json'), JSON.stringify({ ...seed(), settings: { ...seed().settings, familyName: 'Familie Nutzer 1' } }));
    writeFileSync(join(backupDir(dir), 'db-2026-12-03.json'), '{ kaputt'); // neueste, aber unlesbar
    writeFileSync(join(dir, 'db.json'), '{ ebenfalls kaputt');
    initStore(dir);
    expect(getDb().settings.familyName).toBe('Familie Nutzer 1');
    expect(readdirSync(dir).some((f) => f.startsWith('db.json.broken-'))).toBe(true);
  });

  it('Daten aus einer neueren Version: Start wird verweigert, Datei bleibt unangetastet', () => {
    const dir = tmp();
    const content = JSON.stringify({ ...seed(), version: DB_VERSION + 1 });
    writeFileSync(join(dir, 'db.json'), content);
    expect(() => initStore(dir)).toThrow(/neueren Kompass-Version/);
    expect(readFileSync(join(dir, 'db.json'), 'utf8')).toBe(content);
    expect(readdirSync(dir).some((f) => f.includes('broken'))).toBe(false);
  });

  it('vor einem Update des Datenstands wird eine Kopie abgelegt', () => {
    const dir = tmp();
    writeFileSync(join(dir, 'db.json'), JSON.stringify({ ...seed(), version: DB_VERSION - 1, holidayCache: null }));
    initStore(dir);
    expect(getDb().version).toBe(DB_VERSION);
    expect(readdirSync(backupDir(dir)).some((f) => f.startsWith(`vor-update-v${DB_VERSION - 1}-`))).toBe(true);
    expect(existsSync(join(dir, 'db.json'))).toBe(true);
  });
});
