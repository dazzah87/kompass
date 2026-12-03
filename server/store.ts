import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { nextFreePastel } from '../shared/palette.js';
import type { Member, Topic, User, UserPrivate } from '../shared/types.js';
import { notify } from './bus.js';
import { migrate, seed, uid, type Db } from './schema.js';

export { DB_VERSION, migrate, nowIso, seed, uid, type Db, type HolidayCache, type Session } from './schema.js';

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
    try {
      db = migrate(JSON.parse(readFileSync(dbFile, 'utf8')));
      persistNow();
      return db;
    } catch (e) {
      renameSync(dbFile, `${dbFile}.broken-${Date.now()}`);
      console.error('db.json war defekt und wurde gesichert:', e);
    }
  }
  db = seed();
  persistNow();
  return db;
}

export const getDb = () => db;

function persistNow() {
  const tmp = `${dbFile}.tmp`;
  writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 }); // enthaelt Passwort-Hashes
  renameSync(tmp, dbFile); // atomar
}

/** Speichert gebuendelt. Mit Topics werden alle Geraete live informiert. */
export function save(...topics: Topic[]) {
  for (const t of new Set(topics)) notify(t);
  if (timer) return;
  timer = setTimeout(() => { timer = null; persistNow(); }, 300);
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
  const [y, m, day] = dateKey(d).split('-').map(Number);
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
    if ((t.repeat === 'daily' && doneDay < today) || (t.repeat === 'weekly' && doneDay < weekStart)) {
      t.done = false;
      t.doneAt = null;
      changed = true;
    }
  }
  const cutoff = dateKey(new Date(now.getTime() - db.settings.todos.keepDoneDays * 86400_000));
  const before = db.todos.length;
  db.todos = db.todos.filter((t) => !(t.done && t.repeat === 'none' && t.doneAt && dateKey(new Date(t.doneAt)) < cutoff));
  if (db.todos.length !== before) changed = true;
  if (changed) save('todos');
}
