// Sicherung zurückspielen (lokale data/backups/*.json oder verschlüsselte *.json.enc vom zweiten Ort, dort mit Fotos).
// Prüft vorher, dass die Datei lesbar und ladbar ist; die aktuelle db.json wird vorher beiseitegelegt.
// Probelauf (probe): nur prüfen, nichts schreiben – zum regelmäßigen Üben, auch während Kompass läuft.
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { backupDir } from './backup.ts';
import { unpack, writePhotos } from './bundle.ts';
import { assertNotNewer, migrate } from './migrations.ts';
import { decrypt } from './offsiteCrypto.ts';
import { checkBackupKey, KEY_FILE, keyText, writeKey } from './secretBox.ts';

/** lockedAccounts: Kalender-Zugänge und -Links, die der Schlüssel der Sicherung nicht öffnet (danach neu verbinden/eintragen) */
export interface RestoreResult {
  lockedAccounts: number;
  from: string;
  savedCurrentAs: string | null;
  savedPhotosAs: string | null;
  version: number;
  members: number;
  events: number;
  photos: number;
}

export function restoreBackup(file: string, dataDir: string, password = '', opts: { probe?: boolean } = {}): RestoreResult {
  if (!existsSync(file)) throw new Error(`Datei nicht gefunden: ${file}`);
  const raw = readFileSync(file);
  const { db: text, photos, key } = unpack(file.endsWith('.enc') ? decrypt(raw, password).toString('utf8') : raw.toString('utf8'));
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Die Sicherung ist keine gültige Kompass-Datei');
  }
  if (!data || typeof data.version !== 'number' || !Array.isArray(data.members))
    throw new Error('Die Sicherung ist keine gültige Kompass-Datei');
  // „Daten exportieren“ (GET /admin/export) ist keine Sicherung: ohne Passwörter und Zugänge könnte sich danach niemand anmelden
  if ('exportedAt' in data)
    throw new Error(
      'Das ist ein Datenexport, keine Sicherung (ohne Passwörter und Kalender-Zugänge). Bitte eine Datei aus data/backups/ oder vom zweiten Ort nehmen.',
    );
  assertNotNewer(data); // sonst würde Kompass danach gar nicht mehr starten
  const lockedAccounts = key ? checkBackupKey(key, data) : 0; // vor jedem Schreiben und auch im Probelauf
  // Lässt sie sich auf den aktuellen Stand heben? (auf einer Kopie)
  const db = migrate(structuredClone(data) as never);
  const result = {
    lockedAccounts,
    from: file,
    savedCurrentAs: null as string | null,
    savedPhotosAs: null as string | null,
    version: db.version,
    members: db.members.length,
    events: db.events.length,
    photos: Object.keys(photos).length,
  };
  if (opts.probe) return result;
  const dbFile = join(dataDir, 'db.json');
  const stamp = Date.now();
  if (existsSync(dbFile)) {
    mkdirSync(backupDir(dataDir), { recursive: true, mode: 0o700 });
    result.savedCurrentAs = join(backupDir(dataDir), `vor-wiederherstellung-${stamp}.json`);
    copyFileSync(dbFile, result.savedCurrentAs);
    chmodSync(result.savedCurrentAs, 0o600);
  }
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const photoSwap = replacePhotos(photos, dataDir, stamp);
  result.savedPhotosAs = photoSwap.saved;
  const oldKey = key ? keyText(dataDir) : null;
  let keySwapped = false;
  try {
    // In einem Schritt ersetzen: bricht das Schreiben ab, bleibt die bisherige db.json heil
    writeFileSync(`${dbFile}.tmp`, text, { mode: 0o600 });
    const fd = openSync(`${dbFile}.tmp`, 'r+');
    try {
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    } // auf die Platte, bevor umbenannt wird (Strom weg direkt danach)
    // Schlüssel zu den Zugangsdaten in dieser db.json – sonst müssten alle Kalender-Konten neu verbunden werden.
    // Erst nach der fertigen Zwischendatei und zusammen mit ihr: scheitert das Umbenennen, gilt wieder der alte Schlüssel.
    if (key) {
      saveKey(dataDir, key, stamp);
      keySwapped = true;
    }
    renameSync(`${dbFile}.tmp`, dbFile);
  } catch (e) {
    // Jeden Rückschritt einzeln: scheitert einer, laufen die anderen trotzdem, und der eigentliche Fehler bleibt der gemeldete
    const left: string[] = [];
    const undo = (what: string, step: () => void) => {
      try {
        step();
      } catch (u) {
        left.push(`${what}: ${(u as Error).message}`);
      }
    };
    if (keySwapped && oldKey) undo('Schlüssel', () => writeKey(dataDir, oldKey));
    undo('Fotos', () => photoSwap.undo()); // die bisherigen Fotos gehören zur bisherigen db.json
    undo('Zwischendatei', () => rmSync(`${dbFile}.tmp`, { force: true }));
    if (left.length)
      throw new Error(
        `${(e as Error).message} – Zurückrollen unvollständig (${left.join('; ')}). Bisherige Dateien liegen in ${backupDir(dataDir)} (vor-wiederherstellung-${stamp}).`,
        { cause: e },
      );
    throw e;
  }
  return result;
}

/** Sicherung mit Fotos: die bisherigen Fotos erst beiseitelegen (wie db.json), dann die aus der Sicherung schreiben –
 *  so bleibt kein altes Foto (z. B. .png neben dem zurückgespielten .jpg) übrig. Gibt den Ordner mit den bisherigen Fotos
 *  zurück und `undo`: legt sie wieder an ihren Platz (scheitert danach das Ersetzen der db.json). */
function replacePhotos(photos: Record<string, string>, dataDir: string, stamp: number): { saved: string | null; undo: () => void } {
  if (!Object.keys(photos).length) return { saved: null, undo: () => {} }; // alte Sicherung ohne Fotos: die vorhandenen bleiben
  const dir = join(dataDir, 'photos');
  let saved: string | null = null;
  if (existsSync(dir) && readdirSync(dir).length) {
    mkdirSync(backupDir(dataDir), { recursive: true, mode: 0o700 });
    saved = join(backupDir(dataDir), `vor-wiederherstellung-${stamp}-fotos`);
    renameSync(dir, saved);
  }
  const undo = () => {
    rmSync(dir, { recursive: true, force: true });
    if (saved) renameSync(saved, dir); // bisherige Fotos zurück an ihren Platz
  };
  try {
    writePhotos(photos, dir);
  } catch (e) {
    undo();
    throw e;
  }
  return { saved, undo };
}

/** Bisherigen Schlüssel beiseitelegen (passt zur beiseitegelegten db.json), dann den aus der Sicherung übernehmen.
 *  Nicht nach data/backups: dort soll nie ein Schlüssel neben den Sicherungen liegen. */
function saveKey(dataDir: string, key: string, stamp: number) {
  const file = join(dataDir, KEY_FILE);
  if (existsSync(file)) copyFileSync(file, `${file}.vor-wiederherstellung-${stamp}`);
  writeKey(dataDir, key);
}
