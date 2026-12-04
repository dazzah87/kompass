// Sicherung an einem zweiten Ort (z. B. iCloud Drive, USB-Stick): je Tag eine Datei, stündlich aufgefrischt, verschlüsselt (AES-256-GCM, Schlüssel per scrypt
// aus BACKUP_PASSWORD). Stirbt die Festplatte des Macs, bleiben die Familiendaten erhalten. Ohne BACKUP_DIR: aus.
// Wiederherstellen: npm run restore -- <datei>   (server/restore-cli.ts)
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { BackupStatus } from '../shared/problems.ts';

const MAGIC = Buffer.from('KOMPASS1');
export const KEEP_OFFSITE = 30;
export const MIN_PASSWORD = 12;
/** Die Tageskopie wird höchstens so oft aufgefrischt (nicht bei jedem Speichern – schont iCloud & Co.) */
export const REFRESH_MS = 3600_000;
const NAME = /^kompass-\d{4}-\d{2}-\d{2}\.json\.enc$/;
const key = (password: string, salt: Buffer) => scryptSync(password, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });

/** Aufbau: KOMPASS1 | Salz (16) | IV (12) | Prüfwert (16) | verschlüsselte Daten */
export function encrypt(plain: Buffer, password: string): Buffer {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(password, salt), iv);
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), body]);
}

export function decrypt(blob: Buffer, password: string): Buffer {
  if (blob.length < 52 || !blob.subarray(0, 8).equals(MAGIC)) throw new Error('Das ist keine verschlüsselte Kompass-Sicherung');
  const salt = blob.subarray(8, 24), iv = blob.subarray(24, 36), tag = blob.subarray(36, 52);
  try {
    const d = createDecipheriv('aes-256-gcm', key(password, salt), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(blob.subarray(52)), d.final()]);
  } catch {
    throw new Error('Falsches Passwort oder beschädigte Datei');
  }
}

let lastError: string | null = null;

const config = () => {
  const dir = process.env.BACKUP_DIR?.trim();
  return dir ? { dir: resolve(dir), password: process.env.BACKUP_PASSWORD ?? '' } : null;
};
const today = (now: Date) => now.toLocaleDateString('sv-SE');

export function listOffsite(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).filter((f) => NAME.test(f)).sort().reverse() : [];
}

/** Eine verschlüsselte Kopie je Tag am zweiten Ort, höchstens stündlich aufgefrischt (Stand des Tages);
 *  Fehler landen im Status (Hinweis in den Einstellungen). */
export function offsiteBackup(dbFile: string, now = new Date()): string | null {
  const cfg = config();
  if (!cfg || !existsSync(dbFile)) return null;
  try {
    if (cfg.password.length < MIN_PASSWORD) throw new Error(`BACKUP_PASSWORD fehlt oder ist kürzer als ${MIN_PASSWORD} Zeichen`);
    // Den Ordner selbst nicht anlegen: fehlt er (z. B. USB-Stick abgezogen), soll das auffallen
    if (!existsSync(cfg.dir)) throw new Error(`Ordner für die Sicherung fehlt: ${cfg.dir}`);
    const file = join(cfg.dir, `kompass-${today(now)}.json.enc`);
    if (existsSync(file) && now.getTime() - statSync(file).mtimeMs < REFRESH_MS) { lastError = null; return null; }
    writeFileSync(file, encrypt(readFileSync(dbFile), cfg.password), { mode: 0o600 });
    for (const old of listOffsite(cfg.dir).slice(KEEP_OFFSITE)) unlinkSync(join(cfg.dir, old));
    lastError = null;
    return file;
  } catch (e) {
    lastError = (e as Error).message;
    return null;
  }
}

export function offsiteStatus(): BackupStatus {
  const cfg = config();
  if (!cfg) return { configured: false, dir: null, lastOkAt: null, lastError: null };
  const newest = listOffsite(cfg.dir)[0];
  const lastOkAt = newest ? new Date(statSync(join(cfg.dir, newest)).mtimeMs).toISOString() : null;
  return { configured: true, dir: cfg.dir, lastOkAt, lastError };
}

/** Ordner für die Sicherung anlegen (nur für Tests/Einrichtung) */
export const ensureDir = (dir: string) => mkdirSync(dir, { recursive: true, mode: 0o700 });
