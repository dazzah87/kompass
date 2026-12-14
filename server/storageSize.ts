// Größe der Datenbank und der Ablagen für Einstellungen → Zustand (Regeln/Namen: shared/storage.ts).
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { StoragePart, StorageStatus } from '../shared/storage.ts';
import { backupDir } from './backup.ts';
import type { Db } from './schema.ts';
import { DATA_DIR, getDb } from './store.ts';

/** Größe je Teil (so, wie er in db.json steht), größte zuerst */
export function measureParts(db: Db): StoragePart[] {
  return Object.entries(db)
    .map(([key, v]: [string, unknown]) => ({
      key,
      bytes: Buffer.byteLength(JSON.stringify(v) ?? ''),
      count: Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : null,
    }))
    .sort((a, b) => b.bytes - a.bytes);
}

/** Summe der Dateien eines Ordners (ohne Unterordner); fehlt er, 0 */
export function folderBytes(dir: string): number {
  if (!existsSync(dir)) return 0;
  let sum = 0;
  for (const f of readdirSync(dir, { withFileTypes: true })) if (f.isFile()) sum += statSync(join(dir, f.name)).size;
  return sum;
}

export function storageStatus(dir = DATA_DIR): StorageStatus {
  const file = join(dir, 'db.json');
  return {
    dbBytes: existsSync(file) ? statSync(file).size : 0,
    parts: measureParts(getDb()),
    backupsBytes: folderBytes(backupDir(dir)),
    tilesBytes: folderBytes(join(dir, 'tiles')),
  };
}
