// Sicherung zurückspielen (lokale data/backups/*.json oder verschlüsselte *.json.enc vom zweiten Ort).
// Prüft vorher, dass die Datei lesbar und ladbar ist; die aktuelle db.json wird vorher beiseitegelegt.
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { backupDir } from './backup.ts';
import { migrate } from './migrations.ts';
import { decrypt } from './offsite.ts';

export interface RestoreResult { from: string; savedCurrentAs: string | null; version: number; members: number; events: number }

export function restoreBackup(file: string, dataDir: string, password = ''): RestoreResult {
  if (!existsSync(file)) throw new Error(`Datei nicht gefunden: ${file}`);
  const raw = readFileSync(file);
  const text = file.endsWith('.enc') ? decrypt(raw, password).toString('utf8') : raw.toString('utf8');
  let data: Record<string, unknown>;
  try { data = JSON.parse(text); } catch { throw new Error('Die Sicherung ist keine gültige Kompass-Datei'); }
  if (!data || typeof data.version !== 'number' || !Array.isArray(data.members)) throw new Error('Die Sicherung ist keine gültige Kompass-Datei');
  // Probelauf: lässt sie sich auf den aktuellen Stand heben? (auf einer Kopie)
  const db = migrate(structuredClone(data) as never);
  const dbFile = join(dataDir, 'db.json');
  let savedCurrentAs: string | null = null;
  if (existsSync(dbFile)) {
    mkdirSync(backupDir(dataDir), { recursive: true, mode: 0o700 });
    savedCurrentAs = join(backupDir(dataDir), `vor-wiederherstellung-${Date.now()}.json`);
    copyFileSync(dbFile, savedCurrentAs);
    chmodSync(savedCurrentAs, 0o600);
  }
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  writeFileSync(dbFile, text, { mode: 0o600 });
  return { from: file, savedCurrentAs, version: db.version, members: db.members.length, events: db.events.length };
}
