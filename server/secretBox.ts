// Zugangsdaten verbundener Kalender (Tokens, App-Passwörter) verschlüsselt in db.json und den täglichen Sicherungen –
// ebenso Kalender-Links (server/calendarSeal.ts), Plex und Cookidoo.
// Schlüssel: data/secret.key (zufällig, nur für den Besitzer lesbar). Er liegt NICHT in data/backups – eine kopierte
// db.json oder Tagessicherung allein verrät also keine Zugänge. Die Sicherung am zweiten Ort (selbst verschlüsselt)
// nimmt ihn mit, damit verbundene Konten nach dem Zurückspielen weiter funktionieren.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SyncAccountPrivate } from '../shared/types.ts';
import { writeAtomic } from './writeAtomic.ts';

type Secret = SyncAccountPrivate['secret'];
const PREFIX = 'v1:';
export const KEY_FILE = 'secret.key';
const keys = new Map<string, Buffer>();
/** Nicht lesbare Zugangsdaten (fremder Schlüssel): verschlüsselter Text bleibt beim Speichern unverändert, bis das Konto
 *  neu verbunden wird – sonst wären sie mit dem ersten Speichern endgültig weg, auch wenn der richtige Schlüssel zurückkommt. */
const unreadable = new WeakMap<object, string>();

const parseKey = (text: string) => {
  const k = Buffer.from(text.trim(), 'base64');
  return k.length === 32 ? k : null;
};

/** Schlüssel lesen – oder beim ersten Mal anlegen */
export function secretKey(dataDir: string): Buffer {
  const known = keys.get(dataDir);
  if (known) return known;
  const file = join(dataDir, KEY_FILE);
  let key = existsSync(file) ? parseKey(readFileSync(file, 'utf8')) : null;
  if (!key) {
    if (existsSync(file))
      throw new Error(
        `${file} ist beschädigt – Kompass startet nicht, damit die Zugänge verbundener Kalender nicht verloren gehen. Datei aus einer Sicherung am zweiten Ort zurückholen oder löschen (dann Konten neu verbinden und Kalender-Links neu eintragen).`,
      );
    key = randomBytes(32);
    writeAtomic(file, key.toString('base64'));
  }
  keys.set(dataDir, key);
  return key;
}

/** Schlüssel als Text (für die Sicherung am zweiten Ort) – oder null, wenn es noch keinen gibt */
export const keyText = (dataDir: string): string | null => {
  const file = join(dataDir, KEY_FILE);
  const text = existsSync(file) ? readFileSync(file, 'utf8').trim() : null;
  return text && parseKey(text) ? text : null; // nie einen kaputten Schlüssel mitsichern
};

/** Schlüssel aus einer Sicherung übernehmen (Zurückspielen) */
export function writeKey(dataDir: string, text: string) {
  if (!parseKey(text)) throw new Error('Schlüssel in der Sicherung ist ungültig');
  writeAtomic(join(dataDir, KEY_FILE), text.trim());
  keys.delete(dataDir);
}

/** Schlüssel aus einer Sicherung prüfen, bevor etwas geschrieben wird (auch im Probelauf): ungültig ⇒ Fehler (sonst
 *  meldete der Probelauf „geklappt“, und das echte Zurückspielen bräche ab). Gibt zurück, wie viele verschlüsselte
 *  Kalender-Zugänge er NICHT öffnet – die müssten danach neu verbunden werden (kein Abbruch: Konten, die schon vorher
 *  „neu verbinden“ meldeten, sollen das Zurückspielen nicht verhindern). */
export function checkBackupKey(text: string, db: { accounts?: unknown; calendars?: unknown }): number {
  const key = parseKey(text);
  if (!key) throw new Error('Schlüssel in der Sicherung ist ungültig');
  const list = (v: unknown, field: string) => (Array.isArray(v) ? (v as Record<string, unknown>[]).map((x) => x?.[field]) : []);
  // Konten (Zugangsdaten) und Kalender-Links (server/calendarSeal.ts)
  const sealed = [...list(db.accounts, 'secret'), ...list(db.calendars, 'url')].filter(
    (s): s is string => typeof s === 'string' && s.startsWith(PREFIX),
  );
  return sealed.filter((s) => {
    try {
      open(s, key);
      return false;
    } catch {
      return true;
    }
  }).length;
}

const open = (stored: string, key: Buffer): Secret => {
  const raw = Buffer.from(stored.slice(PREFIX.length), 'base64');
  const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8')) as Secret;
};

export function seal(secret: Secret, key: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(JSON.stringify(secret), 'utf8'), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}

/** Entschlüsseln. Alter Klartext bleibt, wie er ist. Passt der Schlüssel nicht (Sicherung von einem anderen Rechner),
 *  ist das Konto ohne Zugang: es meldet „neu verbinden“, statt Kompass am Start zu hindern. */
export function unseal(
  stored: unknown,
  key: Buffer,
  what = 'Zugangsdaten eines Kontos nicht lesbar',
  fix = 'bitte das Konto neu verbinden',
): Secret {
  if (typeof stored !== 'string') return (stored ?? {}) as Secret;
  try {
    if (!stored.startsWith(PREFIX)) throw new Error('unbekanntes Format');
    return open(stored, key);
  } catch (e) {
    console.warn(`[sync] ${what} (${(e as Error).message}) – ${fix}`);
    return {};
  }
}

/** Einzelne Zugangsdaten zum Speichern verschlüsseln – nicht lesbare (fremder Schlüssel) bleiben als alter Text */
export const sealSecret = (secret: Secret, key: Buffer): string => unreadable.get(secret) ?? seal(secret, key);

/** Einzelne Zugangsdaten nach dem Laden öffnen (wie bei den Konten: nicht lesbar ⇒ leer, alter Text bleibt gemerkt) */
export function unsealSecret(stored: unknown, key: Buffer): Secret {
  const secret = unseal(stored, key);
  if (typeof stored === 'string' && !Object.keys(secret).length) unreadable.set(secret, stored);
  return secret;
}

/** So steht ein Konto in db.json: Zugangsdaten als verschlüsselter Text */
export type SealedAccount = Omit<SyncAccountPrivate, 'secret'> & { secret: string };
/** db.json-Text mit verschlüsselten Zugangsdaten (das Objekt im Speicher bleibt unverändert) */
export const sealAccounts = <T extends { accounts: SyncAccountPrivate[] }>(
  db: T,
  key: Buffer,
): Omit<T, 'accounts'> & { accounts: SealedAccount[] } => ({
  ...db,
  accounts: db.accounts.map((a) => ({ ...a, secret: sealSecret(a.secret, key) })),
});

/** Nach dem Laden: Zugangsdaten wieder im Klartext im Speicher */
export function unsealAccounts(db: { accounts?: unknown }, key: Buffer) {
  if (!Array.isArray(db.accounts)) return;
  // leeres Ergebnis aus verschlüsseltem Text = nicht lesbar ⇒ der (leere) Platzhalter bleibt an den alten Text gebunden
  for (const a of db.accounts as { secret?: unknown }[]) a.secret = unsealSecret(a.secret, key);
}
