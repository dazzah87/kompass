import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, effectiveTheme, loadPrefs, storePrefs, HOUR_PX } from './prefs';

describe('effectiveTheme', () => {
  const dark = { from: 20, to: 7 };
  it('Gerät schlägt Familie, Auto richtet sich nach der Uhrzeit (auch über Mitternacht)', () => {
    expect(effectiveTheme('light', 'family', 12, dark)).toBe('light');
    expect(effectiveTheme('light', 'dark', 12, dark)).toBe('dark');
    expect(effectiveTheme('auto', 'family', 12, dark)).toBe('light');
    expect(effectiveTheme('auto', 'family', 21, dark)).toBe('dark');
    expect(effectiveTheme('auto', 'family', 3, dark)).toBe('dark');
    expect(effectiveTheme('light', 'auto', 14, { from: 13, to: 15 })).toBe('dark');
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
    storePrefs({ ...DEFAULT_PREFS, theme: 'dark' });
    expect(loadPrefs().theme).toBe('dark');
    store.set('pk.prefs', JSON.stringify({ view: 'agenda' }));
    expect(loadPrefs().view).toBe('family'); // entfernte Ansicht
    store.set('pk.prefs', JSON.stringify({ start: 'riesig' }));
    expect(loadPrefs().start).toBe('normal'); // unbekannte Darstellung der Startseite
    store.set('pk.prefs', JSON.stringify({ start: 'compact' }));
    expect(loadPrefs().start).toBe('compact');
    store.set('pk.prefs', JSON.stringify({ theme: 'wood' }));
    expect(loadPrefs().theme).toBe('family'); // Holz gibt es nicht mehr ⇒ Design der Familie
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
