import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, mergeSettings, normalizeSettings } from './settings';
import { DEFAULT_ROUTINES } from './routines';

describe('mergeSettings', () => {
  it('übernimmt gültige Werte', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, {
      familyName: ' Familie Muster ',
      calendar: { dayStart: 7, defaultView: '2week' },
      tempUnit: 'f',
    });
    expect(s.familyName).toBe('Familie Muster');
    expect(s.calendar.dayStart).toBe(7);
    expect(s.calendar.defaultView).toBe('2week');
    expect(s.tempUnit).toBe('f');
  });

  it('ignoriert ungültige Werte und verändert das Original nicht', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, {
      theme: 'pink',
      calendar: { dayStart: 30, defaultView: 'year' },
      display: { idleMinutes: -1 },
    });
    expect(s).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS.theme).toBe('auto');
  });

  it('Leerlauf-Ziel: Startseite übernommen, Unbekanntes bleibt beim Kalender; Kalender abschaltbar', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { display: { idleTarget: 'start' }, features: { calendar: false } });
    expect([s.display.idleTarget, s.features.calendar]).toEqual(['start', false]);
    expect(mergeSettings(s, { display: { idleTarget: 'irgendwo' } }).display.idleTarget).toBe('start');
    expect(mergeSettings(DEFAULT_SETTINGS, { display: { idleTarget: 'irgendwo' } }).display.idleTarget).toBe('calendar');
  });

  it('erlaubt dem Wand-Display nur das Design', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { theme: 'dark', familyName: 'Hack', features: { shopping: true } }, true);
    expect(s.theme).toBe('dark');
    expect(s.familyName).toBe(DEFAULT_SETTINGS.familyName);
    expect(s.features.shopping).toBe(false);
  });
});

describe('normalizeSettings', () => {
  it('hebt alte Einstellungen (v2) auf das neue Schema', () => {
    const s = normalizeSettings({ familyName: 'Alt', theme: 'wood', showSeconds: true, features: { vacation: true } });
    expect(s.familyName).toBe('Alt');
    expect(s.theme).toBe('auto'); // Holz gibt es nicht mehr ⇒ Standard
    expect(s.display.showSeconds).toBe(true);
    expect(s.features.vacation).toBe(true);
    expect(s.calendar).toEqual(DEFAULT_SETTINGS.calendar);
  });
});

describe('Feiertage/Schulferien-Einstellung', () => {
  it('nimmt nur gültige Bundesländer', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { holidays: { region: 'BB', school: false } }).holidays).toEqual({
      region: 'BB',
      public: true,
      school: false,
      schoolRegions: ['BE'],
    });
    expect(mergeSettings(DEFAULT_SETTINGS, { holidays: { schoolRegions: ['BE', 'BB', 'BB', 'XX'] } }).holidays.schoolRegions).toEqual([
      'BE',
      'BB',
    ]);
    expect(mergeSettings(DEFAULT_SETTINGS, { holidays: { schoolRegions: [] } }).holidays.schoolRegions).toEqual(['BE']);
    expect(mergeSettings(DEFAULT_SETTINGS, { holidays: { region: 'XX' } }).holidays.region).toBe('BE');
  });
  it('Tagesansicht ist eine gültige Standardansicht', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { calendar: { defaultView: 'day' } }).calendar.defaultView).toBe('day');
  });
});

describe('Ruhemodus-Zeiten', () => {
  it('nur gültige Stunden, einzeln änderbar', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { display: { quiet: { from: 21 } } }).display.quiet).toEqual({ from: 21, to: 6 });
    expect(mergeSettings(DEFAULT_SETTINGS, { display: { quiet: { from: 30, to: -1 } } }).display.quiet).toEqual({ from: 22, to: 6 });
  });
});

describe('Abendmodus', () => {
  it('anfangs an ab 19 Uhr, einzeln änderbar, Ungültiges bleibt beim alten Wert', () => {
    expect(DEFAULT_SETTINGS.display.evening).toEqual({ on: true, from: 19 });
    expect(mergeSettings(DEFAULT_SETTINGS, { display: { evening: { from: 18 } } }).display.evening).toEqual({ on: true, from: 18 });
    expect(mergeSettings(DEFAULT_SETTINGS, { display: { evening: { on: false } } }).display.evening).toEqual({ on: false, from: 19 });
    expect(mergeSettings(DEFAULT_SETTINGS, { display: { evening: { on: 'ja', from: 24 } } }).display.evening).toEqual({
      on: true,
      from: 19,
    });
  });
});

describe('Familienfotos im Ruhemodus', () => {
  it('anfangs aus; Schalter änderbar, die Fotoliste aber nie über die Einstellungen', () => {
    expect(DEFAULT_SETTINGS.display.photos).toEqual({ on: false, ids: [] });
    const cur = structuredClone(DEFAULT_SETTINGS);
    cur.display.photos.ids = ['abc123def456'];
    expect(mergeSettings(cur, { display: { photos: { on: true, ids: [] } } }).display.photos).toEqual({ on: true, ids: ['abc123def456'] });
    expect(mergeSettings(cur, { display: { photos: { on: 'ja' } } }).display.photos.on).toBe(false);
  });

  it('beim Laden: gespeicherte Liste bleibt (gesäubert), alte Daten ohne Fotos bekommen „aus“', () => {
    const loaded = normalizeSettings({ display: { photos: { on: true, ids: ['abc123def456', '../x', 'abc123def456'] } } });
    expect(loaded.display.photos).toEqual({ on: true, ids: ['abc123def456'] });
    expect(normalizeSettings({ display: { quiet: { from: 22, to: 6 } } }).display.photos).toEqual({ on: false, ids: [] });
  });
});

describe('Aufgaben-Einstellungen', () => {
  it('Spalte „Alle“ und „Mein Tag“ standardmäßig an, einzeln schaltbar, alte Daten ergänzt', () => {
    const on = { templates: true, ranks: true, rewards: false, countdown: true, routines: DEFAULT_ROUTINES, weekGoals: {}, kidViews: {} };
    expect(DEFAULT_SETTINGS.todos).toEqual({ keepDoneDays: 3, familyColumn: true, kidDay: true, ...on });
    expect(mergeSettings(DEFAULT_SETTINGS, { todos: { familyColumn: false } }).todos).toEqual({
      keepDoneDays: 3,
      familyColumn: false,
      kidDay: true,
      ...on,
    });
    expect(normalizeSettings({ todos: { keepDoneDays: 7 } }).todos).toEqual({ keepDoneDays: 7, familyColumn: true, kidDay: true, ...on });
    expect(mergeSettings(DEFAULT_SETTINGS, { todos: { templates: false, ranks: false } }).todos).toMatchObject({
      templates: false,
      ranks: false,
      kidDay: true,
    });
    expect(mergeSettings(DEFAULT_SETTINGS, { todos: { familyColumn: 'nein' } }).todos.familyColumn).toBe(true);
  });
});

describe('Datenschutz-Standards', () => {
  it('Karte im Termin aus, bis man sie einschaltet; Wetter ebenso', () => {
    expect(DEFAULT_SETTINGS.calendar.map).toBe(false);
    expect(DEFAULT_SETTINGS.features.weather).toBe(false); // schickt etwas nach draußen ⇒ neu eingerichtet aus
    expect(mergeSettings(DEFAULT_SETTINGS, { features: { weather: true } }).features).toEqual({
      calendar: true,
      weather: true,
      vacation: false,
      shopping: false,
      contacts: false,
      school: true,
      chores: true,
      lists: true,
      home: false,
    });
    // eingeschaltet bleibt eingeschaltet, auch wenn später etwas anderes geändert wird
    const on = mergeSettings(DEFAULT_SETTINGS, { features: { weather: true } });
    expect(mergeSettings(on, { features: { vacation: true } }).features.weather).toBe(true);
    expect(normalizeSettings(on).features.weather).toBe(true);
  });
});

describe('Urlaubsansicht', () => {
  it('anfangs aus, einschaltbar, bleibt an', () => {
    expect(DEFAULT_SETTINGS.features.vacation).toBe(false);
    const on = mergeSettings(DEFAULT_SETTINGS, { features: { vacation: true } });
    expect(on.features.vacation).toBe(true);
    expect(mergeSettings(on, { features: { weather: true } }).features.vacation).toBe(true);
    expect(normalizeSettings({ features: { vacation: 'ja' } }).features.vacation).toBe(false);
  });
});

describe('Einkaufsliste, Nummern, Belohnungen', () => {
  it('Einkaufsliste eigenständig schaltbar; ein unbekannter Schalter (früher Essensplaner) wird verworfen', () => {
    const on = mergeSettings(DEFAULT_SETTINGS, { features: { shopping: true } });
    expect(on.features.shopping).toBe(true);
    const off = mergeSettings(on, { features: { mealPlanner: true, shopping: false } });
    expect(off.features.shopping).toBe(false);
    expect('mealPlanner' in off.features).toBe(false);
  });
  it('Nummern und Belohnungen anfangs aus, einschaltbar', () => {
    expect([DEFAULT_SETTINGS.features.contacts, DEFAULT_SETTINGS.todos.rewards]).toEqual([false, false]);
    const s = mergeSettings(DEFAULT_SETTINGS, { features: { contacts: true }, todos: { rewards: true } });
    expect([s.features.contacts, s.todos.rewards]).toEqual([true, true]);
  });
});

describe('Stundenplan', () => {
  it('anfangs an (wie bisher), abschaltbar, alte Einstellungen ohne Schalter bleiben an', () => {
    expect(DEFAULT_SETTINGS.features.school).toBe(true);
    const off = mergeSettings(DEFAULT_SETTINGS, { features: { school: false } });
    expect(off.features.school).toBe(false);
    expect(mergeSettings(off, { features: { weather: true } }).features.school).toBe(false);
    expect(normalizeSettings(off).features.school).toBe(false);
    expect(mergeSettings(DEFAULT_SETTINGS, { features: { school: 'nein' } }).features.school).toBe(true);
  });
  it("Farbe für „Alle“: anfangs Grau, nur Farben der Auswahl, '' setzt zurück", () => {
    expect(DEFAULT_SETTINGS.familyColor).toBe('');
    const teal = mergeSettings(DEFAULT_SETTINGS, { familyColor: '#80D6D0' });
    expect(teal.familyColor).toBe('#80d6d0');
    expect(mergeSettings(teal, { familyColor: '#123456' }).familyColor).toBe('#80d6d0'); // fremde Farbe ignoriert
    expect(mergeSettings(teal, { familyColor: 'red' }).familyColor).toBe('#80d6d0');
    expect(mergeSettings(teal, { familyColor: 7 }).familyColor).toBe('#80d6d0');
    expect(mergeSettings(teal, { familyName: 'X' }).familyColor).toBe('#80d6d0'); // bleibt ohne Angabe
    expect(mergeSettings(teal, { familyColor: '' }).familyColor).toBe('');
    expect(mergeSettings(DEFAULT_SETTINGS, { familyColor: '#80d6d0' }, true).familyColor).toBe(''); // Wand-iPad: nur Design
    expect(normalizeSettings({ familyName: 'Alt' }).familyColor).toBe('');
  });
});

describe('Ausgeblendet, weil ungenutzt (autoHidden)', () => {
  const hidden = {
    ...DEFAULT_SETTINGS,
    features: { ...DEFAULT_SETTINGS.features, contacts: false, vacation: false },
    autoHidden: { contacts: '2026-12-09', vacation: '2026-12-01' },
  };

  it('die App kann den Vermerk nicht setzen', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { autoHidden: { shopping: '2026-12-09' } }).autoHidden).toEqual({});
  });

  it('bleibt beim Speichern; Wiedereinschalten löscht ihn', () => {
    expect(mergeSettings(hidden, { familyName: 'X' }).autoHidden).toEqual(hidden.autoHidden);
    expect(mergeSettings(hidden, { features: { contacts: true } }).autoHidden).toEqual({ vacation: '2026-12-01' });
  });

  it('übersteht das Laden, Unsinn fällt weg', () => {
    const s = normalizeSettings({ ...hidden, autoHidden: { ...hidden.autoHidden, weather: '2026-12-09', school: 'gestern' } });
    expect(s.autoHidden).toEqual(hidden.autoHidden);
  });
});

describe('Aufgaben und Listen abschaltbar', () => {
  it('sind anfangs an und lassen sich einzeln aus- und wieder einschalten', () => {
    expect(DEFAULT_SETTINGS.features).toMatchObject({ chores: true, lists: true });
    const off = mergeSettings(DEFAULT_SETTINGS, { features: { chores: false } });
    expect(off.features).toMatchObject({ chores: false, lists: true });
    expect(mergeSettings(off, { features: { lists: false } }).features).toMatchObject({ chores: false, lists: false });
    expect(mergeSettings(off, { features: { chores: true } }).features.chores).toBe(true);
  });

  it('alte Einstellungen ohne Schalter: beides an; Unsinn wird ignoriert', () => {
    expect(normalizeSettings({ features: { school: false } }).features).toMatchObject({ chores: true, lists: true, school: false });
    expect(mergeSettings(DEFAULT_SETTINGS, { features: { chores: 'nein', lists: 0 } }).features).toMatchObject({
      chores: true,
      lists: true,
    });
  });
});
