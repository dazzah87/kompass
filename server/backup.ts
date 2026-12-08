// Automatische Sicherungen von data/db.json (taeglich, 14 Tage) und Wiederherstellung bei defekter Datei.
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { today as localToday } from './config.ts';

/** Automatische Sicherungen von db.json: eine pro Tag, die neuesten KEEP bleiben. */
export const KEEP_BACKUPS = 14;
const NAME = /^db-\d{4}-\d{2}-\d{2}\.json$/;

export const backupDir = (dataDir: string) => join(dataDir, 'backups');

/** Ortsdatum im Haushalt (TZ), z. B. 2026-12-04 */
const today = (now: Date) => localToday(now);

/** Sichert db.json einmal pro Tag (erster Aufruf des Tages) und raeumt alte Sicherungen auf. */
export function dailyBackup(dataDir: string, dbFile: string, now = new Date()): string | null {
  if (!existsSync(dbFile)) return null;
  const dir = backupDir(dataDir);
  const file = join(dir, `db-${today(now)}.json`);
  if (existsSync(file)) return null;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  copySafely(dbFile, file);
  for (const old of listBackups(dataDir).slice(KEEP_BACKUPS)) unlinkSync(join(dir, old));
  return file;
}

/** Einmalige Kopie vor dem Anheben des Datenstands (wird nicht automatisch geloescht). */
export function backupBeforeMigration(dataDir: string, dbFile: string, fromVersion: number): string {
  const dir = backupDir(dataDir);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `vor-update-v${fromVersion}-${Date.now()}.json`);
  copySafely(dbFile, file);
  return file;
}

/** Erst vollständig in eine Zwischendatei, dann umbenennen: bricht das Kopieren ab (Platte voll),
 *  bleibt keine halbe Sicherung liegen, die den Tag als „schon gesichert“ markiert. */
function copySafely(from: string, to: string) {
  const tmp = `${to}.tmp`;
  copyFileSync(from, tmp);
  chmodSync(tmp, 0o600); // enthaelt Passwort-Hashes
  renameSync(tmp, to);
}

/** Sicherungen, neueste zuerst */
export function listBackups(dataDir: string): string[] {
  const dir = backupDir(dataDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => NAME.test(f)).sort().reverse();
}

/** Zeitpunkt der neuesten täglichen Sicherung (Änderungszeit der Datei) – oder null, wenn es noch keine gibt */
export function latestBackupAt(dataDir: string): string | null {
  const f = listBackups(dataDir)[0];
  if (!f) return null;
  try { return statSync(join(backupDir(dataDir), f)).mtime.toISOString(); } catch { return null; }
}

/** Neueste lesbare Sicherung (fuer eine defekte db.json) – oder null */
export function latestReadableBackup(dataDir: string): { file: string; data: unknown } | null {
  for (const f of listBackups(dataDir)) {
    const file = join(backupDir(dataDir), f);
    try { return { file, data: JSON.parse(readFileSync(file, 'utf8')) }; } catch { /* naechste probieren */ }
  }
  return null;
}
