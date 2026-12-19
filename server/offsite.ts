// Sicherung an einem zweiten Ort (z. B. iCloud Drive, USB-Stick): db.json + Fotos, je Tag eine Datei, stündlich aufgefrischt, verschlüsselt (AES-256-GCM, Schlüssel per scrypt
// aus BACKUP_PASSWORD, Werte nach OWASP; ältere Dateien mit schwächeren Werten bleiben lesbar). Stirbt die Festplatte des Macs, bleiben die Familiendaten erhalten. Ohne BACKUP_DIR: aus.
// Wiederherstellen: npm run restore -- <datei>   (server/restore-cli.ts)
import { chmod, readFile, rename, stat, unlink } from 'node:fs/promises';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { packParts } from './bundle.ts';
import { encryptToFile } from './offsiteCrypto.ts';
import { keyText } from './secretBox.ts';
import { today } from './config.ts';
import { newestFirst } from './backup.ts';
import type { BackupStatus } from '../shared/problems.ts';

export { decrypt, encrypt, KDF, setOffsiteTestCost } from './offsiteCrypto.ts';

export const KEEP_OFFSITE = 30;
export const MIN_PASSWORD = 12;
/** Die Tageskopie wird höchstens so oft aufgefrischt (nicht bei jedem Speichern – schont iCloud & Co.) */
export const REFRESH_MS = 3600_000;
const NAME = /^kompass-\d{4}-\d{2}-\d{2}\.json\.enc$/;
let lastError: string | null = null;

const config = () => {
  const dir = process.env.BACKUP_DIR?.trim();
  return dir ? { dir: resolve(dir), password: process.env.BACKUP_PASSWORD ?? '' } : null;
};

/** Kopien am zweiten Ort, neueste zuerst (Zukunftsdaten einer falsch gehenden Uhr zuletzt, siehe newestFirst) */
export function listOffsite(dir: string, now = new Date()): string[] {
  return existsSync(dir)
    ? newestFirst(
        readdirSync(dir).filter((f) => NAME.test(f)),
        now,
      )
    : [];
}

/** Alte Tageskopien wegräumen. Scheitert das, ist die neue Sicherung trotzdem da – nur ins Protokoll, kein Fehler
 *  am Zahnrad (sonst hieße es „Sicherung klappt nicht“, obwohl sie gerade geklappt hat). */
async function pruneOld(dir: string, now: Date) {
  for (const old of listOffsite(dir, now).slice(KEEP_OFFSITE)) {
    try {
      await unlink(join(dir, old));
    } catch (e) {
      console.warn(`Alte Sicherung ${old} ließ sich nicht löschen:`, (e as Error).message);
    }
  }
}

let busy: Promise<string | null> | null = null;

/** Eine verschlüsselte Kopie je Tag am zweiten Ort, höchstens stündlich aufgefrischt (Stand des Tages).
 *  Läuft im Hintergrund (blockiert das Speichern nicht); Fehler landen im Status (Hinweis in den Einstellungen). */
export function offsiteBackup(dbFile: string, now = new Date()): Promise<string | null> {
  busy ??= write(dbFile, now).finally(() => {
    busy = null;
  });
  return busy;
}

let later: NodeJS.Timeout | null = null;
/** Einmal nachholen (höchstens ein Zeitgeber gleichzeitig; hält den Prozess nicht am Leben) */
function refreshLater(dbFile: string, ms: number) {
  if (later) return;
  later = setTimeout(() => {
    later = null;
    void offsiteBackup(dbFile);
  }, ms + 1000);
  later.unref();
}

/** Für Tests: geplantes Nachholen verwerfen */
export const cancelRefresh = () => {
  if (later) clearTimeout(later);
  later = null;
};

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
      if (age < REFRESH_MS) {
        lastError = null;
        refreshLater(dbFile, REFRESH_MS - age);
        return null;
      }
    }
    // Erst vollständig in eine Zwischendatei, dann in einem Schritt umbenennen: bricht das Schreiben ab
    // (Strom weg, Absturz), bleibt die bisherige Tageskopie heil
    const tmp = `${file}.tmp`;
    // Mit den Personenfotos (data/photos/ neben db.json) – sonst wären sie bei einem Plattenschaden weg
    const parts = packParts(await readFile(dbFile, 'utf8'), join(dirname(dbFile), 'photos'), keyText(dirname(dbFile)));
    try {
      await encryptToFile(parts, cfg.password, tmp); // Stück für Stück: viele Fotos füllen nicht den Speicher
      // Gruppe darf lesen (Abholen durch einen anderen Rechner, Gruppe „kompass-sicherung“ – scripts/install-linux-service.sh).
      // Ausdrücklich setzen: die UMask des Dienstes (0077) nähme das Leserecht beim Anlegen sonst wieder weg. Inhalt ist verschlüsselt.
      await chmod(tmp, 0o640);
      await rename(tmp, file);
    } catch (e) {
      // halbe Zwischendatei nicht liegen lassen (voller USB-Stick: sonst bleibt dort Müll in voller Größe)
      await unlink(tmp).catch(() => {});
      throw e;
    }
    await pruneOld(cfg.dir, now);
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
  try {
    // Ordner unlesbar (z. B. kein Zugriff, Datei statt Ordner): als Fehler melden, nicht die ganze Statusabfrage scheitern lassen
    const newest = listOffsite(cfg.dir)[0];
    return {
      configured: true,
      dir: cfg.dir,
      lastOkAt: newest ? new Date(statSync(join(cfg.dir, newest)).mtimeMs).toISOString() : null,
      lastError,
    };
  } catch (e) {
    return { configured: true, dir: cfg.dir, lastOkAt: null, lastError: `Ordner für die Sicherung nicht lesbar: ${(e as Error).message}` };
  }
}
