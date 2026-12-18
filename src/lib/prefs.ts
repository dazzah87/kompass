import { CAL_VIEWS } from '../../shared/settings';
import type { CalView, ThemeName } from '../../shared/types';

/** Einstellungen nur fuer DIESES Geraet (z. B. iPhone dunkel, iPad hell). Liegen im Browser-Speicher. */
export interface DevicePrefs {
  theme: 'family' | ThemeName;
  view: 'family' | CalView;
  density: 'compact' | 'normal' | 'large';
  /** Bildschirm wachhalten (Wand-iPad: an; am iPhone meist aus) */
  awake: boolean;
  /** Ruhemodus nachts: auto = nur mit Wand-Display-Login */
  quiet: 'auto' | 'on' | 'off';
  /** Woche und 2 Wochen beginnen am Montag oder heute (Wand-iPad: die nächsten sieben Tage) */
  weekFrom: 'monday' | 'today';
  /** Startseite: normal = Kacheln mit Inhalt, kompakt = je Bereich eine Zeile (nur „Heute“ und Musik behalten Inhalt) */
  start: 'normal' | 'compact';
}

export const DEFAULT_PREFS: DevicePrefs = {
  theme: 'family',
  view: 'family',
  density: 'normal',
  awake: true,
  quiet: 'auto',
  weekFrom: 'monday',
  start: 'normal',
};
/** Hoehe einer Stunde im Zeitraster (px). Normal = frueheres „Kompakt“; Kompakt passt einen ganzen Tag auf das iPad. */
export const HOUR_PX: Record<DevicePrefs['density'], number> = { compact: 36, normal: 46, large: 74 };
const KEY = 'pk.prefs';

export function loadPrefs(): DevicePrefs {
  try {
    const p: DevicePrefs = { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    if (p.view !== 'family' && !CAL_VIEWS.includes(p.view)) p.view = 'family'; // Ansicht gibt es nicht mehr
    if (typeof p.awake !== 'boolean') p.awake = DEFAULT_PREFS.awake;
    if (!['auto', 'on', 'off'].includes(p.quiet)) p.quiet = DEFAULT_PREFS.quiet;
    if (p.weekFrom !== 'today') p.weekFrom = 'monday';
    if (p.start !== 'compact') p.start = 'normal';
    if (!['family', 'auto', 'light', 'dark'].includes(p.theme)) p.theme = DEFAULT_PREFS.theme; // Holz gibt es nicht mehr
    return p;
  } catch {
    return DEFAULT_PREFS;
  }
}

export function storePrefs(p: DevicePrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* privater Modus: nur fuer diese Sitzung */
  }
}

/** Welches Design gilt jetzt? (Auto: dunkel zwischen from und to Uhr) */
export function effectiveTheme(family: ThemeName, pref: DevicePrefs['theme'], hour: number, autoDark: { from: number; to: number }) {
  const t = pref === 'family' ? family : pref;
  if (t !== 'auto') return t;
  const { from, to } = autoDark;
  const dark = from > to ? hour >= from || hour < to : hour >= from && hour < to;
  return dark ? 'dark' : 'light';
}
