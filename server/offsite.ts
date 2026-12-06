// Sicherung an einem zweiten Ort (z. B. iCloud Drive, USB-Stick): db.json + Fotos, je Tag eine Datei, stündlich aufgefrischt, verschlüsselt (AES-256-GCM, Schlüssel per scrypt
// aus BACKUP_PASSWORD). Stirbt die Festplatte des Macs, bleiben die Familiendaten erhalten. Ohne BACKUP_DIR: aus.
// Wiederherstellen: npm run restore -- <datei>   (server/restore-cli.ts)
import { createCipheriv, createDecipheriv, randomBytes, scrypt, scryptSync, type BinaryLike } from 'node:crypto';
import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pack } from './bundle.ts';
import type { BackupStatus } from '../shared/problems.ts';

const MAGIC = Buffer.from('KOMPASS1');
export const KEEP_OFFSITE = 30;
export const MIN_PASSWORD = 12;
/** Die Tageskopie wird höchstens so oft aufgefrischt (nicht bei jedem Speichern – schont iCloud & Co.) */
export const REFRESH_MS = 3600_000;
const NAME = /^kompass-\d{4}-\d{2}-\d{2}\.json\.enc$/;
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const key = (password: string, salt: Buffer) => scryptSync(password, salt, 32, SCRYPT);
/** Schlüssel im Hintergrund ableiten (~80 ms) – der Server bleibt dabei ansprechbar */
const keyAsync = (password: BinaryLike, salt: Buffer) =>
  new Promise<Buffer>((ok, fail) => scrypt(password, salt, 32, SCRYPT, (err, k) => (err ? fail(err) : ok(k))));

/** Aufbau: KOMPASS1 | Salz (16) | IV (12) | Prüfwert (16) | verschlüsselte Daten */
export async function encrypt(plain: Buffer, password: string): Promise<Buffer> {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', await keyAsync(password, salt), iv);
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

let busy: Promise<string | null> | null = null;

/** Eine verschlüsselte Kopie je Tag am zweiten Ort, höchstens stündlich aufgefrischt (Stand des Tages).
 *  Läuft im Hintergrund (blockiert das Speichern nicht); Fehler landen im Status (Hinweis in den Einstellungen). */
export function offsiteBackup(dbFile: string, now = new Date()): Promise<string | null> {
  busy ??= write(dbFile, now).finally(() => { busy = null; });
  return busy;
}

let later: NodeJS.Timeout | null = null;
/** Einmal nachholen (höchstens ein Zeitgeber gleichzeitig; hält den Prozess nicht am Leben) */
function refreshLater(dbFile: string, ms: number) {
  if (later) return;
  later = setTimeout(() => { later = null; void offsiteBackup(dbFile); }, ms + 1000);
  later.unref();
}

/** Für Tests: geplantes Nachholen verwerfen */
export const cancelRefresh = () => { if (later) clearTimeout(later); later = null; };

/** Für Tests: auf eine laufende Sicherung warten */
export const offsiteSettled = () => busy ?? Promise.resolve(null);

async function write(dbFile: string, now: Date): Promise<string | null> {
  const cfg = config();
  if (!cfg || !existsSync(dbFile)) return null;
  try {
    if (cfg.password.length < MIN_PASSWORD) throw new Error(`BACKUP_PASSWORD fehlt oder ist kürzer als ${MIN_PASSWORD} Zeichen`);
    // Den Ordner selbst nicht anlegen: fehlt er (z. B. USB-Stick abgezogen), soll das auffallen
    if (!existsSync(cfg.dir)) throw new Error(`Ordner für die Sicherung fehlt: ${cfg.dir}`);
    const file = join(cfg.dir, `kompass-${today(now)}.json.enc`);
    if (existsSync(file)) {
      const age = now.getTime() - (await stat(file)).mtimeMs;
      // Noch frisch: nicht jetzt, aber sobald die Stunde um ist – sonst fehlen die letzten Änderungen des Tages
      if (age < REFRESH_MS) { lastError = null; refreshLater(dbFile, REFRESH_MS - age); return null; }
    }
    // Erst vollständig in eine Zwischendatei, dann in einem Schritt umbenennen: bricht das Schreiben ab
    // (Strom weg, Absturz), bleibt die bisherige Tageskopie heil
    const tmp = `${file}.tmp`;
    // Mit den Personenfotos (data/photos/ neben db.json) – sonst wären sie bei einem Plattenschaden weg
    const plain = Buffer.from(pack(await readFile(dbFile, 'utf8'), join(dirname(dbFile), 'photos')));
    await writeFile(tmp, await encrypt(plain, cfg.password), { mode: 0o600 });
    await rename(tmp, file);
    for (const old of listOffsite(cfg.dir).slice(KEEP_OFFSITE)) await unlink(join(cfg.dir, old));
    lastError = null;
    return file;
  } catch (e) {
    if (lastError !== (e as Error).message) console.error('Sicherung am zweiten Ort fehlgeschlagen:', (e as Error).message);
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

