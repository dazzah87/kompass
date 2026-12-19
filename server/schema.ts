// Datenbank-Schema: Aufbau und Startdaten (rein, ohne Dateizugriff). Migration alter Dateien: server/migrations.ts.
import type { Reward, Redemption } from '../shared/rewards.ts';
import type { Contact } from '../shared/contacts.ts';
import { randomUUID } from 'node:crypto';
import { normalizeSettings, type Settings } from '../shared/settings.ts';
import type { HolidayItem, Region } from '../shared/holidays.ts';
import type { CalendarSourcePrivate, LocalEvent, Member, SyncAccountPrivate, Timetable, Todo, UserPrivate } from '../shared/types.ts';
import type { DoneLog } from '../shared/kidday.ts';
import type { GeoHit } from '../shared/geo.ts';
import type { EventPeople } from '../shared/eventPeople.ts';
import type { EventRides } from '../shared/rides.ts';
import type { FeatureUse } from '../shared/featureUse.ts';
import type { CookidooBase } from '../shared/addons/cookidoo/cookidoo.ts';
export const DB_VERSION = 68;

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
  /** Stand der App auf diesem Gerät („0.3.0+7a15a02“), meldet die App bei jeder Anfrage (Einstellungen → Verwaltung → Zustand) */
  app?: string;
  /** Grobe Geräteart zum App-Stand (iPad, iPhone, Mac …) – aus dem vollen User-Agent, `name` ist gekürzt */
  device?: string;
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
  /** „Für wen?“ bei Terminen aus Online-Kalendern – nur in Kompass (shared/eventPeople.ts) */
  eventPeople: EventPeople;
  /** „Wer fährt, wer holt ab?“ je Termin – freiwillig (shared/rides.ts) */
  eventRides: EventRides;
  events: LocalEvent[];
  todos: Todo[];
  timetables: Timetable[];
  /** Zwischenspeicher fuer Feiertage/Schulferien aus OpenHolidays (bleibt bei Netzausfall erhalten) */
  holidayCache: HolidayCache | null;
  /** Schluesselpaar fuer Web-Push (VAPID) – wird beim ersten Bedarf erzeugt, geheim */
  vapid: { publicKey: string; privateKey: string } | null;
  /** Geraete mit eingeschalteten Erinnerungen. endpoint/keys sind geheim (wer sie kennt, kann Nachrichten schicken). */
  pushSubs: PushSub[];
  /** Erledigt-Protokoll fuer die Sterne bei „Mein Tag“ (je Aufgabe und Tag; nach 5 Wochen weg) */
  todoLog: DoneLog[];
  /** Alle je gesammelten Sterne je Person (fuer die Stufen; das Protokoll oben wird nach 5 Wochen gekuerzt) */
  starTotals: Record<string, number>;
  /** Hoechste schon gefeierte Stufe je Person (Index in RANKS) – die Feier kommt auf allen Geraeten nur einmal */
  rankSeen: Record<string, number>;
  /** Karte im Termin: nachgeschlagene Orte (OpenStreetMap), je Adresse einmal – Schluessel = geoKey(Ortstext) */
  geoCache: Record<string, GeoHit>;
  /** Belohnungen gegen Sterne (Eltern legen fest) und eingelöste (Eltern haken Erfülltes ab) */
  rewards: Reward[];
  redemptions: Redemption[];
  /** Eltern-PIN fürs Wand-iPad (scrypt wie Passwörter) oder null = keine */
  parentPin: string | null;
  /** Wichtige Nummern: Ärzte, Schule/Kita, Notfall */
  contacts: Contact[];
  /** Wann ein abschaltbarer Bereich zuletzt benutzt wurde (Tag) – nach vier Wochen ohne blendet Kompass ihn aus (server/featureUse.ts) */
  featureUse: FeatureUse;
  /** Einkaufsliste ⇄ Cookidoo: Anmeldung (Tokens verschlüsselt, server/addons/cookidoo/seal.ts) und zuletzt abgeglichener Stand je Eintrag */
  cookidoo: CookidooState;
  /** Bereich „Musik“, Karte „Plexamp“: eigener Plex-Server (Schlüssel verschlüsselt, server/addons/music/plex/seal.ts) oder null */
  plex: PlexLink | null;
  /** Bis wann Erinnerungen geprueft wurden (verhindert doppelte Nachrichten nach Neustart) */
  remindersCheckedAt: string | null;
}

/** sessionId: Anmeldung des Geraets – endet sie (Abmelden, Passwortwechsel, Ablauf), endet auch die Erinnerung */
export interface PushSub {
  id: string;
  userId: string;
  sessionId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  device: string;
  createdAt: string;
  lastOkAt: string | null;
}

/** Verbindung zu Cookidoo: nur Tokens, nie das Passwort; `items`: Stand je Eintrag („a:…“/„i:…“, shared/addons/cookidoo/cookidoo.ts) */
export interface CookidooLink {
  secret: SyncAccountPrivate['secret'];
  email: string;
  connectedAt: string;
}
/** Verbindung zum Plex-Server: Adresse („http://host:port“) und Zugangsschlüssel in `secret.accessToken` */
export interface PlexLink {
  url: string;
  secret: SyncAccountPrivate['secret'];
  connectedAt: string;
}
export interface CookidooState {
  link: CookidooLink | null;
  items: Record<string, CookidooBase>;
}

/** publicRegion/schoolRegions = was abgerufen wurde (null/[] = ausgeschaltet, nicht abgerufen) */
export interface HolidayCache {
  publicRegion: Region | null;
  schoolRegions: Region[];
  fetchedAt: string;
  from: string;
  to: string;
  items: HolidayItem[];
}

export const uid = () => randomUUID().replace(/-/g, '').slice(0, 12);
export const nowIso = () => new Date().toISOString();

export function seed(): Db {
  const now = nowIso();
  const members: Member[] = [
    // Platzhalter – jede Person gibt beim ersten Login Namen, Symbol und Farbe selbst an (anfangs ohne Rotton: Rot heißt „Heute“).
    // Kinder erst, wenn ein Eltern-Login mit einer Person verknüpft ist oder jemand die Person bearbeitet (Member.placeholder)
    { id: 'm-1', name: 'Nutzer 1', color: '#94cafe', emoji: '', placeholder: true },
    { id: 'm-2', name: 'Nutzer 2', color: '#80d6d0', emoji: '', placeholder: true },
    { id: 'm-3', name: 'Nutzer 3', color: '#fbd46d', emoji: '', placeholder: true },
  ];
  const t = (title: string, list: Todo['list'], memberId: string | null, repeat: Todo['repeat'] = 'none'): Todo => ({
    id: uid(),
    title,
    list,
    memberId,
    done: false,
    doneAt: null,
    repeat,
    remind: null,
    createdAt: now,
    createdBy: null,
  });
  return {
    version: DB_VERSION,
    settings: normalizeSettings({}),
    members,
    users: [],
    sessions: [],
    calendars: [
      {
        id: 'cal-demo',
        name: 'Demo-Termine',
        account: 'Beispieldaten',
        provider: 'demo',
        memberId: null,
        memberIds: [],
        enabled: true,
        url: 'demo:',
        lastSync: null,
        lastError: null,
        lastErrorKind: null,
      },
    ],
    accounts: [],
    eventPeople: {},
    eventRides: {},
    timetables: [],
    holidayCache: null,
    vapid: null,
    pushSubs: [],
    todoLog: [],
    starTotals: {},
    rankSeen: {},
    rewards: [],
    redemptions: [],
    contacts: [],
    parentPin: null,
    geoCache: {},
    remindersCheckedAt: null,
    featureUse: {},
    cookidoo: { link: null, items: {} },
    plex: null,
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
  };
}
