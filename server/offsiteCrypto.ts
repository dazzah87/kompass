// Verschlüsselung der Sicherung am zweiten Ort (server/offsite.ts): AES-256-GCM, Schlüssel per scrypt aus BACKUP_PASSWORD.
import { createCipheriv, createDecipheriv, randomBytes, type BinaryLike } from 'node:crypto';
import { open } from 'node:fs/promises';
import { scryptAsync, scryptBlocking, type Cost } from './kdf.ts';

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
const key = (password: string, salt: Buffer, c: Cost) => scryptBlocking(password, salt, 32, c);
/** Schlüssel im Hintergrund ableiten (~0,3 s) – der Server bleibt dabei ansprechbar */
const keyAsync = (password: BinaryLike, salt: Buffer, c: Cost) => scryptAsync(password, salt, 32, c);

/** Aufbau: KOMPASS2 | log2(N), r, p (je 1 Byte) | Salz (16) | IV (12) | Prüfwert (16) | verschlüsselte Daten.
 *  Kopf (Kennung + Werte) ist als „zusätzliche Daten“ im Prüfwert enthalten. */
export async function encrypt(plain: Buffer, password: string, c: Cost = cost): Promise<Buffer> {
  const { start, cipher } = await begin(password, c);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([start, cipher.getAuthTag(), body]);
}

async function begin(password: string, c: Cost) {
  const head = Buffer.concat([V2, Buffer.from([Math.log2(c.N), c.r, c.p])]);
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', await keyAsync(password, salt, c), iv);
  cipher.setAAD(head);
  return { start: Buffer.concat([head, salt, iv]), cipher };
}

/** Wie encrypt, aber Stück für Stück direkt in eine Datei (nur für den Besitzer lesbar): der Inhalt liegt nie ganz im
 *  Speicher. Der Prüfwert steht vor den Daten – er wird erst zum Schluss an seine Stelle geschrieben. */
export async function encryptToFile(parts: Iterable<Buffer>, password: string, file: string, c: Cost = cost): Promise<void> {
  const { start, cipher } = await begin(password, c);
  const fh = await open(file, 'w', 0o600);
  try {
    await fh.write(Buffer.concat([start, Buffer.alloc(16)]));
    for (const p of parts) await fh.write(cipher.update(p));
    await fh.write(cipher.final());
    await fh.write(cipher.getAuthTag(), 0, 16, start.length);
    await fh.sync(); // erst ganz auf der Platte, dann umbenennen (Strom weg: sonst ersetzt evtl. eine halbe Datei die gute)
  } finally {
    await fh.close();
  }
}

/** Kopf lesen: Format 1 (alt, feste Werte) oder 2 (Werte in der Datei) */
function header(blob: Buffer): { cost: Cost; at: number; aad: Buffer | null } {
  const magic = blob.subarray(0, 8);
  if (blob.length >= 52 && magic.equals(V1.magic)) return { cost: V1.cost, at: 8, aad: null };
  if (blob.length >= 55 && magic.equals(V2)) {
    const [logN, r, p] = blob.subarray(8, 11);
    if (logN! < 10 || logN! > MAX_LOG_N || r! < 1 || r! > 16 || p! < 1 || p! > 4)
      throw new Error('Unbekannte Schlüssel-Einstellungen in der Sicherung');
    return { cost: { N: 2 ** logN!, r: r!, p: p! }, at: 11, aad: blob.subarray(0, 11) };
  }
  throw new Error('Das ist keine verschlüsselte Kompass-Sicherung');
}

export function decrypt(blob: Buffer, password: string): Buffer {
  const { cost, at, aad } = header(blob);
  const salt = blob.subarray(at, at + 16),
    iv = blob.subarray(at + 16, at + 28),
    tag = blob.subarray(at + 28, at + 44);
  try {
    const d = createDecipheriv('aes-256-gcm', key(password, salt, cost), iv);
    if (aad) d.setAAD(aad);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(blob.subarray(at + 44)), d.final()]);
  } catch {
    throw new Error('Falsches Passwort oder beschädigte Datei');
  }
}
