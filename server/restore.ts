// Sicherung zurückspielen (lokale data/backups/*.json oder verschlüsselte *.json.enc vom zweiten Ort, dort mit Fotos).
// Prüft vorher, dass die Datei lesbar und ladbar ist; die aktuelle db.json wird vorher beiseitegelegt.
// Probelauf (probe): nur prüfen, nichts schreiben – zum regelmäßigen Üben, auch während Kompass läuft.
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { backupDir } from './backup.ts';
import { unpack, writePhotos } from './bundle.ts';
import { migrate } from './migrations.ts';
import { decrypt } from './offsite.ts';
import { assertNotNewer } from './store.ts';

export interface RestoreResult { from: string; savedCurrentAs: string | null; version: number; members: number; events: number; photos: number }

export function restoreBackup(file: string, dataDir: string, password = '', opts: { probe?: boolean } = {}): RestoreResult {
  if (!existsSync(file)) throw new Error(`Datei nicht gefunden: ${file}`);
  const raw = readFileSync(file);
  const { db: text, photos } = unpack(file.endsWith('.enc') ? decrypt(raw, password).toString('utf8') : raw.toString('utf8'));
  let data: Record<string, unknown>;
  try { data = JSON.parse(text); } catch { throw new Error('Die Sicherung ist keine gültige Kompass-Datei'); }
  if (!data || typeof data.version !== 'number' || !Array.isArray(data.members)) throw new Error('Die Sicherung ist keine gültige Kompass-Datei');
  assertNotNewer(data); // sonst würde Kompass danach gar nicht mehr starten
  // Lässt sie sich auf den aktuellen Stand heben? (auf einer Kopie)
  const db = migrate(structuredClone(data) as never);
  const result = { from: file, savedCurrentAs: null as string | null, version: db.version, members: db.members.length, events: db.events.length, photos: Object.keys(photos).length };
  if (opts.probe) return result;
  const dbFile = join(dataDir, 'db.json');
  if (existsSync(dbFile)) {
    mkdirSync(backupDir(dataDir), { recursive: true, mode: 0o700 });
    result.savedCurrentAs = join(backupDir(dataDir), `vor-wiederherstellung-${Date.now()}.json`);
    copyFileSync(dbFile, result.savedCurrentAs);
    chmodSync(result.savedCurrentAs, 0o600);
  }
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  writePhotos(photos, join(dataDir, 'photos'));
  // In einem Schritt ersetzen: bricht das Schreiben ab, bleibt die bisherige db.json heil
  writeFileSync(`${dbFile}.tmp`, text, { mode: 0o600 });
  renameSync(`${dbFile}.tmp`, dbFile);
  return result;
}
