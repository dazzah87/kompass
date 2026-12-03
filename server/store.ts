import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { nextFreePastel } from '../shared/palette.js';
import { normalizeSettings, type Settings } from '../shared/settings.js';
import type { HolidayItem, Region } from '../shared/holidays.js';
import type { CalendarSourcePrivate, LocalEvent, Meal, Member, SyncAccountPrivate, Timetable, Todo, Topic, User, UserPrivate } from '../shared/types.js';
import { notify } from './bus.js';

export const TZ = process.env.TZ || 'Europe/Berlin';
export const DB_VERSION = 6;

export interface Session {
  id: string;
  /** sha256 des Tokens – das Token selbst wird nie gespeichert */
  hash: string;
  userId: string;
  kind: 'session' | 'token';
  name: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string | null;
}

export interface Db {
  version: number;
  settings: Settings;
  members: Member[];
  users: UserPrivate[];
  sessions: Session[];
  calendars: CalendarSourcePrivate[];
  /** Zwei-Wege-Sync: verbundene Konten (Google, Microsoft, CalDAV) */
  accounts: SyncAccountPrivate[];
  events: LocalEvent[];
  todos: Todo[];
  meals: Meal[];
  timetables: Timetable[];
  /** Zwischenspeicher fuer Feiertage/Schulferien aus OpenHolidays (bleibt bei Netzausfall erhalten) */
  holidayCache: HolidayCache | null;
}

export interface HolidayCache { region: Region; fetchedAt: string; from: string; to: string; items: HolidayItem[] }

export const uid = () => randomUUID().replace(/-/g, '').slice(0, 12);
export const nowIso = () => new Date().toISOString();
export const publicUser = ({ passwordHash: _p, ...u }: UserPrivate): User => u;

export function seed(): Db {
  const now = nowIso();
  const members: Member[] = [
    // Platzhalter – jede Person gibt beim ersten Login Namen, Symbol und Farbe selbst an
    { id: 'm-1', name: 'Nutzer 1', color: '#b8d8f8', emoji: '🙂' },
    { id: 'm-2', name: 'Nutzer 2', color: '#f8c4c1', emoji: '🙂' },
    { id: 'm-3', name: 'Nutzer 3', color: '#fce7b2', emoji: '🙂' },
  ];
  const t = (title: string, list: Todo['list'], memberId: string | null, repeat: Todo['repeat'] = 'none'): Todo => ({
    id: uid(), title, list, memberId, done: false, doneAt: null, repeat, createdAt: now, createdBy: null,
  });
  return {
    version: DB_VERSION,
    settings: normalizeSettings({}),
    members,
    users: [],
    sessions: [],
    calendars: [
      { id: 'cal-demo', name: 'Demo-Termine', account: 'Beispieldaten', provider: 'demo', memberId: null, enabled: true, url: 'demo:', lastSync: null, lastError: null },
    ],
    accounts: [],
    timetables: [],
    holidayCache: null,
    events: [],
    todos: [
      t('Spülmaschine ausräumen', 'chores', 'm-3', 'daily'),
      t('Zimmer aufräumen', 'chores', 'm-3', 'weekly'),
      t('Müll rausbringen', 'chores', 'm-1', 'weekly'),
      t('Pflanzen gießen', 'chores', 'm-1', 'weekly'),
      t('Wäsche waschen', 'chores', 'm-2', 'weekly'),
      t('Staubsaugen', 'chores', null, 'weekly'),
      t('Geburtstagsgeschenk besorgen', 'todo', 'm-2'),
      t('Fahrrad zur Inspektion bringen', 'todo', 'm-1'),
      t('Milch', 'shopping', null),
      t('Brot', 'shopping', null),
    ],
    meals: [],
  };
}

/** Kraeftige Farben aus v1/v2 auf die neuen Pastelltoene abbilden */
const LEGACY_COLORS: Record<string, string> = {
  '#6f7ff0': '#b8d8f8', '#4c8dff': '#b8d8f8', '#ee7b7b': '#f8c4c1', '#ff5d6c': '#f8c4c1', '#f2b53a': '#fce7b2', '#ffc233': '#fce7b2',
};

/** Alte Dateiversionen schrittweise anheben. Nie Daten wegwerfen. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function migrate(raw: any): Db {
  const db = raw as Db;
  if (raw.version === 1) {
    db.users = [];
    db.sessions = [];
    db.events = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    db.todos = (raw.todos ?? []).map((t: any) => ({ ...t, list: t.list === 'household' ? 'chores' : t.list, createdBy: null }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    db.calendars = (raw.calendars ?? []).filter((c: any) => c.provider !== 'gmx');
    db.version = 2;
  }
  if (db.version === 2) {
    db.members = (db.members ?? []).map((m) => ({ ...m, color: LEGACY_COLORS[m.color.toLowerCase()] ?? m.color }));
    db.users = (db.users ?? []).map((u) => ({ ...u, onboardedAt: u.onboardedAt ?? u.lastLoginAt ?? null }));
    db.version = 3;
  }
  if (db.version === 3) {
    // Mehrere Personen pro Termin + Serien
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- altes Schema
    db.events = (db.events ?? []).map(({ memberId, ...e }: any) => ({ ...e, memberIds: memberId ? [memberId] : [], repeat: 'none', repeatUntil: null, skip: [] }));
    db.version = 4;
  }
  if (db.version === 4) {
    db.accounts = [];
    db.version = 5;
  }
  if (db.version === 5) {
    db.timetables = [];
    db.holidayCache = null;
    db.version = 6;
  }
  for (const k of ['members', 'users', 'sessions', 'calendars', 'accounts', 'events', 'todos', 'meals', 'timetables'] as const) db[k] ??= [];
  db.holidayCache ??= null;
  db.calendars = db.calendars.map((c) => ({ ...c, lastSync: c.lastSync ?? null, lastError: c.lastError ?? null, account: c.account ?? '' }));
  db.settings = normalizeSettings(db.settings);
  return db;
}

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
