// Datenbank (eine JSON-Datei): laden, migrieren, gebuendelt und atomar speichern, Sicherungsstatus.
// Fachliches liegt daneben: Personen server/people.ts, Aufgaben-Pflege server/todoMaintenance.ts.
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import type { Topic } from '../shared/types.ts';
import { notify } from './bus.ts';
import { backupBeforeMigration, dailyBackup, latestReadableBackup } from './backup.ts';
import { offsiteBackup } from './offsite.ts';
import { assertNotNewer, migrate } from './migrations.ts';
import { DB_VERSION, seed, type Db } from './schema.ts';
import { writeAtomic } from './writeAtomic.ts';
import { sealAccounts, secretKey, unsealAccounts } from './secretBox.ts';
import { sealCookidoo, unsealCookidoo } from './cookidoo/seal.ts';
import { sealPlex, unsealPlex } from './plex/seal.ts';
import { sealCalendars, unsealCalendars } from './calendarSeal.ts';

export { assertNotNewer, migrate } from './migrations.ts';
export { DB_VERSION, nowIso, seed, uid, type Db, type Session } from './schema.ts';

let db: Db;
let dbFile = '';
let timer: NodeJS.Timeout | null = null;
/** Später-Speichern für reine Statusfelder (lastSync, lastOkAt, remindersCheckedAt) */
let lazyTimer: NodeJS.Timeout | null = null;
export let DATA_DIR = '';

/** Stammt der Stand aus einer neueren Kompass-Version? (dann bricht der Start unten laut ab, statt älter zu laden) */
function isNewer(raw: unknown): boolean {
  try {
    assertNotNewer(raw);
    return false;
  } catch {
    return true;
  }
}

/** Laedt (oder erzeugt) die Datenbank. Tests uebergeben ein eigenes Verzeichnis. */
export function initStore(dir = process.env.DATA_DIR ?? './data'): Db {
  restoredFrom = null;
  DATA_DIR = resolve(dir);
  dbFile = join(DATA_DIR, 'db.json');
  mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  if (existsSync(dbFile)) {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(dbFile, 'utf8'));
    } catch (e) {
      // Nur eine Sicherung, mit der Kompass wirklich starten kann: Umwandlung probeweise an einer Kopie – scheiterte sie erst
      // nach dem Beiseitelegen, startete der nächste Versuch mit leerer Familie (und überschriebe alle Sicherungen)
      const b = latestReadableBackup(DATA_DIR, (d) => {
        if (!isNewer(d)) migrate(structuredClone(d));
      });
      // Ohne lesbare Sicherung NICHT leer starten und die Datei liegen lassen: sonst startet der nächste Versuch
      // (launchd) mit leerer Familie, die auch die Sicherung am zweiten Ort überschreiben würde
      if (!b)
        throw new Error(
          'db.json ist defekt und es gibt keine lesbare Sicherung in data/backups/, mit der Kompass starten kann. Kompass startet nicht, damit nichts überschrieben wird. Zurückspielen: npm run restore -- <Sicherung vom zweiten Ort> (docs/SETUP-macOS.md)',
          { cause: e },
        );
      // Sicherung aus einer neueren Version: abbrechen, BEVOR die Datei beiseiteliegt – sonst startet der nächste Versuch leer
      assertNotNewer(b.data);
      renameSync(dbFile, `${dbFile}.broken-${Date.now()}`);
      console.error('db.json war defekt und wurde beiseitegelegt:', e);
      console.error(`Stelle die letzte Sicherung wieder her: ${b.file}`);
      restoredFrom = basename(b.file);
      raw = b.data;
    }
    // Erst NACH dem Lesen sichern: ein Fehler beim Sichern (Platte voll, Ordner gesperrt) darf die heile Datei nie beiseitelegen
    if (raw !== undefined && existsSync(dbFile)) backupQuietly(); // Stand vor einer eventuellen Migration
    if (raw !== undefined) {
      assertNotNewer(raw);
      const v = (raw as { version?: number }).version ?? 0;
      if (v < DB_VERSION && existsSync(dbFile)) backupBeforeMigration(DATA_DIR, dbFile, v);
      db = migrate(raw);
      unsealAccounts(db, secretKey(DATA_DIR));
      unsealCookidoo(db, secretKey(DATA_DIR));
      unsealPlex(db, secretKey(DATA_DIR));
      unsealCalendars(db, secretKey(DATA_DIR));
      persistNow();
      return db;
    }
  }
  db = seed();
  persistNow();
  return db;
}

export const getDb = () => db;

/** Nach einem Fehler beim Speichern: so lange warten, dann erneut (Daten bleiben solange im Speicher) */
export const RETRY_SAVE_MS = 30_000;
let saveError: string | null = null;
let saveErrorLoggedAt = 0;
/** Dauert der Speicherfehler an, steht er so oft erneut im Protokoll */
export const SAVE_ERROR_REPEAT_MS = 60 * 60_000;
/** Beim Start war db.json defekt ⇒ aus dieser Sicherung geladen (Hinweis, bis zum nächsten Neustart) */
let restoredFrom: string | null = null;
export const restoredStatus = () => restoredFrom;
/** Letzter Fehler beim Speichern von db.json (null = zuletzt geklappt) – für den Hinweis in den Einstellungen */
export const saveStatus = () => saveError;
/** Tägliche Sicherung in data/backups schlug zuletzt fehl (null = klappte) – für den Hinweis in den Einstellungen */
let localBackupError: string | null = null;
export const localBackupStatus = () => localBackupError;

/** Sicherungen laufen nebenher: ihre Fehler landen nur im Log und stören Laden und Speichern nie */
function backupQuietly() {
  dailyQuietly();
  void offsiteBackup(dbFile); // zweiter Ort, verschlüsselt, im Hintergrund (wenn BACKUP_DIR gesetzt) – Fehler nur im Status
}
function dailyQuietly() {
  try {
    dailyBackup(DATA_DIR, dbFile);
    localBackupError = null;
  } catch (e) {
    // läuft vor jedem Speichern: derselbe Grund (volle Platte) nur einmal ins Protokoll, nicht bei jedem Versuch
    if (localBackupError !== (e as Error).message) console.error('Tägliche Sicherung fehlgeschlagen:', e);
    localBackupError = (e as Error).message;
  }
}

/** Speichert sofort. Ein Fehler beendet den Dienst nicht: Meldung ins Log, neuer Versuch nach RETRY_SAVE_MS. */
function persistNow(): boolean {
  if (lazyTimer) {
    clearTimeout(lazyTimer);
    lazyTimer = null;
  } // dieser Schreibvorgang nimmt den Status mit
  // Tageskopie VOR dem ersten Schreiben des Tages: sie hält den Stand vor der ersten Änderung fest
  // (sonst enthielte sie schon eine versehentliche Löschung vom Morgen); der zweite Ort folgt nach dem Schreiben
  dailyQuietly();
  try {
    // ohne Einrückung: etwa 30 % kleiner, auch in jeder Sicherung; Zugangsdaten nur verschlüsselt auf der Platte
    const key = secretKey(DATA_DIR);
    writeAtomic(dbFile, JSON.stringify(sealCalendars(sealPlex(sealCookidoo(sealAccounts(db, key), key), key), key)));
  } catch (e) {
    // Nicht alle 30 s dieselbe Meldung (auf voller Platte), aber bei neuem Grund und stündlich wieder – sonst rotiert sie weg
    const now = Date.now();
    if (saveError !== (e as Error).message || now - saveErrorLoggedAt >= SAVE_ERROR_REPEAT_MS) {
      console.error(`Speichern von db.json fehlgeschlagen, neuer Versuch alle ${RETRY_SAVE_MS / 1000} s:`, e);
      saveErrorLoggedAt = now;
    }
    saveError = (e as Error).message;
    if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        persistNow();
      }, RETRY_SAVE_MS);
      timer.unref(); // hält den Prozess beim Beenden nicht auf
    }
    return false;
  }
  if (saveError) console.log('Speichern von db.json klappt wieder.');
  saveError = null;
  void offsiteBackup(dbFile);
  return true;
}

/** Speichert gebuendelt. Mit Topics werden alle Geraete live informiert. */
export function save(...topics: Topic[]) {
  for (const t of new Set(topics)) notify(t);
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    persistNow();
  }, 300);
}

/** Statusfelder fallen bei jedem Abgleich an (Kalender minütlich, Erinnerungen): nicht jedes Mal db.json neu
 *  schreiben, sondern höchstens alle LAZY_SAVE_MS – oder mit dem nächsten echten Speichern bzw. beim Beenden (flush). */
export const LAZY_SAVE_MS = 10 * 60_000;
export function saveLater() {
  if (timer || lazyTimer) return;
  lazyTimer = setTimeout(() => {
    lazyTimer = null;
    persistNow();
  }, LAZY_SAVE_MS);
  lazyTimer.unref();
}

/** Ganzen Datenstand ersetzen (nur Testbetrieb, routes/testing.ts) – dasselbe Objekt bleibt, nur der Inhalt wechselt */
export function replaceData(next: Db) {
  for (const k of Object.keys(db)) delete (db as unknown as Record<string, unknown>)[k];
  Object.assign(db, next);
}

/** Sofort speichern (beim Beenden). false = konnte nicht speichern – Änderungen seit dem letzten Erfolg gehen verloren. */
export function flush(): boolean {
  if (timer) clearTimeout(timer);
  timer = null;
  if (lazyTimer) clearTimeout(lazyTimer);
  lazyTimer = null;
  return db ? persistNow() : true;
}
