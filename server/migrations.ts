// Alte Dateiversionen schrittweise bis DB_VERSION anheben. Nie Daten wegwerfen.
// Neuer Schritt: Eintrag `[alteVersion]: (db) => …` unten anfuegen, DB_VERSION (schema.ts) erhoehen, Test in store.test.ts.
import { normalizeReminders } from '../shared/reminders.ts';
import { normalizeSettings } from '../shared/settings.ts';
import { SOFT_TO_STRONG } from '../shared/palette.ts';
import type { Db } from './schema.ts';

/** Kraeftige Farben aus v1/v2 auf die neuen Pastelltoene abbilden */
const LEGACY_COLORS: Record<string, string> = {
  '#6f7ff0': '#b8d8f8', '#4c8dff': '#b8d8f8', '#ee7b7b': '#f8c4c1', '#ff5d6c': '#f8c4c1', '#f2b53a': '#fce7b2', '#ffc233': '#fce7b2',
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- alte Schemata haben andere Felder
type Old = any;

/** Schritt von Version n nach n + 1 */
export const STEPS: Record<number, (db: Db, raw: Old) => void> = {
  1: (db, raw) => {
    db.users = [];
    db.sessions = [];
    db.events = [];
    db.todos = (raw.todos ?? []).map((t: Old) => ({ ...t, list: t.list === 'household' ? 'chores' : t.list, createdBy: null }));
    db.calendars = (raw.calendars ?? []).filter((c: Old) => c.provider !== 'gmx');
  },
  2: (db) => {
    db.members = (db.members ?? []).map((m) => ({ ...m, color: LEGACY_COLORS[m.color.toLowerCase()] ?? m.color }));
    db.users = (db.users ?? []).map((u) => ({ ...u, onboardedAt: u.onboardedAt ?? u.lastLoginAt ?? null }));
  },
  // Mehrere Personen pro Termin + Serien
  3: (db) => { db.events = (db.events ?? []).map(({ memberId, ...e }: Old) => ({ ...e, memberIds: memberId ? [memberId] : [], repeat: 'none', repeatUntil: null, skip: [] })); },
  4: (db) => { db.accounts = []; },
  5: (db) => { db.timetables = []; db.holidayCache = null; },
  // Schulferien fuer mehrere Laender: Zwischenspeicher hat neuen Aufbau -> neu laden
  6: (db) => { db.holidayCache = null; },
  // Feiertage/Schulferien nur abrufen, was eingeschaltet ist: Zwischenspeicher neu aufbauen
  7: (db) => { db.holidayCache = null; },
  // Serien koennen in den Schulferien pausieren (Feld optional), Aufgaben auch monatlich – nichts zu aendern,
  // die Version schuetzt nur davor, mit einer aelteren Kompass-Version zu starten.
  8: () => undefined,
  // Stundenplan „gilt ab“ (mehrere Plaene pro Person); vorhandene gelten ohne Startdatum. Personen: optional Geburtsdatum.
  9: (db) => { for (const t of db.timetables) (t as { validFrom?: string | null }).validFrom ??= null; },
  // Erinnerungen per Push: Geraete-Abos, Schluessel, Einstellungen je Login
  10: (db) => { db.vapid = null; db.pushSubs = []; db.remindersCheckedAt = null; },
  // Erinnerungen an die Anmeldung des Geraets koppeln: juengste Sitzung des Logins, sonst Geraet entfernen
  11: (db) => {
    db.pushSubs = (db.pushSubs ?? []).flatMap((p) => {
      const s = (db.sessions ?? []).filter((x) => x.userId === p.userId && x.kind === 'session').sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))[0];
      return s ? [{ ...p, sessionId: s.id }] : [];
    });
  },
  // Aufgaben mit Uhrzeit-Erinnerung; Wochenvorschau je Login (Standard: an – ergaenzt normalizeReminders unten)
  12: (db) => { db.todos = (db.todos ?? []).map((t) => ({ ...t, remind: null })); },
  // Ruhemodus-Zeiten (settings.display.quiet) – ergaenzt normalizeSettings unten mit 22–6 Uhr
  13: () => undefined,
  // „Mein Tag“: Sterne zaehlen ab jetzt
  14: (db) => { db.todoLog = []; },
  // Uhrzeit der Wochenvorschau je Login (Standard 18:00 – ergaenzt normalizeReminders unten)
  15: () => undefined,
  // Aufgaben: Spalte „Alle“ und „Mein Tag“ abschaltbar (settings.todos – ergaenzt normalizeSettings unten, Standard an)
  16: () => undefined,
  // Stufen fuer Kinder: Gesamt-Sterne, Start mit dem, was im Protokoll noch steht. Vorlagen/Stufen-Schalter: normalizeSettings
  17: (db) => {
    db.starTotals = {};
    for (const l of db.todoLog ?? []) db.starTotals[l.memberId] = (db.starTotals[l.memberId] ?? 0) + 1;
  },
  // Karte im Termin: Zwischenspeicher fuer nachgeschlagene Orte; Schalter settings.calendar.map (normalizeSettings; seit v21 Standard aus)
  18: (db) => { db.geoCache = {}; },
  // Stufen: gefeierte Beförderung fuer die ganze Familie merken (vorher je Geraet)
  19: (db) => { db.rankSeen = {}; },
  // Kurzbefehl-Schlüssel liefen nie ab ⇒ jetzt ein Jahr ab heute (verlängert sich bei Benutzung).
  // Wetter-Schalter settings.features.weather: neu eingerichtet aus; bestehende Installationen zeigten das Wetter
  // schon immer ⇒ dort bleibt es an (der Nutzer kann es unter Allgemein ausschalten).
  20: (db) => {
    const until = new Date(Date.now() + 365 * 86400_000).toISOString();
    for (const s of db.sessions ?? []) if (!s.expiresAt) s.expiresAt = until;
    const st = db.settings as unknown as { features?: { weather?: boolean } } | undefined;
    if (st) { st.features ??= {}; st.features.weather ??= true; }
  },
  // Aufgaben: neue Wiederholung „an Schultagen“ (repeat 'school'). Nichts umzustellen – die höhere Version sorgt nur
  // dafür, dass eine ältere Kompass-Version (Rückweg beim Update) diese Datei nicht falsch liest, sondern ablehnt.
  21: () => {},
  // Urlaubsansicht: Termine mit `vacation` (optional) und Schalter settings.features.vacation (normalizeSettings, Standard aus).
  // Bestehendes bleibt; die höhere Version schützt wie oben den Rückweg.
  22: () => {},
  // Belohnungen, eingelöste Belohnungen, Wichtige Nummern: leer anlegen (unten). Einkaufsliste bekommt einen eigenen
  // Schalter – wer den Essensplaner an hatte, behält die Liste (normalizeSettings übernimmt dessen Stand).
  23: () => {},
  // Eltern-PIN fürs Wand-iPad (parentPin, unten null) und Schalter settings.wall.kidsCreate (normalizeSettings, Standard aus).
  24: () => {},
  // Urlaubstage je Elternteil (Member.vacationDays, optional) und A/B-Wochen im Stundenplan (Timetable.cellsB/abStart, optional):
  // nichts umzustellen – die höhere Version schützt den Rückweg beim Update.
  25: () => {},
  // Wichtige Nummern: Sprechzeiten, Adresse und Symbol ('' = automatisch) – bestehende Einträge bekommen leere Felder.
  26: (db) => {
    for (const c of db.contacts ?? []) { c.hours ??= ''; c.address ??= ''; c.icon ??= ''; }
  },
  // Personen ohne gewähltes Symbol: Platzhalter 🙂 ⇒ '' (zeigt den Anfangsbuchstaben auf der Personenfarbe)
  27: (db) => {
    for (const m of db.members ?? []) if (m.emoji === '🙂') m.emoji = '';
  },
  // Kalender-Links für mehrere Personen: „für wen“ (memberIds) getrennt von „wo eingeordnet“ (memberId)
  28: (db) => {
    for (const c of db.calendars ?? []) c.memberIds ??= c.memberId ? [c.memberId] : [];
  },
  // Vorfreude-Schalter am Termin (LocalEvent.countdown, optional): nichts umzustellen – die höhere Version schützt
  // den Rückweg beim Update (eine ältere Version würde den Schalter beim nächsten Speichern still verwerfen).
  29: () => {},
  // Stundenplan abschaltbar (settings.features.school, normalizeSettings, Standard an ⇒ bestehende sehen ihn weiter).
  // Nichts umzustellen – die höhere Version schützt den Rückweg beim Update.
  30: () => {},
  // „Für wen?“ bei Terminen aus Online-Kalendern (Google, Outlook, iCloud): neue, anfangs leere Zuordnung
  31: (db) => {
    db.eventPeople ??= {};
  },
  // „Für wen?“ für ganze Serien (PeopleChoice.series/of): nichts umzustellen – die höhere Version schützt den Rückweg
  // (eine ältere Version würde Serien-Einträge nach Alter aufräumen).
  32: () => {},
  // Routinen (settings.todos.routines, normalizeSettings legt Morgen-/Abendroutine an) und Todo.routine (optional):
  // nichts umzustellen – die höhere Version schützt den Rückweg (eine ältere Version würde die Routine still verwerfen).
  33: () => {},
  // Personenfarben etwas kräftiger: frühere Pastelltöne auf die neue Farbe gleichen Namens; eigene Farben bleiben
  34: (db) => {
    db.members = db.members.map((m) => ({ ...m, color: SOFT_TO_STRONG[m.color.toLowerCase()] ?? m.color }));
  },
  // Eigene Farbe für „Alle“ (settings.familyColor, normalizeSettings, Standard '' = Grau wie bisher). Nichts umzustellen –
  // die höhere Version schützt den Rückweg (eine ältere Version würde die Farbe beim nächsten Speichern still verwerfen).
  35: () => {},
  // App-Stand je Gerät (Session.app/device, optional): nichts umzustellen – die höhere Version hält die Datei
  // von älteren Versionen fern, die den Zustand je Gerät nicht kennen.
  36: () => {},
  // Abendmodus (settings.display.evening, normalizeSettings: an, ab 19 Uhr). Nichts umzustellen – die höhere Version
  // schützt den Rückweg (eine ältere Version würde die Einstellung beim nächsten Speichern still verwerfen).
  37: () => {},
  // Personentyp „Verwandte“ (Member.relative, optional, fehlt = nein): nichts umzustellen – die höhere Version hält
  // die Datei von älteren Versionen fern, die Verwandte wieder als Kind behandeln würden.
  38: () => {},
  // „Schulfrei“ am Ganztags-Termin (LocalEvent.schoolFree, optional, fehlt = nein): nichts umzustellen – die höhere
  // Version schützt den Rückweg (eine ältere Version würde den Schalter beim nächsten Speichern still verwerfen).
  39: () => {},
};

export function migrate(raw: Old): Db {
  const db = raw as Db;
  for (let step = STEPS[db.version]; step; step = STEPS[db.version]) {
    step(db, raw);
    db.version += 1;
  }
  // Auf aktuellen Stand bringen, was in jeder Version fehlen koennte
  for (const k of ['members', 'users', 'sessions', 'calendars', 'accounts', 'events', 'todos', 'meals', 'timetables', 'pushSubs', 'todoLog', 'rewards', 'redemptions', 'contacts'] as const) db[k] ??= [];
  db.holidayCache ??= null;
  db.parentPin ??= null;
  db.vapid ??= null;
  db.starTotals ??= {};
  db.geoCache ??= {};
  db.rankSeen ??= {};
  db.eventPeople ??= {};
  db.remindersCheckedAt ??= null;
  db.users = db.users.map((u) => ({ ...u, reminders: normalizeReminders(u.reminders) }));
  db.calendars = db.calendars.map((c) => ({ ...c, lastSync: c.lastSync ?? null, lastError: c.lastError ?? null, account: c.account ?? '' }));
  db.settings = normalizeSettings(db.settings);
  return db;
}
