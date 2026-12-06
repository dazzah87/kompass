// Datenbank (eine JSON-Datei): laden, migrieren, gebuendelt und atomar speichern; Aufgaben-Pflege.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { dateParts } from '../shared/dates.ts';
import { nextFreePastel } from '../shared/palette.ts';
import type { Member, Topic, User, UserPrivate } from '../shared/types.ts';
import { notify } from './bus.ts';
import { backupBeforeMigration, dailyBackup, latestReadableBackup } from './backup.ts';
import { offsiteBackup } from './offsite.ts';
import { DB_VERSION, migrate, seed, uid, type Db } from './schema.ts';
import { reopens } from '../shared/todos.ts';

export { DB_VERSION, migrate, nowIso, seed, uid, type Db, type HolidayCache, type Session } from './schema.ts';

export const TZ = process.env.TZ || 'Europe/Berlin';
export const publicUser = ({ passwordHash: _p, ...u }: UserPrivate): User => u;

let db: Db;
let dbFile = '';
let timer: NodeJS.Timeout | null = null;
export let DATA_DIR = '';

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
      const b = latestReadableBackup(DATA_DIR);
      // Ohne lesbare Sicherung NICHT leer starten und die Datei liegen lassen: sonst startet der nächste Versuch
      // (launchd) mit leerer Familie, die auch die Sicherung am zweiten Ort überschreiben würde
      if (!b) throw new Error('db.json ist defekt und es gibt keine lesbare Sicherung in data/backups/. Kompass startet nicht, damit nichts überschrieben wird. Zurückspielen: npm run restore -- <Sicherung vom zweiten Ort> (docs/SETUP-macOS.md)', { cause: e });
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
      persistNow();
      return db;
    }
  }
  db = seed();
  persistNow();
  return db;
}

/** Daten aus einer neueren Kompass-Version nicht anfassen (sonst gingen Felder verloren). */
export function assertNotNewer(raw: unknown) {
  const v = (raw as { version?: unknown } | null)?.version;
  if (typeof v === 'number' && v > DB_VERSION) {
    throw new Error(`db.json stammt aus einer neueren Kompass-Version (Datenstand ${v}, diese Version kennt ${DB_VERSION}). Bitte Kompass aktualisieren: npm run update`);
  }
}

export const getDb = () => db;

/** Nach einem Fehler beim Speichern: so lange warten, dann erneut (Daten bleiben solange im Speicher) */
export const RETRY_SAVE_MS = 30_000;
let saveError: string | null = null;
/** Beim Start war db.json defekt ⇒ aus dieser Sicherung geladen (Hinweis, bis zum nächsten Neustart) */
let restoredFrom: string | null = null;
export const restoredStatus = () => restoredFrom;
/** Letzter Fehler beim Speichern von db.json (null = zuletzt geklappt) – für den Hinweis in den Einstellungen */
export const saveStatus = () => saveError;

/** Schreibt erst eine Zwischendatei, zwingt sie auf die Platte (fsync) und ersetzt dann in einem Schritt:
 *  Strom weg oder Absturz mitten im Schreiben lässt die bisherige db.json heil. */
export function writeAtomic(file: string, text: string) {
  const tmp = `${file}.tmp`;
  const fd = openSync(tmp, 'w', 0o600); // enthaelt Passwort-Hashes
  // writeFileSync schreibt so lange, bis alles drin ist (writeSync allein darf bei fast voller Platte still kürzen)
  try { writeFileSync(fd, text); fsyncSync(fd); } finally { closeSync(fd); }
  renameSync(tmp, file);
}

/** Sicherungen laufen nebenher: ihre Fehler landen nur im Log und stören Laden und Speichern nie */
function backupQuietly() {
  try { dailyBackup(DATA_DIR, dbFile); } catch (e) { console.error('Tägliche Sicherung fehlgeschlagen:', e); }
  void offsiteBackup(dbFile); // zweiter Ort, verschlüsselt, im Hintergrund (wenn BACKUP_DIR gesetzt) – Fehler nur im Status
}

/** Speichert sofort. Ein Fehler beendet den Dienst nicht: Meldung ins Log, neuer Versuch nach RETRY_SAVE_MS. */
function persistNow(): boolean {
  try {
    writeAtomic(dbFile, JSON.stringify(db, null, 2));
  } catch (e) {
    saveError = (e as Error).message;
    console.error(`Speichern von db.json fehlgeschlagen, neuer Versuch in ${RETRY_SAVE_MS / 1000} s:`, e);
    if (!timer) {
      timer = setTimeout(() => { timer = null; persistNow(); }, RETRY_SAVE_MS);
      timer.unref(); // hält den Prozess beim Beenden nicht auf
    }
    return false;
  }
  saveError = null;
  backupQuietly();
  return true;
}

/** Speichert gebuendelt. Mit Topics werden alle Geraete live informiert. */
export function save(...topics: Topic[]) {
  for (const t of new Set(topics)) notify(t);
  if (timer) return;
  timer = setTimeout(() => { timer = null; persistNow(); }, 300);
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
  return db ? persistNow() : true;
}

/** Legt eine Person mit der naechsten freien Pastellfarbe an. */
export function createMember(name: string, emoji = ''): Member {
  const m: Member = { id: uid(), name: name.slice(0, 30), emoji, color: nextFreePastel(db.members.map((x) => x.color)) };
  db.members.push(m);
  return m;
}

// ---------- Datumshilfen (Zeitzone des Haushalts) ----------

export function dateKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function weekStartKey(d: Date): string {
  const [y, m, day] = dateParts(dateKey(d));
  const utc = new Date(Date.UTC(y, m - 1, day));
  utc.setUTCDate(utc.getUTCDate() - ((utc.getUTCDay() + 6) % 7));
  return utc.toISOString().slice(0, 10);
}

/** Wiederkehrende Aufgaben zuruecksetzen, alte erledigte Einmal-Aufgaben entfernen. */
export function maintainTodos(now = new Date()) {
  const today = dateKey(now);
  const weekStart = weekStartKey(now);
  let changed = false;
  for (const t of db.todos) {
    if (!t.done || !t.doneAt) continue;
    const doneDay = dateKey(new Date(t.doneAt));
    if (reopens(t.repeat, doneDay, today, weekStart)) {
      t.done = false;
      t.doneAt = null;
      changed = true;
    }
  }
  const cutoff = dateKey(new Date(now.getTime() - db.settings.todos.keepDoneDays * 86400_000));
  const before = db.todos.length;
  db.todos = db.todos.filter((t) => !(t.done && t.repeat === 'none' && t.doneAt && dateKey(new Date(t.doneAt)) < cutoff));
  if (db.todos.length !== before) changed = true;
  // Sterne-Protokoll: aelter als 5 Wochen wird nicht mehr gebraucht
  const keepFrom = dateKey(new Date(now.getTime() - 35 * 86400_000));
  const logBefore = db.todoLog.length;
  db.todoLog = db.todoLog.filter((l) => l.day >= keepFrom);
  if (db.todoLog.length !== logBefore) changed = true;
  if (changed) save('todos');
}
