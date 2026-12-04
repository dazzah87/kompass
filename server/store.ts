// Datenbank (eine JSON-Datei): laden, migrieren, gebuendelt und atomar speichern; Aufgaben-Pflege.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
  DATA_DIR = resolve(dir);
  dbFile = join(DATA_DIR, 'db.json');
  mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  if (existsSync(dbFile)) {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(dbFile, 'utf8'));
      dailyBackup(DATA_DIR, dbFile); // Stand vor einer eventuellen Migration
      void offsiteBackup(dbFile);
    } catch (e) {
      renameSync(dbFile, `${dbFile}.broken-${Date.now()}`);
      console.error('db.json war defekt und wurde beiseitegelegt:', e);
      const b = latestReadableBackup(DATA_DIR);
      if (b) console.error(`Stelle die letzte Sicherung wieder her: ${b.file}`);
      raw = b?.data;
    }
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

function persistNow() {
  const tmp = `${dbFile}.tmp`;
  writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 }); // enthaelt Passwort-Hashes
  renameSync(tmp, dbFile); // atomar
  dailyBackup(DATA_DIR, dbFile);
  void offsiteBackup(dbFile); // zweiter Ort, verschlüsselt, im Hintergrund (wenn BACKUP_DIR gesetzt) – Fehler nur im Status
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

export function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (db) persistNow();
}

/** Legt eine Person mit der naechsten freien Pastellfarbe an. */
export function createMember(name: string, emoji = '🙂'): Member {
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
