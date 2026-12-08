// Familienweite Einstellungen: Typ, Standardwerte und Pruefung (rein, ohne Seiteneffekte -> gut testbar).
import { isRegion, type Region } from './holidays.ts';
import { cleanText } from './text.ts';
import { DEFAULT_ROUTINES, normalizeRoutines, type Routine } from './routines.ts';
import { PASTELS } from './palette.ts';

export type ThemeName = 'auto' | 'light' | 'dark' | 'wood';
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
    /** Nach X Minuten ohne Beruehrung zurueck zu "Kalender, heute". 0 = aus */
    idleMinutes: number;
    showSeconds: boolean;
    /** Ruhemodus nachts am Wand-Display: grosse gedimmte Uhr + naechster Termin (from–to Uhr, ueber Mitternacht) */
    quiet: { from: number; to: number };
    /** Abendmodus: ab `from` Uhr gedimmt und warm, bis die Ruhezeit morgens endet (quiet.to); gilt wie der Ruhemodus je Gerät */
    evening: { on: boolean; from: number };
  };
  /** familyColumn = Spalte „Alle“ bei Aufgaben · kidDay = Knopf „Mein Tag“ bei Kindern ·
   *  templates = Vorlagen zum schnellen Hinzufuegen · ranks = Stufen fuer Kinder (befoerdert nach Sternen) ·
   *  rewards = Belohnungen gegen Sterne (Eltern legen fest, Kinder loesen in „Mein Tag“ ein) ·
   *  countdown = „noch N-mal schlafen“ bis Urlaub, Geburtstag, Ferien (in „Mein Tag“) ·
   *  routines = Gruppen wie Morgen-/Abendroutine, optional erst ab einer Uhrzeit sichtbar (shared/routines.ts) */
  todos: { keepDoneDays: number; familyColumn: boolean; kidDay: boolean; templates: boolean; ranks: boolean; rewards: boolean; countdown: boolean; routines: Routine[] };
  /** weather: Wetter in der Kopfzeile (fragt Open-Meteo direkt vom Geraet nach der eingestellten Stadt).
   *  Schickt etwas nach draußen ⇒ bei neuer Einrichtung aus; wer es einschaltet, behält es (bis er es selbst ausschaltet). */
  /** shopping = Einkaufsliste (eigenständig, unabhängig vom Essensplaner) · contacts = Wichtige Nummern (Ärzte, Schule, Notfall) ·
   *  school = Stundenplan (Leiste, Einstellungen; aus ⇒ Pläne bleiben gespeichert, nur unsichtbar) */
  features: { mealPlanner: boolean; weather: boolean; vacation: boolean; shopping: boolean; contacts: boolean; school: boolean };
  /** Wand-iPad (Kinder): kidsCreate = Termine/Aufgaben ohne Eltern-PIN anlegen (für Kinder, die schon lesen und schreiben) */
  wall: { kidsCreate: boolean };
  /** Feiertage und Schulferien im Kalender (Bundesland, in dem die Kinder zur Schule gehen) */
  /** region = Feiertage (Wohnort); schoolRegions = Schulferien, auch mehrere Laender (z. B. Berlin + Brandenburg) */
  holidays: { region: Region; public: boolean; school: boolean; schoolRegions: Region[] };
}

export const DEFAULT_SETTINGS: Settings = {
  familyName: 'Familie',
  familyColor: '',
  theme: 'auto', // neue Einrichtungen: nachts automatisch dunkel (autoDark); bestehende behalten ihr Design
  autoDark: { from: 20, to: 7 },
  location: { name: 'Berlin', lat: 52.52, lon: 13.405 },
  tempUnit: 'c',
  calendar: { defaultView: 'week', dayStart: 6, dayEnd: 22, showWeekNumbers: true, dimPast: false, map: false },
  display: { idleMinutes: 5, showSeconds: false, quiet: { from: 22, to: 6 }, evening: { on: true, from: 19 } },
  todos: { keepDoneDays: 3, familyColumn: true, kidDay: true, templates: true, ranks: true, rewards: false, countdown: true, routines: DEFAULT_ROUTINES },
  features: { mealPlanner: false, weather: false, vacation: false, shopping: false, contacts: false, school: true },
  holidays: { region: 'BE', public: true, school: true, schoolRegions: ['BE'] },
  wall: { kidsCreate: false },
};

type Patch = Record<string, unknown>;
const obj = (v: unknown): Patch => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Patch) : {});
const int = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : undefined;
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined);
const pick = <T extends string>(v: unknown, allowed: readonly T[]) => (allowed.includes(v as T) ? (v as T) : undefined);
const or = <T>(v: T | undefined, fallback: T) => (v === undefined ? fallback : v);

/** '' (Grau) oder eine Farbe der Auswahl (klein geschrieben); alles andere ungültig */
const familyColor = (v: unknown): string | undefined =>
  v === '' ? '' : typeof v === 'string' ? PASTELS.find((c) => c.hex === v.toLowerCase())?.hex : undefined;

/**
 * Uebernimmt nur gueltige Felder aus `patch`. Unbekanntes/Ungueltiges wird ignoriert.
 * `themeOnly`: Wand-Display darf nur das Design aendern.
 */
export function mergeSettings(cur: Settings, patchIn: unknown, themeOnly = false): Settings {
  const p = obj(patchIn);
  const next: Settings = structuredClone(cur);
  next.theme = or(pick(p.theme, ['auto', 'light', 'dark', 'wood'] as const), cur.theme);
  if (themeOnly) return next;

  if (cleanText(p.familyName, 40)) next.familyName = cleanText(p.familyName, 40);
  next.familyColor = or(familyColor(p.familyColor), cur.familyColor ?? DEFAULT_SETTINGS.familyColor);
  next.tempUnit = or(pick(p.tempUnit, ['c', 'f'] as const), cur.tempUnit);

  const ad = obj(p.autoDark);
  next.autoDark = { from: or(int(ad.from, 0, 23), cur.autoDark.from), to: or(int(ad.to, 0, 23), cur.autoDark.to) };

  const l = obj(p.location);
  if (typeof l.lat === 'number' && typeof l.lon === 'number' && Math.abs(l.lat) <= 90 && Math.abs(l.lon) <= 180) {
    next.location = { name: cleanText(l.name, 80) || 'Zuhause', lat: l.lat, lon: l.lon };
  }

  const c = obj(p.calendar);
  const cc = cur.calendar;
  next.calendar = {
    defaultView: or(pick(c.defaultView, CAL_VIEWS), cc.defaultView),
    dayStart: or(int(c.dayStart, 0, 12), cc.dayStart),
    dayEnd: or(int(c.dayEnd, 13, 24), cc.dayEnd),
    showWeekNumbers: or(bool(c.showWeekNumbers), cc.showWeekNumbers),
    dimPast: or(bool(c.dimPast), cc.dimPast),
    map: or(bool(c.map), cc.map ?? DEFAULT_SETTINGS.calendar.map),
  };

  const d = obj(p.display);
  next.display = {
    idleMinutes: or(int(d.idleMinutes, 0, 120), cur.display.idleMinutes),
    showSeconds: or(bool(d.showSeconds), cur.display.showSeconds),
    quiet: {
      from: or(int(obj(d.quiet).from, 0, 23), cur.display.quiet?.from ?? DEFAULT_SETTINGS.display.quiet.from),
      to: or(int(obj(d.quiet).to, 0, 23), cur.display.quiet?.to ?? DEFAULT_SETTINGS.display.quiet.to),
    },
    evening: {
      on: or(bool(obj(d.evening).on), cur.display.evening?.on ?? DEFAULT_SETTINGS.display.evening.on),
      from: or(int(obj(d.evening).from, 0, 23), cur.display.evening?.from ?? DEFAULT_SETTINGS.display.evening.from),
    },
  };
  const td = obj(p.todos);
  const ct = { ...DEFAULT_SETTINGS.todos, ...cur.todos };
  next.todos = {
    keepDoneDays: or(int(td.keepDoneDays, 0, 60), ct.keepDoneDays),
    familyColumn: or(bool(td.familyColumn), ct.familyColumn),
    kidDay: or(bool(td.kidDay), ct.kidDay),
    templates: or(bool(td.templates), ct.templates),
    ranks: or(bool(td.ranks), ct.ranks),
    rewards: or(bool(td.rewards), ct.rewards),
    countdown: or(bool(td.countdown), ct.countdown),
    routines: normalizeRoutines(td.routines) ?? structuredClone(ct.routines),
  };
  const pf = obj(p.features);
  next.features = {
    mealPlanner: or(bool(pf.mealPlanner), cur.features.mealPlanner),
    weather: or(bool(pf.weather), cur.features.weather ?? DEFAULT_SETTINGS.features.weather),
    vacation: or(bool(pf.vacation), cur.features.vacation ?? DEFAULT_SETTINGS.features.vacation),
    shopping: or(bool(pf.shopping), cur.features.shopping ?? DEFAULT_SETTINGS.features.shopping),
    contacts: or(bool(pf.contacts), cur.features.contacts ?? DEFAULT_SETTINGS.features.contacts),
    school: or(bool(pf.school), cur.features.school ?? DEFAULT_SETTINGS.features.school),
  };
  next.wall = { kidsCreate: or(bool(obj(p.wall).kidsCreate), cur.wall?.kidsCreate ?? DEFAULT_SETTINGS.wall.kidsCreate) };
  const h = obj(p.holidays);
  const ch = cur.holidays ?? DEFAULT_SETTINGS.holidays;
  const region = isRegion(h.region) ? h.region : ch.region;
  const picked = Array.isArray(h.schoolRegions) ? [...new Set(h.schoolRegions.filter(isRegion))] : null;
  next.holidays = {
    region, public: or(bool(h.public), ch.public), school: or(bool(h.school), ch.school),
    // Mindestens ein Land; alte Einstellungen ohne Liste: das Feiertags-Land
    schoolRegions: picked?.length ? picked : ch.schoolRegions?.length ? ch.schoolRegions : [region],
  };
  return next;
}

/** Fuer die Speicher-Migration: beliebige alte Einstellungen auf das aktuelle Schema heben. */
export function normalizeSettings(raw: unknown): Settings {
  const r = obj(raw);
  const rf = obj(r.features);
  // Einkaufsliste war früher an den Essensplaner gekoppelt ⇒ ohne eigenen Wert dessen Stand übernehmen
  const features = 'shopping' in rf ? rf : { ...rf, shopping: rf.mealPlanner };
  const legacy = { display: { showSeconds: r.showSeconds, ...obj(r.display) }, features };
  return mergeSettings(DEFAULT_SETTINGS, { ...r, ...legacy });
}
