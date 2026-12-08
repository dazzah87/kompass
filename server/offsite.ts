// Sicherung an einem zweiten Ort (z. B. iCloud Drive, USB-Stick): db.json + Fotos, je Tag eine Datei, stündlich aufgefrischt, verschlüsselt (AES-256-GCM, Schlüssel per scrypt
// aus BACKUP_PASSWORD, Werte nach OWASP; ältere Dateien mit schwächeren Werten bleiben lesbar). Stirbt die Festplatte des Macs, bleiben die Familiendaten erhalten. Ohne BACKUP_DIR: aus.
// Wiederherstellen: npm run restore -- <datei>   (server/restore-cli.ts)
import { createCipheriv, createDecipheriv, randomBytes, scrypt, scryptSync, type BinaryLike } from 'node:crypto';
import { readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pack } from './bundle.ts';
import { limited } from './passwords.ts';
import { keyText } from './secretBox.ts';
import { today } from './config.ts';
import type { BackupStatus } from '../shared/problems.ts';

export const KEEP_OFFSITE = 30;
export const MIN_PASSWORD = 12;
/** Die Tageskopie wird höchstens so oft aufgefrischt (nicht bei jedem Speichern – schont iCloud & Co.) */
export const REFRESH_MS = 3600_000;
const NAME = /^kompass-\d{4}-\d{2}-\d{2}\.json\.enc$/;
type Cost = { N: number; r: number; p: number };
/** OWASP (Password Storage Cheat Sheet): N=2^17 (128 MiB), r=8, p=1 */
export const KDF: Cost = { N: 2 ** 17, r: 8, p: 1 };
let cost = KDF;
/** Nur für Tests (server/test-setup.ts): kleinere Werte, damit viele Sicherungen in Tests schnell gehen */
export const setOffsiteTestCost = (c: Cost | null = null) => {
  if (process.env.NODE_ENV !== 'test') throw new Error('Nur in Tests');
  cost = c ?? KDF;
};
/** Format 1 (bis 0.2): feste, schwächere Werte – nur noch zum Lesen */
const V1 = { magic: Buffer.from('KOMPASS1'), cost: { N: 2 ** 15, r: 8, p: 1 } };
/** Format 2: Werte stehen in der Datei (und sind über den Prüfwert gegen Ändern geschützt) – später erhöhbar */
const V2 = Buffer.from('KOMPASS2');
/** Obergrenze beim Lesen: eine manipulierte Datei soll nicht Gigabytes Speicher anfordern */
const MAX_LOG_N = 18;
const opts = (c: Cost) => ({ ...c, maxmem: 2 * 128 * c.N * c.r + 1024 * 1024 }); // scrypt braucht ~128·N·r Byte
const key = (password: string, salt: Buffer, c: Cost) => scryptSync(password, salt, 32, opts(c));
/** Schlüssel im Hintergrund ableiten (~0,3 s) – der Server bleibt dabei ansprechbar */
const keyAsync = (password: BinaryLike, salt: Buffer, c: Cost) =>
  limited(() => new Promise<Buffer>((ok, fail) => scrypt(password, salt, 32, opts(c), (err, k) => (err ? fail(err) : ok(k)))));

/** Aufbau: KOMPASS2 | log2(N), r, p (je 1 Byte) | Salz (16) | IV (12) | Prüfwert (16) | verschlüsselte Daten.
 *  Kopf (Kennung + Werte) ist als „zusätzliche Daten“ im Prüfwert enthalten. */
export async function encrypt(plain: Buffer, password: string, c: Cost = cost): Promise<Buffer> {
  const head = Buffer.concat([V2, Buffer.from([Math.log2(c.N), c.r, c.p])]);
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', await keyAsync(password, salt, c), iv);
  cipher.setAAD(head);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([head, salt, iv, cipher.getAuthTag(), body]);
}

/** Kopf lesen: Format 1 (alt, feste Werte) oder 2 (Werte in der Datei) */
function header(blob: Buffer): { cost: Cost; at: number; aad: Buffer | null } {
  const magic = blob.subarray(0, 8);
  if (blob.length >= 52 && magic.equals(V1.magic)) return { cost: V1.cost, at: 8, aad: null };
  if (blob.length >= 55 && magic.equals(V2)) {
    const [logN, r, p] = blob.subarray(8, 11);
    if (logN! < 10 || logN! > MAX_LOG_N || r! < 1 || r! > 16 || p! < 1 || p! > 4) throw new Error('Unbekannte Schlüssel-Einstellungen in der Sicherung');
    return { cost: { N: 2 ** logN!, r: r!, p: p! }, at: 11, aad: blob.subarray(0, 11) };
  }
  throw new Error('Das ist keine verschlüsselte Kompass-Sicherung');
}

export function decrypt(blob: Buffer, password: string): Buffer {
  const { cost, at, aad } = header(blob);
  const salt = blob.subarray(at, at + 16), iv = blob.subarray(at + 16, at + 28), tag = blob.subarray(at + 28, at + 44);
  try {
    const d = createDecipheriv('aes-256-gcm', key(password, salt, cost), iv);
    if (aad) d.setAAD(aad);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(blob.subarray(at + 44)), d.final()]);
  } catch {
    throw new Error('Falsches Passwort oder beschädigte Datei');
  }
}

let lastError: string | null = null;

const config = () => {
  const dir = process.env.BACKUP_DIR?.trim();
  return dir ? { dir: resolve(dir), password: process.env.BACKUP_PASSWORD ?? '' } : null;
};

export function listOffsite(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).filter((f) => NAME.test(f)).sort().reverse() : [];
}

/** Alte Tageskopien wegräumen. Scheitert das, ist die neue Sicherung trotzdem da – nur ins Protokoll, kein Fehler
 *  am Zahnrad (sonst hieße es „Sicherung klappt nicht“, obwohl sie gerade geklappt hat). */
async function pruneOld(dir: string) {
  for (const old of listOffsite(dir).slice(KEEP_OFFSITE)) {
    try { await unlink(join(dir, old)); } catch (e) { console.warn(`Alte Sicherung ${old} ließ sich nicht löschen:`, (e as Error).message); }
  }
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
    const plain = Buffer.from(pack(await readFile(dbFile, 'utf8'), join(dirname(dbFile), 'photos'), keyText(dirname(dbFile))));
    await writeFile(tmp, await encrypt(plain, cfg.password), { mode: 0o600 });
    await rename(tmp, file);
    await pruneOld(cfg.dir);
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
  try { // Ordner unlesbar (z. B. kein Zugriff, Datei statt Ordner): als Fehler melden, nicht die ganze Statusabfrage scheitern lassen
    const newest = listOffsite(cfg.dir)[0];
    return { configured: true, dir: cfg.dir, lastOkAt: newest ? new Date(statSync(join(cfg.dir, newest)).mtimeMs).toISOString() : null, lastError };
  } catch (e) { return { configured: true, dir: cfg.dir, lastOkAt: null, lastError: `Ordner für die Sicherung nicht lesbar: ${(e as Error).message}` }; }
}

