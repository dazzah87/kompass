// Gemeinsame Typen fuer Server, Web-App und (spaeter) iOS-App. Eine Quelle der Wahrheit.

import type { Leave } from './leave.ts';
export type { CalView, Settings, ThemeName } from './settings.ts';
export { PASTELS } from './palette.ts';
export type * from './sync-types.ts';
export type * from './school-types.ts';
export type * from './api-types.ts';
export type * from './todo-types.ts';
export type * from './event-types.ts';

/** Pro Person koennen bis zu so viele Kalender-Konten (Gmail, Hotmail, …) verknuepft werden. */
export const MAX_CALENDARS_PER_MEMBER = 5;
/** Eigene Termine (inkl. Serien) insgesamt bzw. vom Wand-iPad ohne Eltern-PIN – jede Serie kostet bei jedem Laden Rechenzeit */
export const MAX_EVENTS = 3000;
/** Aufgaben und Einkaufsliste zusammen (Erledigtes räumt sich selbst weg) – hält die Datei klein, falls ein Gerät Amok läuft */
export const MAX_TODOS = 2000;
export const MAX_WALL_EVENTS = 200;

/** admin = Superadmin, member = Elternteil, display = Wand-iPad (Kinder: abhaken, „Mein Tag“; Ändern und Einstellungen nur nach Eltern-PIN) */
export type Role = 'admin' | 'member' | 'display';

/** Person der Familie. Kann ein Login haben (User.memberId) oder nicht (z. B. Kinder). */
export interface Member {
  id: string;
  name: string;
  /** Hex-Farbe, idealerweise aus PASTELS */
  color: string;
  /** Symbol (Emoji); '' = keins gewählt ⇒ ein freies Tier-Symbol (`shared/initial.ts`) */
  emoji: string;
  /** Version des Profilfotos (fuer Cache), null/fehlt = kein Foto, dann Emoji */
  photo?: string | null;
  /** Geburtsdatum YYYY-MM-DD (optional): Alter + Geburtstag jaehrlich im Kalender */
  birthday?: string | null;
  /** Verwandte (z. B. Großeltern, optional): zählt nie als Kind – kein „Mein Tag“, keine Sterne, kein Stundenplan, Termine nicht wie Kindertermine bei den Erinnerungen. Fehlt = nein */
  relative?: boolean;
  /** Urlaubstage je Jahr und Resturlaub (shared/leave.ts), trägt nur der Verwalter ein. Fehlt = nicht gezählt */
  leave?: Leave;
  /** Platzhalter aus der Ersteinrichtung („Nutzer 1“ …): zählt erst als Kind, wenn ein Eltern-Login mit einer Person
   *  verknüpft ist. Fällt weg, sobald jemand die Person bearbeitet. Fehlt = keine Platzhalter-Person */
  placeholder?: boolean;
  /** Nur in API-Antworten (nicht gespeichert): Person hat einen Eltern-Login (Superadmin/Eltern) */
  parent?: boolean;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  /** Optional: welches Familienmitglied ist diese Person (fuer "Meine Termine") */
  memberId: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  /** Einrichtungs-Assistent abgeschlossen */
  onboardedAt: string | null;
  /** Erinnerungen per Push (gelten fuer alle Geraete dieser Person, die sie eingeschaltet haben) */
  reminders: ReminderPrefs;
}

/** lead = Minuten vor Beginn (0 = zum Beginn) · mine = eigene + Familien-Termine, all = alle */
export interface ReminderPrefs {
  lead: number;
  scope: 'mine' | 'all';
  /** Sonntags Vorschau auf die Woche … */
  weekly: boolean;
  /** … um diese Uhrzeit (HH:MM) */
  weeklyAt: string;
  /** Am Vorabend einer Dienstreise (18 Uhr): „Morgen bist du allein“ (shared/tripNotice.ts) */
  trips: boolean;
}

/** Ein Geraet, das Erinnerungen bekommt (ohne Schluessel/Adresse – die bleiben auf dem Server) */
export interface PushDevice {
  id: string;
  device: string;
  createdAt: string;
  lastOkAt: string | null;
  /** zuletzt nicht zugestellt, seit … (sonst null) */ failedSince?: string | null;
}

/** Nur serverseitig */
export interface UserPrivate extends User {
  passwordHash: string;
}

/** Live-Aktualisierung: Server meldet, welcher Bereich sich geaendert hat */
export type Topic = 'settings' | 'members' | 'calendars' | 'events' | 'todos' | 'users' | 'timetables' | 'rewards' | 'contacts';
