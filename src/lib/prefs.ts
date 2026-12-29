import type { ThemeName } from '../../shared/types';

/** Einstellungen nur fuer DIESES Geraet. Liegen im Browser-Speicher. Design und Startansicht gelten seit 18.12.2026
 *  für alle Geräte (Settings.theme, Settings.calendar.defaultView) – alte Werte hier werden beim Laden verworfen. */
export interface DevicePrefs {
  density: 'compact' | 'normal' | 'large';
  /** Bildschirm wachhalten (Wand-iPad: an; am iPhone meist aus) */
  awake: boolean;
  /** Ruhemodus nachts: auto = nur mit Wand-Display-Login */
  quiet: 'auto' | 'on' | 'off';
  /** Woche und 2 Wochen beginnen am Montag oder heute (Wand-iPad: die nächsten sieben Tage) */
  weekFrom: 'monday' | 'today';
  /** Startseite: normal = Kacheln mit Inhalt, kompakt = je Bereich eine Zeile (nur „Heute“ und Musik behalten Inhalt) */
  start: 'normal' | 'compact';
  /** Leiste links (iPad, Mac): normal = Symbole mit Namen, kompakt = nur Symbole */
  nav: 'normal' | 'compact';
}

export const DEFAULT_PREFS: DevicePrefs = {
  density: 'normal',
  awake: true,
  quiet: 'auto',
  weekFrom: 'monday',
  start: 'normal',
  nav: 'normal',
};
/** Hoehe einer Stunde im Zeitraster (px). Normal = frueheres „Kompakt“; Kompakt passt einen ganzen Tag auf das iPad. */
export const HOUR_PX: Record<DevicePrefs['density'], number> = { compact: 36, normal: 46, large: 74 };
const KEY = 'pk.prefs';

export function loadPrefs(): DevicePrefs {
  try {
    const { theme: _t, view: _v, ...saved } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const p = { ...DEFAULT_PREFS, ...saved } as DevicePrefs; // Design/Startansicht je Gerät gibt es nicht mehr
    if (typeof p.awake !== 'boolean') p.awake = DEFAULT_PREFS.awake;
    if (!['auto', 'on', 'off'].includes(p.quiet)) p.quiet = DEFAULT_PREFS.quiet;
    if (p.weekFrom !== 'today') p.weekFrom = 'monday';
    if (p.start !== 'compact') p.start = 'normal';
    if (p.nav !== 'compact') p.nav = 'normal';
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
export function effectiveTheme(t: ThemeName, hour: number, autoDark: { from: number; to: number }) {
  if (t !== 'auto') return t;
  const { from, to } = autoDark;
  const dark = from > to ? hour >= from || hour < to : hour >= from && hour < to;
  return dark ? 'dark' : 'light';
}
