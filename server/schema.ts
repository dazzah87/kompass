// Datenbank-Schema: Aufbau, Startdaten und schrittweise Migration alter Dateien (rein, ohne Dateizugriff).
import { randomUUID } from 'node:crypto';
import { normalizeSettings, type Settings } from '../shared/settings.ts';
import { normalizeReminders } from '../shared/reminders.ts';
import type { HolidayItem, Region } from '../shared/holidays.ts';
import type { CalendarSourcePrivate, LocalEvent, Meal, Member, SyncAccountPrivate, Timetable, Todo, UserPrivate } from '../shared/types.ts';
import type { DoneLog } from '../shared/kidday.ts';
export const DB_VERSION = 15;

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
  /** Schluesselpaar fuer Web-Push (VAPID) – wird beim ersten Bedarf erzeugt, geheim */
  vapid: { publicKey: string; privateKey: string } | null;
  /** Geraete mit eingeschalteten Erinnerungen. endpoint/keys sind geheim (wer sie kennt, kann Nachrichten schicken). */
  pushSubs: PushSub[];
  /** Erledigt-Protokoll fuer die Sterne bei „Mein Tag“ (je Aufgabe und Tag; nach 5 Wochen weg) */
  todoLog: DoneLog[];
  /** Bis wann Erinnerungen geprueft wurden (verhindert doppelte Nachrichten nach Neustart) */
  remindersCheckedAt: string | null;
}

/** sessionId: Anmeldung des Geraets – endet sie (Abmelden, Passwortwechsel, Ablauf), endet auch die Erinnerung */
export interface PushSub { id: string; userId: string; sessionId: string; endpoint: string; p256dh: string; auth: string; device: string; createdAt: string; lastOkAt: string | null }

/** publicRegion/schoolRegions = was abgerufen wurde (null/[] = ausgeschaltet, nicht abgerufen) */
export interface HolidayCache { publicRegion: Region | null; schoolRegions: Region[]; fetchedAt: string; from: string; to: string; items: HolidayItem[] }

export const uid = () => randomUUID().replace(/-/g, '').slice(0, 12);
export const nowIso = () => new Date().toISOString();

export function seed(): Db {
  const now = nowIso();
  const members: Member[] = [
    // Platzhalter – jede Person gibt beim ersten Login Namen, Symbol und Farbe selbst an
    { id: 'm-1', name: 'Nutzer 1', color: '#b8d8f8', emoji: '🙂' },
    { id: 'm-2', name: 'Nutzer 2', color: '#f8c4c1', emoji: '🙂' },
    { id: 'm-3', name: 'Nutzer 3', color: '#fce7b2', emoji: '🙂' },
  ];
  const t = (title: string, list: Todo['list'], memberId: string | null, repeat: Todo['repeat'] = 'none'): Todo => ({
    id: uid(), title, list, memberId, done: false, doneAt: null, repeat, remind: null, createdAt: now, createdBy: null,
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
    vapid: null,
    pushSubs: [],
    todoLog: [],
    remindersCheckedAt: null,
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
  if (db.version === 6) {
    // Schulferien fuer mehrere Laender: Zwischenspeicher hat neuen Aufbau -> neu laden
    db.holidayCache = null;
    db.version = 7;
  }
  if (db.version === 7) {
    // Feiertage/Schulferien nur abrufen, was eingeschaltet ist: Zwischenspeicher neu aufbauen
    db.holidayCache = null;
    db.version = 8;
  }
  if (db.version === 8) {
    // Neu: Serien koennen in den Schulferien pausieren (Feld optional), Aufgaben auch monatlich.
    // Keine Daten zu aendern – die Version schuetzt nur davor, mit einer aelteren Kompass-Version zu starten.
    db.version = 9;
  }
  if (db.version === 9) {
    // Stundenplan „gilt ab“ (mehrere Plaene pro Person); vorhandene gelten ohne Startdatum. Personen: optional Geburtsdatum.
    for (const t of db.timetables) (t as { validFrom?: string | null }).validFrom ??= null;
    db.version = 10;
  }
  if (db.version === 10) {
    // Erinnerungen per Push: Geraete-Abos, Schluessel, Einstellungen je Login
    db.vapid = null;
    db.pushSubs = [];
    db.remindersCheckedAt = null;
    db.version = 11;
  }
  if (db.version === 11) {
    // Erinnerungen an die Anmeldung des Geraets koppeln: juengste Sitzung des Logins, sonst Geraet entfernen
    db.pushSubs = (db.pushSubs ?? []).flatMap((p) => {
      const s = (db.sessions ?? []).filter((x) => x.userId === p.userId && x.kind === 'session').sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))[0];
      return s ? [{ ...p, sessionId: s.id }] : [];
    });
    db.version = 12;
  }
  if (db.version === 12) {
    // Aufgaben mit Uhrzeit-Erinnerung; Wochenvorschau je Login (Standard: an – ergaenzt normalizeReminders unten)
    db.todos = (db.todos ?? []).map((t) => ({ ...t, remind: null }));
    db.version = 13;
  }
  if (db.version === 13) {
    // Ruhemodus-Zeiten (settings.display.quiet) – ergaenzt normalizeSettings beim Laden mit 22–6 Uhr
    db.version = 14;
  }
  if (db.version === 14) {
    // „Mein Tag“: Sterne zaehlen ab jetzt
    db.todoLog = [];
    db.version = 15;
  }
  for (const k of ['members', 'users', 'sessions', 'calendars', 'accounts', 'events', 'todos', 'meals', 'timetables', 'pushSubs', 'todoLog'] as const) db[k] ??= [];
  db.holidayCache ??= null;
  db.vapid ??= null;
  db.remindersCheckedAt ??= null;
  db.users = db.users.map((u) => ({ ...u, reminders: normalizeReminders(u.reminders) }));
  db.calendars = db.calendars.map((c) => ({ ...c, lastSync: c.lastSync ?? null, lastError: c.lastError ?? null, account: c.account ?? '' }));
  db.settings = normalizeSettings(db.settings);
  return db;
}
