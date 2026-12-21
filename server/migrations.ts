// Alte Dateiversionen schrittweise bis DB_VERSION anheben. Nie Daten wegwerfen.
// Neuer Schritt: Eintrag `[alteVersion]: (db) => …` unten anfuegen, DB_VERSION (schema.ts) erhoehen, Test in store.test.ts.
import { normalizeReminders } from '../shared/reminders.ts';
import { normalizeSettings } from '../shared/settings.ts';
import { SOFT_TO_STRONG } from '../shared/palette.ts';
import { MORNING_UNTIL } from '../shared/routines.ts';
import { kindFromText } from '../shared/problems.ts';
import { CONTACT_PRESETS, LEGACY_KINDS, MAX_CONTACTS } from '../shared/contacts.ts';
import { LEGACY_STEPS, type Old } from './migrationsLegacy.ts';
import { DB_VERSION, uid, type Db } from './schema.ts';

/**
 * Schritt ohne Umbau: nur neue optionale Felder oder Einstellungen. Die höhere Version ist trotzdem nötig –
 * eine ältere Kompass-Version (Rückweg beim Update) würde die Datei sonst laden und beim Speichern alles
 * verwerfen, was `normalizeSettings`/`normalizeReminders` nicht kennt. So lehnt sie die Datei ab (`assertNotNewer`).
 */
const versionOnly = (): void => {};

/** Schritt von Version n nach n + 1 (1 … 20 in server/migrationsLegacy.ts) */
export const STEPS: Record<number, (db: Db, raw: Old) => void> = {
  ...LEGACY_STEPS,
  // Aufgaben: neue Wiederholung „an Schultagen“ (repeat 'school'). Nichts umzustellen – die höhere Version sorgt nur
  // dafür, dass eine ältere Kompass-Version (Rückweg beim Update) diese Datei nicht falsch liest, sondern ablehnt.
  21: versionOnly,
  // Urlaubsansicht: Termine mit `vacation` (optional) und Schalter settings.features.vacation (normalizeSettings, Standard aus).
  // Bestehendes bleibt; die höhere Version schützt wie oben den Rückweg.
  22: versionOnly,
  // Belohnungen, eingelöste Belohnungen, Wichtige Nummern: leer anlegen (unten). Einkaufsliste bekommt einen eigenen
  // Schalter – wer den Essensplaner an hatte, behält die Liste (Schritt 48 übernimmt dessen Stand).
  23: versionOnly,
  // Eltern-PIN fürs Wand-iPad (parentPin, unten null) und Schalter settings.wall.kidsCreate (normalizeSettings, Standard aus).
  24: versionOnly,
  // Urlaubstage je Elternteil (Member.vacationDays, optional) und A/B-Wochen im Stundenplan (Timetable.cellsB/abStart, optional):
  // nichts umzustellen – die höhere Version schützt den Rückweg beim Update.
  25: versionOnly,
  // Wichtige Nummern: Sprechzeiten, Adresse und Symbol ('' = automatisch) – bestehende Einträge bekommen leere Felder.
  26: (db) => {
    for (const c of db.contacts ?? []) {
      c.hours ??= '';
      c.address ??= '';
      c.icon ??= '';
    }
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
  29: versionOnly,
  // Stundenplan abschaltbar (settings.features.school, normalizeSettings, Standard an ⇒ bestehende sehen ihn weiter).
  // Nichts umzustellen – die höhere Version schützt den Rückweg beim Update.
  30: versionOnly,
  // „Für wen?“ bei Terminen aus Online-Kalendern (Google, Outlook, iCloud): neue, anfangs leere Zuordnung
  31: (db) => {
    db.eventPeople ??= {};
  },
  // „Für wen?“ für ganze Serien (PeopleChoice.series/of): nichts umzustellen – die höhere Version schützt den Rückweg
  // (eine ältere Version würde Serien-Einträge nach Alter aufräumen).
  32: versionOnly,
  // Routinen (settings.todos.routines, normalizeSettings legt Morgen-/Abendroutine an) und Todo.routine (optional):
  // nichts umzustellen – die höhere Version schützt den Rückweg (eine ältere Version würde die Routine still verwerfen).
  33: versionOnly,
  // Personenfarben etwas kräftiger: frühere Pastelltöne auf die neue Farbe gleichen Namens; eigene Farben bleiben
  34: (db) => {
    db.members = db.members.map((m) => ({ ...m, color: SOFT_TO_STRONG[m.color.toLowerCase()] ?? m.color }));
  },
  // Eigene Farbe für „Alle“ (settings.familyColor, normalizeSettings, Standard '' = Grau wie bisher). Nichts umzustellen –
  // die höhere Version schützt den Rückweg (eine ältere Version würde die Farbe beim nächsten Speichern still verwerfen).
  35: versionOnly,
  // App-Stand je Gerät (Session.app/device, optional): nichts umzustellen – die höhere Version hält die Datei
  // von älteren Versionen fern, die den Zustand je Gerät nicht kennen.
  36: versionOnly,
  // Abendmodus (settings.display.evening, normalizeSettings: an, ab 19 Uhr). Nichts umzustellen – die höhere Version
  // schützt den Rückweg (eine ältere Version würde die Einstellung beim nächsten Speichern still verwerfen).
  37: versionOnly,
  // Personentyp „Verwandte“ (Member.relative, optional, fehlt = nein): nichts umzustellen – die höhere Version hält
  // die Datei von älteren Versionen fern, die Verwandte wieder als Kind behandeln würden.
  38: versionOnly,
  // „Schulfrei“ am Ganztags-Termin (LocalEvent.schoolFree, optional, fehlt = nein): nichts umzustellen – die höhere
  // Version schützt den Rückweg (eine ältere Version würde den Schalter beim nächsten Speichern still verwerfen).
  39: versionOnly,
  // Zugangsdaten der Online-Kalender verschlüsselt (accounts[].secret als Text „v1:…“, Schlüssel data/secret.key,
  // server/secretBox.ts – beim Laden und Speichern, nicht hier). Nichts umzustellen – die höhere Version hält die Datei
  // von älteren Versionen fern (sie läsen den Text als Objekt und alle Konten meldeten „Zugang abgelaufen“) und sorgt
  // beim Update für die Kopie „vor-update“.
  40: versionOnly,
  // Erinnerung je eigenem Termin (LocalEvent.reminders, optional, fehlt = wie im Login): nichts umzustellen – die
  // höhere Version schützt den Rückweg (eine ältere Version würde die Wahl beim nächsten Speichern still verwerfen).
  41: versionOnly,
  // Grund der letzten Störung als Feld (lastErrorKind an Kalender-Links und Konten, server/errorKind.ts): für schon
  // gespeicherte Fehler einmal aus dem Text bestimmt – danach hält ihn der Server beim Fehler selbst fest.
  42: (db) => {
    for (const x of [...db.calendars, ...db.accounts]) x.lastErrorKind = x.lastError ? kindFromText(x.lastError) : null;
  },
  // Ungenutztes ausblenden (db.featureUse, settings.autoHidden): anfangs leer – die Frist von vier Wochen beginnt beim
  // ersten Start der neuen Version (server/featureUse.ts), damit nach dem Update nichts sofort verschwindet.
  43: (db) => {
    db.featureUse = {};
  },
  // Sterne mit Augenmaß: „Ohne Stern weiterführen“ (Todo.noStar, optional, fehlt = mit Stern) und Wochenziel je Kind
  // (settings.todos.weekGoals, normalizeSettings legt {} an). Nichts umzustellen – die höhere Version schützt den Rückweg
  // (eine ältere Version würde beides still verwerfen und wieder Sterne vergeben).
  44: versionOnly,
  // Raster nach den Terminen: „Sichtbar von–bis“ ist jetzt nur die Spanne, die immer zu sehen ist (Termine davor oder
  // danach erweitern sie). Der alte Standard 6–22 wird zum neuen 8–18; selbst gewählte Zeiten bleiben.
  45: (db) => {
    const c = db.settings?.calendar;
    if (c?.dayStart === 6 && c.dayEnd === 22) {
      c.dayStart = 8;
      c.dayEnd = 18;
    }
  },
  // To-Do-Liste: ein Eintrag für mehrere Personen (Todo.alsoIds, optional, fehlt = nur memberId). Nichts umzustellen –
  // die höhere Version schützt den Rückweg (eine ältere Version würde die weiteren Personen still verwerfen).
  46: versionOnly,
  // Routinen mit Ende (Routine.until, optional): Die Morgenroutine stand bis 18:00 offen da. Sie endet jetzt um 12:00 –
  // nur, wo sie noch ab ihrer Uhrzeit gilt; ohne Uhrzeit oder andere Routinen bleibt alles wie es war.
  47: (db) => {
    const morning = db.settings?.todos?.routines?.find((r) => r.id === 'morning');
    if (morning?.from && morning.until === undefined) morning.until = MORNING_UNTIL;
  },
  // Essensplaner entfernt (auf Wunsch): gespeicherte Mahlzeiten, Schalter und Nutzungsvermerk fallen weg. Die Kopie
  // „vor-update“ (scripts/update.sh) hält den alten Stand; die höhere Version hält ältere Versionen von der Datei fern.
  48: (db, raw) => {
    delete raw.meals;
    delete (db.featureUse as Record<string, unknown> | undefined)?.mealPlanner;
    const feats = db.settings?.features as Record<string, unknown> | undefined;
    // Sehr alte Dateien ohne eigenen Einkaufs-Schalter: die Liste hing am Essensplaner ⇒ dessen Stand übernehmen
    if (feats && !('shopping' in feats) && 'mealPlanner' in feats) feats.shopping = feats.mealPlanner;
    delete feats?.mealPlanner;
  },
  // Holz-Design entfernt (auf Wunsch): wer es als Familien-Design gewählt hatte, bekommt „Auto“ (tagsüber hell, nachts
  // dunkel) – wie neue Einrichtungen. Die Wahl je Gerät (localStorage) fängt src/lib/prefs.ts ab.
  49: (db) => {
    if ((db.settings as { theme?: string } | undefined)?.theme === 'wood') db.settings.theme = 'auto';
  },
  // Nummern als Liste mit Details: Sprechzeiten und Telefonsprechstunde je Wochentag, Webseite (alle anfangs leer; der
  // alte Freitext bleibt als „Weitere Hinweise“). Der frühere Vorschlag für die 112 heißt jetzt „Feuerwehr & Notarzt“.
  50: (db) => {
    for (const c of Array.isArray(db.contacts) ? db.contacts : []) {
      if (!c || typeof c !== 'object') continue;
      c.openHours ??= [];
      c.phoneHours ??= [];
      c.website ??= '';
      if (
        typeof c.phone === 'string' &&
        typeof c.name === 'string' &&
        c.phone.replace(/\D/g, '') === '112' &&
        /^(Feuerwehr & Rettungsdienst|Notruf \(Feuerwehr, Rettungsdienst\))$/.test(c.name)
      )
        c.name = 'Feuerwehr & Notarzt';
    }
  },
  // Aufgaben und Listen abschaltbar (settings.features.chores/lists, normalizeSettings, Standard an ⇒ bestehende sehen
  // beides weiter). Nichts umzustellen – die höhere Version schützt den Rückweg (eine ältere Version würde die Schalter
  // beim nächsten Speichern still verwerfen und Ausgeschaltetes wieder zeigen).
  51: versionOnly,
  // Schalter „Dienstreisen“ je Login (Hinweis am Vorabend). Standard an – ergänzt normalizeReminders unten; die höhere
  // Version schützt den Rückweg (eine ältere Version würde den Schalter beim Speichern still verwerfen).
  52: versionOnly,
  // Nummern: ausführlicher Name für die Details (Contact.fullName, anfangs leer = wie der kurze Name in der Liste)
  53: (db) => {
    for (const c of Array.isArray(db.contacts) ? db.contacts : []) if (c && typeof c === 'object') c.fullName ??= '';
  },
  // Vorlesestimme (settings.todos.voice, normalizeSettings, Standard 'eva'): nichts umzustellen – die höhere Version
  // schützt den Rückweg beim Update (eine ältere Version würde die gewählte Stimme beim nächsten Speichern verwerfen).
  54: versionOnly,
  // Microsoft-Stimmen wieder entfernt, nur noch Eva: gewählte Stimme (settings.todos.voice) weg
  55: (db) => {
    const todos = (db.settings as { todos?: Record<string, unknown> } | undefined)?.todos;
    if (todos && typeof todos === 'object') delete todos.voice;
  },
  // Familienfotos im Ruhemodus (settings.display.photos, normalizeSettings: aus, keine Fotos; Dateien data/photos/album-*).
  // Nichts umzustellen – die höhere Version schützt den Rückweg (eine ältere Version würde die Fotoliste still verwerfen).
  56: versionOnly,
  // Bereich „Home“ (heute „Musik“): Schalter settings.features.home (normalizeSettings, Standard aus); die damaligen
  // Verbindungen zu Sonos/Home Connect (db.home) entfernt Schritt 61
  57: versionOnly,
  // Bereiche in der Leiste sortierbar (settings.navOrder, normalizeSettings: Standard-Reihenfolge wie bisher).
  // Nichts umzustellen – die höhere Version schützt den Rückweg (eine ältere Version würde die Reihenfolge still verwerfen).
  58: versionOnly,
  // Platzhalter der Ersteinrichtung (Member.placeholder): nur unberührte Personen aus seed() markieren – gleiche Id, gleicher
  // Name, kein Symbol, Foto, Geburtsdatum, keine Verwandten-Markierung und kein Login dazu. Alles andere bleibt, wie es ist.
  59: (db) => {
    const linked = new Set((Array.isArray(db.users) ? db.users : []).map((u) => u?.memberId));
    for (const m of Array.isArray(db.members) ? db.members : []) {
      const n = /^m-([123])$/.exec(m?.id ?? '')?.[1];
      if (n && m.name === `Nutzer ${n}` && !m.emoji && !m.photo && !m.birthday && !m.relative && !linked.has(m.id)) m.placeholder = true;
    }
  },
  // Einkaufsliste ⇄ Cookidoo: Verbindung db.cookidoo (unten leer angelegt) und Todo.cookidoo (optional). Die höhere
  // Version schützt den Rückweg (eine ältere Version würde die Verbindung beim Speichern still verwerfen).
  60: versionOnly,
  // Sonos und Home Connect wieder entfernt (Musik = nur Radio und AirPlay): gespeicherte Verbindungen samt Tokens löschen
  61: (db) => {
    delete (db as unknown as Record<string, unknown>).home;
  },
  // Apotheken-Notdienst fest unter Notfall: Wer schon Nummern hat, sieht keine Vorschläge mehr – darum einmalig eintragen
  // (wie der Vorschlag, mit Webseite der Notdienstsuche). Nicht bei leerer Liste (dort stehen die Vorschläge samt 110/112),
  // nicht doppelt (gleiche Nummer, auch nur die Handy-Kurzwahl 22833) und nicht über die Höchstzahl. Löschen bleibt möglich.
  62: (db) => {
    const list = Array.isArray(db.contacts) ? db.contacts : [];
    const apo = CONTACT_PRESETS.find((p) => p.name === 'Apotheken-Notdienst');
    const digits = (s: unknown) => (typeof s === 'string' ? s.replace(/\D/g, '') : '');
    if (!apo || !list.length || list.length >= MAX_CONTACTS) return;
    if (list.some((c) => ['08000022833', '22833'].includes(digits(c?.phone)))) return;
    list.push({ id: `ct-${uid()}`, ...apo });
  },
  // Musik-Karte „Plexamp“: Verbindung db.plex (unten leer angelegt). Die höhere Version schützt den Rückweg
  // (eine ältere Version würde den Schlüssel beim Speichern still verwerfen).
  63: versionOnly,
  // Kategorien „Verein & Freizeit“ und „Haus & Handwerk“ entfallen (Wunsch: weniger Reiter): solche Einträge stehen unter „Weitere“
  64: (db) => {
    for (const c of Array.isArray(db.contacts) ? db.contacts : []) if (c && (LEGACY_KINDS as unknown[]).includes(c.kind)) c.kind = 'other';
  },
  // „Wer fährt, wer holt ab?“: db.eventRides (unten leer angelegt). Die höhere Version schützt den Rückweg.
  65: versionOnly,
  // Kalender abschaltbar (settings.features.calendar, an) und Leerlauf-Ziel (settings.display.idleTarget, Kalender):
  // normalizeSettings füllt beides. Die höhere Version schützt den Rückweg.
  66: versionOnly,
  // Kalender-Links verschlüsselt (calendars[].url als Text „v1:…“, server/calendarSeal.ts – beim Laden und Speichern,
  // nicht hier). Nichts umzustellen – die höhere Version hält die Datei von älteren Versionen fern (sie riefen den
  // verschlüsselten Text als Link ab, alle Kalender-Links meldeten einen Fehler).
  67: versionOnly,
};

export function migrate(raw: Old): Db {
  const db = raw as Db;
  for (let step = STEPS[db.version]; step; step = STEPS[db.version]) {
    step(db, raw);
    db.version += 1;
  }
  // Ohne bekannte Version liefe kein Schritt – die Datei gälte dann als aktuell, obwohl ihr Aufbau unbekannt ist
  if (db.version !== DB_VERSION)
    throw new Error(`Unbekannte Datenversion ${JSON.stringify(db.version ?? null)} – Datei stammt nicht aus Kompass oder ist beschädigt`);
  // Auf aktuellen Stand bringen, was in jeder Version fehlen koennte
  for (const k of [
    'members',
    'users',
    'sessions',
    'calendars',
    'accounts',
    'events',
    'todos',
    'timetables',
    'pushSubs',
    'todoLog',
    'rewards',
    'redemptions',
    'contacts',
  ] as const)
    db[k] ??= [];
  db.holidayCache ??= null;
  db.parentPin ??= null;
  db.vapid ??= null;
  db.starTotals ??= {};
  db.geoCache ??= {};
  db.rankSeen ??= {};
  db.eventPeople ??= {};
  db.eventRides ??= {};
  db.remindersCheckedAt ??= null;
  db.featureUse ??= {};
  db.cookidoo ??= { link: null, items: {} };
  db.plex ??= null;
  db.users = db.users.map((u) => ({ ...u, reminders: normalizeReminders(u.reminders) }));
  db.calendars = db.calendars.map((c) => ({
    ...c,
    lastSync: c.lastSync ?? null,
    lastError: c.lastError ?? null,
    account: c.account ?? '',
  }));
  db.settings = normalizeSettings(db.settings);
  return db;
}

/** Daten aus einer neueren Kompass-Version nicht anfassen (sonst gingen Felder verloren). */
export function assertNotNewer(raw: unknown) {
  const v = (raw as { version?: unknown } | null)?.version;
  if (typeof v === 'number' && v > DB_VERSION) {
    throw new Error(
      `db.json stammt aus einer neueren Kompass-Version (Datenstand ${v}, diese Version kennt ${DB_VERSION}). Bitte Kompass aktualisieren: bash scripts/update.sh`,
    );
  }
}
