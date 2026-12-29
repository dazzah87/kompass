// Familienweite Einstellungen: Pruefung und Zusammenfuehren (rein, ohne Seiteneffekte -> gut testbar).
// Aufbau und Standardwerte: shared/settings-types.ts (hier weiter exportiert).
import { cleanAlbumIds } from './album.ts';
import { isAutoFeature, type FeatureUse } from './featureUse.ts';
import { isRegion } from './holidays.ts';
import { cleanNavOrder } from './navOrder.ts';
import { cleanText } from './text.ts';
import { normalizeRoutines } from './routines.ts';
import { parseKidViews } from './kidView.ts';
import { parseWeekGoals } from './weekGoal.ts';
import { PASTELS } from './palette.ts';
import { CAL_VIEWS, DEFAULT_SETTINGS, type Settings } from './settings-types.ts';

export { CAL_VIEWS, DEFAULT_SETTINGS } from './settings-types.ts';
export type { CalView, Settings, ThemeName } from './settings-types.ts';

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
  next.theme = or(pick(p.theme, ['auto', 'light', 'dark'] as const), cur.theme);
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
    idleTarget: or(pick(d.idleTarget, ['start', 'calendar'] as const), cur.display.idleTarget ?? DEFAULT_SETTINGS.display.idleTarget),
    showSeconds: or(bool(d.showSeconds), cur.display.showSeconds),
    quiet: {
      from: or(int(obj(d.quiet).from, 0, 23), cur.display.quiet?.from ?? DEFAULT_SETTINGS.display.quiet.from),
      to: or(int(obj(d.quiet).to, 0, 23), cur.display.quiet?.to ?? DEFAULT_SETTINGS.display.quiet.to),
    },
    evening: {
      on: or(bool(obj(d.evening).on), cur.display.evening?.on ?? DEFAULT_SETTINGS.display.evening.on),
      from: or(int(obj(d.evening).from, 0, 23), cur.display.evening?.from ?? DEFAULT_SETTINGS.display.evening.from),
    },
    // Fotos selbst nie über die Einstellungen (nur routes/album.ts) – sonst blieben Dateien ohne Eintrag liegen
    photos: {
      on: or(bool(obj(d.photos).on), cur.display.photos?.on ?? DEFAULT_SETTINGS.display.photos.on),
      ids: [...(cur.display.photos?.ids ?? [])],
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
    // immer die ganze Liste (Person → Ziel); wer fehlt, bekommt in der Ansicht „Liste“ die Vorgabe
    weekGoals: parseWeekGoals(td.weekGoals) ?? structuredClone(ct.weekGoals),
    // immer die ganze Liste (Person → Ansicht); wer fehlt, hat Bilder
    kidViews: parseKidViews(td.kidViews) ?? structuredClone(ct.kidViews),
  };
  const pf = obj(p.features);
  next.features = {
    calendar: or(bool(pf.calendar), cur.features.calendar ?? DEFAULT_SETTINGS.features.calendar),
    weather: or(bool(pf.weather), cur.features.weather ?? DEFAULT_SETTINGS.features.weather),
    vacation: or(bool(pf.vacation), cur.features.vacation ?? DEFAULT_SETTINGS.features.vacation),
    shopping: or(bool(pf.shopping), cur.features.shopping ?? DEFAULT_SETTINGS.features.shopping),
    contacts: or(bool(pf.contacts), cur.features.contacts ?? DEFAULT_SETTINGS.features.contacts),
    school: or(bool(pf.school), cur.features.school ?? DEFAULT_SETTINGS.features.school),
    chores: or(bool(pf.chores), cur.features.chores ?? DEFAULT_SETTINGS.features.chores),
    lists: or(bool(pf.lists), cur.features.lists ?? DEFAULT_SETTINGS.features.lists),
    home: or(bool(pf.home), cur.features.home ?? DEFAULT_SETTINGS.features.home),
  };
  next.navOrder = cleanNavOrder(p.navOrder) ?? cleanNavOrder(cur.navOrder) ?? [...DEFAULT_SETTINGS.navOrder];
  next.autoHidden = keepHidden(cur.autoHidden, next.features);
  next.wall = { kidsCreate: or(bool(obj(p.wall).kidsCreate), cur.wall?.kidsCreate ?? DEFAULT_SETTINGS.wall.kidsCreate) };
  const h = obj(p.holidays);
  const ch = cur.holidays ?? DEFAULT_SETTINGS.holidays;
  const region = isRegion(h.region) ? h.region : ch.region;
  const picked = Array.isArray(h.schoolRegions) ? [...new Set(h.schoolRegions.filter(isRegion))] : null;
  next.holidays = {
    region,
    public: or(bool(h.public), ch.public),
    school: or(bool(h.school), ch.school),
    // Mindestens ein Land; alte Einstellungen ohne Liste: das Feiertags-Land
    schoolRegions: picked?.length ? picked : ch.schoolRegions?.length ? ch.schoolRegions : [region],
  };
  return next;
}

/** Ausgeblendetes bleibt vermerkt, solange der Bereich aus ist; wer ihn wieder einschaltet, löscht den Vermerk */
function keepHidden(raw: unknown, features: Settings['features']): FeatureUse {
  const out: FeatureUse = {};
  for (const [k, v] of Object.entries(obj(raw))) {
    if (isAutoFeature(k) && !features[k] && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) out[k] = v;
  }
  return out;
}

/** Fuer die Speicher-Migration: beliebige alte Einstellungen auf das aktuelle Schema heben. */
export function normalizeSettings(raw: unknown): Settings {
  const r = obj(raw);
  const rf = obj(r.features);
  // früherer Essensplaner-Schalter: übernimmt Schritt 48 (server/migrations.ts) – hier nur noch Unbekanntes
  const legacy = { display: { showSeconds: r.showSeconds, ...obj(r.display) }, features: rf };
  const s = mergeSettings(DEFAULT_SETTINGS, { ...r, ...legacy });
  s.autoHidden = keepHidden(r.autoHidden, s.features);
  s.display.photos.ids = cleanAlbumIds(obj(obj(r.display).photos).ids);
  return s;
}
