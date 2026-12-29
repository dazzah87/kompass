import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, effectiveTheme, loadPrefs, storePrefs, HOUR_PX } from './prefs';

describe('effectiveTheme', () => {
  const dark = { from: 20, to: 7 };
  it('Hell und Dunkel fest, Auto richtet sich nach der Uhrzeit (auch über Mitternacht)', () => {
    expect(effectiveTheme('light', 21, dark)).toBe('light');
    expect(effectiveTheme('dark', 12, dark)).toBe('dark');
    expect(effectiveTheme('auto', 12, dark)).toBe('light');
    expect(effectiveTheme('auto', 21, dark)).toBe('dark');
    expect(effectiveTheme('auto', 3, dark)).toBe('dark');
    expect(effectiveTheme('auto', 14, { from: 13, to: 15 })).toBe('dark');
  });
});

describe('Geräte-Einstellungen', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    globalThis.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    } as Storage;
  });
  it('lädt Standardwerte, speichert und verträgt kaputte Daten', () => {
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
    // Design und Startansicht je Gerät gibt es nicht mehr (gelten für alle Geräte): alte Werte fallen weg
    store.set('pk.prefs', JSON.stringify({ theme: 'dark', view: 'month', density: 'large' }));
    expect(loadPrefs()).toEqual({ ...DEFAULT_PREFS, density: 'large' });
    store.set('pk.prefs', JSON.stringify({ start: 'riesig' }));
    expect(loadPrefs().start).toBe('normal'); // unbekannte Darstellung der Startseite
    store.set('pk.prefs', JSON.stringify({ start: 'compact' }));
    expect(loadPrefs().start).toBe('compact');
    store.set('pk.prefs', JSON.stringify({ nav: 'winzig' }));
    expect(loadPrefs().nav).toBe('normal'); // unbekannte Leiste
    store.set('pk.prefs', JSON.stringify({ nav: 'compact' }));
    expect(loadPrefs().nav).toBe('compact');
    store.set('pk.prefs', JSON.stringify({ awake: 'ja' }));
    expect(loadPrefs().awake).toBe(true); // Unsinn -> Standard (an)
    storePrefs({ ...DEFAULT_PREFS, awake: false });
    expect(loadPrefs().awake).toBe(false); // Ausschalten bleibt gespeichert
    store.set('pk.prefs', '{kaputt');
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
  });
});

describe('Größe im Kalender', () => {
  it('Kompakt kleiner als bisher, Normal = früheres Kompakt, Groß unverändert', () => {
    expect(HOUR_PX).toEqual({ compact: 36, normal: 46, large: 74 });
  });
});
