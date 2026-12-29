// Familienweite Einstellungen: Aufbau und Standardwerte. Prüfen und Zusammenführen: shared/settings.ts.
import type { FeatureUse } from './featureUse.ts';
import type { Region } from './holidays.ts';
import { NAV_FEATURES, type NavFeature } from './navOrder.ts';
import { DEFAULT_ROUTINES, type Routine } from './routines.ts';
import type { KidViewChoice } from './kidView.ts';
import type { WeekGoal } from './weekGoal.ts';

export type ThemeName = 'auto' | 'light' | 'dark';
/** Woche (Mo–So, Standard), zwei Wochen, Monat. Die Woche beginnt immer am Montag. */
export type CalView = 'day' | 'week' | '2week' | 'month';
export const CAL_VIEWS: CalView[] = ['day', 'week', '2week', 'month'];

export interface Settings {
  familyName: string;
  /** Farbe für „Alle“ (Termine und Aufgaben ohne Person, Spalte „Alle“): eine der Personenfarben, '' = Grau (Standard) */
  familyColor: string;
  theme: ThemeName;
  /** "Auto"-Design: dunkel ab `from` Uhr bis `to` Uhr */
  autoDark: { from: number; to: number };
  location: { name: string; lat: number; lon: number };
  tempUnit: 'c' | 'f';
  calendar: {
    defaultView: CalView;
    /** Sichtbarer Bereich im Zeitraster (volle Stunden) */
    dayStart: number;
    dayEnd: number;
    showWeekNumbers: boolean;
    dimPast: boolean;
    /** Kleine Karte im Termin: Ortstext wird bei OpenStreetMap nachgeschlagen (nur beim Oeffnen, gespeichert) */
    map: boolean;
  };
  display: {
    /** Nach X Minuten ohne Beruehrung zurueck zu "Kalender, heute" bzw. zur Startseite (idleTarget). 0 = aus */
    idleMinutes: number;
    /** Wohin der Leerlauf führt: Startseite oder Kalender (heute); Kalender aus ⇒ immer Startseite */
    idleTarget: 'start' | 'calendar';
    showSeconds: boolean;
    /** Ruhemodus nachts am Wand-Display: grosse gedimmte Uhr + naechster Termin (from–to Uhr, ueber Mitternacht) */
    quiet: { from: number; to: number };
    /** Abendmodus: ab `from` Uhr gedimmt und warm, bis die Ruhezeit morgens endet (quiet.to); gilt wie der Ruhemodus je Gerät */
    evening: { on: boolean; from: number };
    /** Familienfotos im Ruhemodus (erste Stunde der Ruhezeit, shared/album.ts): on = an/aus für die Familie;
     *  ids = Fotos in Reihenfolge – schreibt nur der Server (server/routes/album.ts), PUT /settings ändert sie nie */
    photos: { on: boolean; ids: string[] };
  };
  /** familyColumn = Spalte „Alle“ bei Aufgaben · kidDay = Knopf „Mein Tag“ bei Kindern ·
   *  templates = Vorlagen zum schnellen Hinzufuegen · ranks = Stufen fuer Kinder (befoerdert nach Sternen) ·
   *  rewards = Belohnungen gegen Sterne (Eltern legen fest, Kinder loesen in „Mein Tag“ ein) ·
   *  countdown = „noch N-mal schlafen“ bis Urlaub, Geburtstag, Ferien (in „Mein Tag“) ·
   *  routines = Gruppen wie Morgen-/Abendroutine, optional erst ab einer Uhrzeit sichtbar (shared/routines.ts) ·
   *  weekGoals = Wochenziel je Kind (Person → Ziel, shared/weekGoal.ts), gilt nur in der Ansicht „Liste“ ·
   *  kidViews = Ansicht von „Mein Tag“ je Kind (Person → Bilder/Liste, shared/kidView.ts); fehlt = Bilder */
  todos: {
    keepDoneDays: number;
    familyColumn: boolean;
    kidDay: boolean;
    templates: boolean;
    ranks: boolean;
    rewards: boolean;
    countdown: boolean;
    routines: Routine[];
    weekGoals: Record<string, WeekGoal>;
    kidViews: Record<string, KidViewChoice>;
  };
  /** weather = Wetter in der Kopfzeile (fragt Open-Meteo direkt vom Geraet nach der eingestellten Stadt; schickt etwas nach
   *  draußen ⇒ bei neuer Einrichtung aus, wer es einschaltet, behält es) · shopping = Einkaufsliste
   *  · contacts = Wichtige Nummern (Ärzte, Schule, Notfall) ·
   *  school = Stundenplan (Leiste, Einstellungen; aus ⇒ Pläne bleiben gespeichert, nur unsichtbar) ·
   *  chores = Aufgaben (mit „Mein Tag“), lists = Listen (To-Do, Einkauf) – aus ⇒ Einträge bleiben gespeichert, nur unsichtbar
   *  und ohne Erinnerung (shared/features.ts). Auch der Kalender lässt sich abschalten (Dez. 2026, seit es die Startseite gibt):
   *  dann ohne Leiste, Kachel „Heute“, „Neu → Termin“, Termine in der Suche und Termin-Erinnerungen. */
  features: {
    calendar: boolean;
    weather: boolean;
    vacation: boolean;
    shopping: boolean;
    contacts: boolean;
    school: boolean;
    chores: boolean;
    lists: boolean;
    home: boolean;
  };
  /** Reihenfolge der Bereiche in der Leiste unter dem Kalender (immer alle, auch ausgeschaltete; shared/navOrder.ts) */
  navOrder: NavFeature[];
  /** Von Kompass ausgeblendet, weil vier Wochen niemand den Bereich benutzt hat (Tag YYYY-MM-DD; shared/featureUse.ts).
   *  Nur der Server setzt Einträge; Wiedereinschalten entfernt sie. */
  autoHidden: FeatureUse;
  /** Wand-iPad (Kinder): kidsCreate = Termine/Aufgaben ohne Eltern-PIN anlegen (für Kinder, die schon lesen und schreiben) */
  wall: { kidsCreate: boolean };
  /** Feiertage und Schulferien im Kalender: region = Feiertage (Wohnort); schoolRegions = Schulferien (Bundesland, in dem die
   *  Kinder zur Schule gehen), auch mehrere Laender (z. B. Berlin + Brandenburg) */
  holidays: { region: Region; public: boolean; school: boolean; schoolRegions: Region[] };
}

export const DEFAULT_SETTINGS: Settings = {
  familyName: 'Familie',
  familyColor: '',
  theme: 'auto', // neue Einrichtungen: nachts automatisch dunkel (autoDark); bestehende behalten ihr Design
  autoDark: { from: 20, to: 7 },
  location: { name: 'Berlin', lat: 52.52, lon: 13.405 },
  tempUnit: 'c',
  calendar: { defaultView: 'week', dayStart: 8, dayEnd: 18, showWeekNumbers: true, dimPast: false, map: false },
  display: {
    idleMinutes: 5,
    idleTarget: 'calendar',
    showSeconds: false,
    quiet: { from: 22, to: 6 },
    evening: { on: true, from: 19 },
    photos: { on: false, ids: [] },
  },
  todos: {
    keepDoneDays: 3,
    familyColumn: true,
    kidDay: true,
    templates: true,
    ranks: true,
    rewards: false,
    countdown: true,
    routines: DEFAULT_ROUTINES,
    weekGoals: {},
    kidViews: {},
  },
  features: {
    calendar: true,
    weather: false,
    vacation: false,
    shopping: false,
    contacts: false,
    school: true,
    chores: true,
    lists: true,
    home: false,
  },
  navOrder: [...NAV_FEATURES],
  autoHidden: {},
  holidays: { region: 'BE', public: true, school: true, schoolRegions: ['BE'] },
  wall: { kidsCreate: false },
};
