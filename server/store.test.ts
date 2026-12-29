import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { DB_VERSION, getDb, initStore, migrate, seed } from './store';
import type { Db } from './schema.ts';
import { maintainTodos } from './todoMaintenance.ts';
import { PASTELS, SOFT_TO_STRONG } from '../shared/palette';
import { MAX_CONTACTS } from '../shared/contacts.ts';

describe('migrate', () => {
  it('hebt v1 auf die aktuelle Version (Listen, Farben, Einstellungen, GMX raus)', () => {
    const db = migrate({
      version: 1,
      settings: { familyName: 'Alt', theme: 'wood', showSeconds: true },
      members: [{ id: 'a', name: 'Nutzer 1', color: '#4c8dff', emoji: '🧔' }],
      calendars: [
        { id: 'g', provider: 'gmx', url: 'x' },
        { id: 'o', provider: 'outlook', url: 'https://x', name: 'O', memberId: null, enabled: true },
      ],
      todos: [{ id: 't', title: 'Müll', list: 'household', done: false }],
      meals: [],
    });
    expect(db.version).toBe(DB_VERSION);
    expect(db.todos[0]!.list).toBe('chores');
    expect(db.members[0]!.color).toBe('#94cafe');
    expect(db.calendars.map((c) => c.id)).toEqual(['o']);
    expect(db.calendars[0]!.account).toBe('');
    expect(db.settings.display.showSeconds).toBe(true);
    expect(db.settings.theme).toBe('auto'); // Holz gibt es nicht mehr
    expect(db.users).toEqual([]);
  });

  it('Datei ohne oder mit unbekannter Version (fremd, beschädigt): Fehler statt halb aufgefüllter Daten, die als aktuell gälten', () => {
    expect(() => migrate({ settings: {} })).toThrow(/Datenversion/);
    expect(() => migrate({ version: 0, settings: {} })).toThrow(/Datenversion/);
    expect(() => migrate({ version: 'v1', settings: {} })).toThrow(/Datenversion/);
  });

  it('sehr alte, fast leere Datei: fehlende Listen werden angelegt, nichts stürzt ab', () => {
    const db = migrate({ version: 1, settings: {} });
    expect(db.version).toBe(DB_VERSION);
    expect([db.todos, db.calendars, db.members, db.events, db.pushSubs, db.sessions]).toEqual([[], [], [], [], [], []]);
    expect(db.starTotals).toEqual({});
  });

  it('Farben unbekannt bleiben, Erst-Anmeldung aus letzter Anmeldung; Termine ohne Person', () => {
    const db = migrate({
      version: 2,
      settings: {},
      todos: [],
      calendars: [],
      events: [{ id: 'e', title: 'X', start: '2026-01-01', end: '2026-01-02', allDay: true, memberId: null }],
      members: [{ id: 'a', name: 'Nutzer 1', color: '#123456', emoji: '' }],
      users: [
        { id: 'u', name: 'nutzer1', role: 'admin', lastLoginAt: '2026-01-01T00:00:00Z' },
        { id: 'v', name: 'nutzer2', role: 'parent' },
      ],
      sessions: [],
    });
    expect(db.members[0]!.color).toBe('#123456');
    expect(db.users.map((u) => u.onboardedAt)).toEqual(['2026-01-01T00:00:00Z', null]);
    expect(db.events[0]!.memberIds).toEqual([]);
  });
});

describe('migrate v67 -> v68', () => {
  it('Kalender-Links bleiben unverändert (verschlüsselt wird beim Speichern, server/calendarSeal.ts)', () => {
    const db = migrate({
      ...seed(),
      version: 66,
      calendars: [{ id: 'o', provider: 'ics', url: 'https://example.org/k.ics', name: 'K', memberIds: [], enabled: true }],
    });
    expect(db.version).toBe(DB_VERSION);
    expect(db.calendars[0]!.url).toBe('https://example.org/k.ics');
  });
});

describe('migrate v3 -> v4', () => {
  it('macht aus memberId eine Liste und ergänzt Serienfelder', () => {
    const db = migrate({
      ...seed(),
      version: 3,
      events: [
        { id: 'e', title: 'Arzt', start: '2026-12-01', end: '2026-12-02', allDay: true, memberId: 'm-1' },
        { id: 'f', title: 'x', start: '2026-12-01', end: '2026-12-02', allDay: true, memberId: null },
      ],
    });
    expect(db.events[0]).toMatchObject({ memberIds: ['m-1'], repeat: 'none', repeatUntil: null, skip: [] });
    expect(db.events[1]!.memberIds).toEqual([]);
    expect('memberId' in db.events[0]!).toBe(false);
  });

  it('lässt aktuelle Daten unverändert', () => {
    const fresh = seed();
    expect(migrate(structuredClone(fresh))).toEqual(fresh);
  });
});

describe('migrate v9 -> v10', () => {
  it('vorhandene Stundenpläne gelten ohne Startdatum', () => {
    const old = {
      ...seed(),
      version: 9,
      timetables: [{ memberId: 'm-3', periods: [{ start: '08:00', end: '08:45' }], cells: {} }],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.timetables[0]!.validFrom).toBeNull();
  });
});

describe('migrate v16 -> v17', () => {
  it('Aufgaben: Spalte „Alle“ und „Mein Tag“ an, Aufräum-Tage bleiben', () => {
    const old = { ...seed(), version: 16, settings: { ...seed().settings, todos: { keepDoneDays: 9 } } } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.todos).toMatchObject({ keepDoneDays: 9, familyColumn: true, kidDay: true });
  });
});

describe('migrate v15 -> v16', () => {
  it('Wochenvorschau-Uhrzeit 18:00, vorhandene Wahl bleibt', () => {
    const old = {
      ...seed(),
      version: 15,
      users: [
        {
          id: 'u1',
          username: 'nutzer1',
          displayName: 'Nutzer 1',
          role: 'member',
          memberId: null,
          createdAt: '',
          lastLoginAt: null,
          onboardedAt: null,
          passwordHash: 'x',
          reminders: { lead: 30, scope: 'all', weekly: false },
        },
      ],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.users[0]!.reminders).toEqual({ lead: 30, scope: 'all', weekly: false, weeklyAt: '18:00', trips: true });
  });
});

describe('migrate v14 -> v15', () => {
  it('leeres Sterne-Protokoll', () => {
    const { todoLog: _l, ...rest } = seed();
    const db = migrate({ ...rest, version: 14 } as Record<string, unknown>);
    expect(db.version).toBe(DB_VERSION);
    expect(db.todoLog).toEqual([]);
  });
});

describe('migrate v13 -> v14', () => {
  it('Ruhemodus-Zeiten 22–6 Uhr, übrige Anzeige-Einstellungen bleiben', () => {
    const old = { ...seed(), version: 13, settings: { ...seed().settings, display: { idleMinutes: 9, showSeconds: true } } } as Record<
      string,
      unknown
    >;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.display).toEqual({
      idleMinutes: 9,
      idleTarget: 'calendar',
      showSeconds: true,
      quiet: { from: 22, to: 6 },
      evening: { on: true, from: 19 },
      photos: { on: false, ids: [] },
    });
  });
});

describe('migrate v12 -> v13', () => {
  it('Aufgaben ohne Erinnerung, Wochenvorschau standardmäßig an', () => {
    const old = {
      ...seed(),
      version: 12,
      todos: [
        { id: 't', title: 'A', list: 'chores', memberId: null, done: false, doneAt: null, repeat: 'daily', createdAt: '', createdBy: null },
      ],
      users: [
        {
          id: 'u1',
          username: 'nutzer1',
          displayName: 'Nutzer 1',
          role: 'member',
          memberId: null,
          createdAt: '',
          lastLoginAt: null,
          onboardedAt: null,
          passwordHash: 'x',
          reminders: { lead: 30, scope: 'all' },
        },
      ],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.todos[0]!.remind).toBeNull();
    expect(db.users[0]!.reminders).toEqual({ lead: 30, scope: 'all', weekly: true, weeklyAt: '18:00', trips: true });
  });
});

describe('migrate v11 -> v12', () => {
  it('koppelt Geräte an die jüngste Anmeldung des Logins, ohne Anmeldung fallen sie weg', () => {
    const sess = (id: string, userId: string, lastSeenAt: string, kind = 'session') => ({
      id,
      userId,
      kind,
      hash: '',
      name: '',
      createdAt: '',
      lastSeenAt,
      expiresAt: null,
    });
    const sub = (id: string, userId: string) => ({
      id,
      userId,
      endpoint: 'https://web.push.apple.com/' + id,
      p256dh: '',
      auth: '',
      device: 'iPhone',
      createdAt: '',
      lastOkAt: null,
    });
    const old = {
      ...seed(),
      version: 11,
      sessions: [sess('alt', 'u1', '2026-01-01'), sess('neu', 'u1', '2026-02-01'), sess('tok', 'u2', '2026-03-01', 'token')],
      pushSubs: [sub('a', 'u1'), sub('b', 'u2')],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.pushSubs).toEqual([{ ...sub('a', 'u1'), sessionId: 'neu' }]);
  });
});

describe('migrate v10 -> v11', () => {
  it('legt Erinnerungen an: keine Geräte, kein Schlüssel, Standard-Vorlauf je Login', () => {
    const { vapid: _v, pushSubs: _p, remindersCheckedAt: _r, ...rest } = seed();
    const old = {
      ...rest,
      version: 10,
      users: [
        {
          id: 'u1',
          username: 'nutzer1',
          displayName: 'Nutzer 1',
          role: 'member',
          memberId: 'm-1',
          createdAt: '',
          lastLoginAt: null,
          onboardedAt: null,
          passwordHash: 'x',
        },
      ],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.pushSubs).toEqual([]);
    expect(db.vapid).toBeNull();
    expect(db.remindersCheckedAt).toBeNull();
    expect(db.users[0]!.reminders).toEqual({ lead: 15, scope: 'mine', weekly: true, weeklyAt: '18:00', trips: true });
    expect(db.users[0]!.passwordHash).toBe('x');
  });
});

describe('migrate v8 -> v9', () => {
  it('hebt nur die Version (neue Felder sind optional), Daten bleiben gleich', () => {
    const old = { ...seed(), version: 8 } as Record<string, unknown>;
    const before = JSON.stringify({ ...old, version: 0 });
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    // spaetere Schritte (v11: Erinnerungen) setzen nur ihre eigenen, leeren Felder neu
    expect(JSON.stringify({ ...db, version: 0, vapid: null, pushSubs: [], remindersCheckedAt: null })).toBe(before);
  });
});

describe('migrate v7 -> v8', () => {
  it('leert den Feiertags-Speicher (merkt sich jetzt, was abgerufen wurde)', () => {
    const old = {
      ...seed(),
      version: 7,
      holidayCache: { region: 'BE', schoolRegions: ['BE'], fetchedAt: 'x', from: 'a', to: 'b', items: [] },
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.holidayCache).toBeNull();
  });
});

describe('migrate v6 -> v7', () => {
  it('leert den Feiertags-Speicher (neuer Aufbau) und ergänzt die Schulferien-Länder', () => {
    const old = { ...seed(), version: 6, holidayCache: { region: 'BE', fetchedAt: 'x', from: 'a', to: 'b', items: [] } } as Record<
      string,
      unknown
    >;
    delete (old.settings as { holidays: Record<string, unknown> }).holidays.schoolRegions;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.holidayCache).toBeNull();
    expect(db.settings.holidays.schoolRegions).toEqual(['BE']);
  });
});

describe('migrate v4 -> v6', () => {
  it('legt Konten, Stundenpläne und Feiertags-Speicher an, ohne Daten zu verlieren', () => {
    const old = { ...seed(), version: 4 } as Record<string, unknown>;
    delete old.accounts;
    delete old.timetables;
    delete old.holidayCache;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.accounts).toEqual([]);
    expect(db.timetables).toEqual([]);
    expect(db.holidayCache).toBeNull();
    expect(db.members).toEqual(seed().members);
  });

  it('ergänzt die Feiertags-Einstellung (Berlin) in alten Einstellungen', () => {
    const old = { ...seed(), version: 5 } as Record<string, unknown>;
    delete (old.settings as Record<string, unknown>).holidays;
    expect(migrate(old).settings.holidays).toEqual({ region: 'BE', public: true, school: true, schoolRegions: ['BE'] });
  });
});

describe('migrate v17 -> v18', () => {
  it('Gesamt-Sterne aus dem Protokoll, neue Schalter für Vorlagen und Stufen (an)', () => {
    const old = {
      ...seed(),
      version: 17,
      todoLog: [
        { todoId: 'a', memberId: 'k', day: '2026-12-01' },
        { todoId: 'b', memberId: 'k', day: '2026-12-02' },
      ],
    } as Record<string, unknown>;
    delete old.starTotals;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.starTotals).toEqual({ k: 2 });
    expect(db.settings.todos).toMatchObject({ templates: true, ranks: true });
  });
});

describe('migrate v37 -> v38', () => {
  it('Abendmodus ergänzt (an, ab 19 Uhr), Ruhezeit und übrige Anzeige bleiben', () => {
    const display = { idleMinutes: 9, showSeconds: true, quiet: { from: 21, to: 7 } };
    const old = { ...seed(), version: 37, settings: { ...seed().settings, display } } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.display).toEqual({
      ...display,
      idleTarget: 'calendar',
      evening: { on: true, from: 19 },
      photos: { on: false, ids: [] },
    });
  });
});

describe('migrate v38 -> v39', () => {
  it('Verwandte (optional): Personen bleiben unverändert, niemand wird zur Verwandten', () => {
    const old = { ...seed(), version: 38 } as Record<string, unknown>;
    const before = structuredClone(old.members);
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.members).toEqual(before);
  });
});

describe('migrate v39 -> v40', () => {
  it('Schulfrei-Schalter (optional): bestehende Termine bleiben unverändert, keiner wird schulfrei', () => {
    const e = {
      id: 'e1',
      title: 'Ausflug',
      start: '2026-12-09',
      end: '2026-12-10',
      allDay: true,
      memberIds: [],
      repeat: 'none',
      repeatUntil: null,
      skip: [],
      createdBy: null,
      updatedAt: '',
    };
    const db = migrate({ ...seed(), version: 39, events: [e] } as Record<string, unknown>);
    expect(db.version).toBe(DB_VERSION);
    expect(db.events).toEqual([e]);
  });
});

describe('migrate v40 -> v41', () => {
  it('Zugangsdaten verschlüsselt: Konten bleiben unverändert (Verschlüsseln erst beim Speichern), ältere Versionen lehnen die Datei ab', () => {
    const acc = { id: 'a1', provider: 'google', email: 'nutzer1@example.com', calendars: [], secret: { refreshToken: 'r' } };
    const db = migrate({ ...seed(), version: 40, accounts: [acc] } as Record<string, unknown>);
    expect(db.version).toBe(DB_VERSION);
    expect(db.accounts).toEqual([{ ...acc, lastErrorKind: null }]); // v42 → v43 ergänzt nur den Grund
  });
});

describe('migrate v41 -> v42', () => {
  it('Erinnerung je Termin (optional): bestehende Termine bleiben unverändert, alle wie im Login eingestellt', () => {
    const e = {
      id: 'e1',
      title: 'Zahnarzt',
      start: '2026-12-09T09:00:00.000Z',
      end: '2026-12-09T10:00:00.000Z',
      allDay: false,
      memberIds: [],
      repeat: 'none',
      repeatUntil: null,
      skip: [],
      createdBy: null,
      updatedAt: '',
    };
    const db = migrate({ ...seed(), version: 41, events: [e] } as Record<string, unknown>);
    expect(db.version).toBe(DB_VERSION);
    expect(db.events).toEqual([e]);
    expect(db.events[0]!.reminders).toBeUndefined();
  });
});

describe('migrate v42 -> v43', () => {
  it('Grund der Störung: gespeicherte Fehler einmal aus dem Text bestimmt, ohne Fehler null; sonst nichts verändert', () => {
    const cal = (id: string, lastError: string | null) => ({
      id,
      name: id,
      account: '',
      provider: 'ics',
      memberId: null,
      memberIds: [],
      enabled: true,
      url: 'https://example.com/k.ics',
      lastSync: null,
      lastError,
    });
    const acc = (id: string, lastError: string | null) => ({
      id,
      provider: 'google',
      email: 'nutzer1@example.com',
      calendars: [],
      secret: {},
      lastSync: null,
      lastError,
    });
    const db = migrate({
      ...seed(),
      version: 42,
      calendars: [
        cal('c1', 'Kalender-Server antwortet mit HTTP 404'),
        cal('c2', 'getaddrinfo ENOTFOUND verein.example'),
        cal('c3', null),
        cal('c4', 'Das ist kein gültiger iCal-Feed'),
      ],
      accounts: [acc('a1', 'Zugang abgelaufen – bitte neu verbinden'), acc('a2', 'HTTP 403')],
    } as Record<string, unknown>);
    expect(db.version).toBe(DB_VERSION);
    expect(db.calendars.map((c) => c.lastErrorKind)).toEqual(['notFound', 'network', null, 'other']);
    expect(db.accounts.map((a) => a.lastErrorKind)).toEqual(['reconnect', 'denied']);
    expect(db.calendars[0]!.lastError).toBe('Kalender-Server antwortet mit HTTP 404');
  });
});

describe('migrate v44 -> v45', () => {
  it('Sterne mit Augenmaß: Aufgaben behalten ihre Sterne, Wochenziele anfangs leer', () => {
    const old = { ...seed(), version: 44 } as Record<string, unknown>;
    const s = old.settings as { todos: Record<string, unknown> };
    old.settings = { ...s, todos: { ...s.todos, weekGoals: undefined } };
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.todos.weekGoals).toEqual({});
    expect(db.todos.every((t) => !t.noStar)).toBe(true);
  });
});

describe('migrate v45 -> v46', () => {
  it('Raster: alter Standard 6–22 wird 8–18, eigene Zeiten bleiben', () => {
    const at = (dayStart: number, dayEnd: number) => {
      const old = { ...seed(), version: 45 } as Record<string, unknown>;
      const s = old.settings as { calendar: Record<string, unknown> };
      old.settings = { ...s, calendar: { ...s.calendar, dayStart, dayEnd } };
      return migrate(old).settings.calendar;
    };
    expect(at(6, 22)).toMatchObject({ dayStart: 8, dayEnd: 18 });
    expect(at(7, 20)).toMatchObject({ dayStart: 7, dayEnd: 20 });
  });
});

describe('migrate v46 -> v47', () => {
  it('Mehrere Personen je To-Do: bestehende Einträge bleiben bei einer Person', () => {
    const old = { ...seed(), version: 46 } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.todos.length).toBeGreaterThan(0);
    expect(db.todos.every((t) => t.alsoIds === undefined)).toBe(true);
  });
});

describe('migrate v47 -> v48', () => {
  it('Morgenroutine endet um 12:00 – nur die mit Uhrzeit; eigene Routinen und Abendroutine bleiben', () => {
    const old = { ...seed(), version: 47 } as Record<string, unknown>;
    const s = old.settings as Db['settings'];
    s.todos.routines = [
      { id: 'morning', name: 'Früh', from: '06:00' },
      { id: 'evening', name: 'Abendroutine', from: '18:00' },
      { id: 'r-1', name: 'Mittag', from: '12:30' },
    ];
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.todos.routines.map((r) => [r.id, r.until])).toEqual([
      ['morning', '12:00'],
      ['evening', undefined],
      ['r-1', undefined],
    ]);
    // Morgenroutine ohne Uhrzeit: bekommt kein Ende
    const old2 = { ...seed(), version: 47 } as Record<string, unknown>;
    (old2.settings as Db['settings']).todos.routines = [{ id: 'morning', name: 'Morgenroutine', from: null }];
    expect(migrate(old2).settings.todos.routines[0]!.until).toBeUndefined();
  });
});

describe('migrate v18 -> v19', () => {
  it('Zwischenspeicher für Orte, Karte im Termin standardmäßig an', () => {
    const old = { ...seed(), version: 18 } as Record<string, unknown>;
    delete old.geoCache;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.geoCache).toEqual({});
    expect(db.settings.calendar.map).toBe(false); // Datenschutz: erst einschalten, dann fragt Kompass bei OpenStreetMap
  });
});

describe('migrate v19 -> v20', () => {
  it('gefeierte Stufen je Person (für alle Geräte), anfangs leer', () => {
    const old = { ...seed(), version: 19 } as Record<string, unknown>;
    delete old.rankSeen;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.rankSeen).toEqual({});
  });
});

describe('migrate v20 -> v21', () => {
  it('Kurzbefehl-Schlüssel ohne Ablauf bekommen ein Jahr; bisherige Installation behält das Wetter, Karte bleibt wie sie war', () => {
    const old = {
      ...seed(),
      version: 20,
      sessions: [{ id: 't', hash: 'h', userId: 'u', kind: 'token', name: 'App', createdAt: 'x', lastSeenAt: 'x', expiresAt: null }],
    } as Record<string, unknown>;
    (old.settings as { calendar: Record<string, unknown> }).calendar.map = true; // wer sie eingeschaltet hatte, behält sie
    delete (old.settings as { features: Record<string, unknown> }).features.weather; // gab es vor v21 nicht
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(Math.round((Date.parse(db.sessions[0]!.expiresAt!) - Date.now()) / 86400_000)).toBe(365);
    expect(db.settings.features.weather).toBe(true);
    expect(db.settings.calendar.map).toBe(true);
  });

  it('Wetter, das schon gespeichert ist, bleibt wie es ist (an oder aus)', () => {
    for (const weather of [true, false]) {
      const old = { ...seed(), version: 20 } as Record<string, unknown>;
      (old.settings as { features: Record<string, unknown> }).features.weather = weather;
      expect(migrate(old).settings.features.weather).toBe(weather);
    }
  });

  it('v21 → 22: „an Schultagen“ – Aufgaben bleiben unverändert, nur die Version steigt', () => {
    const old = { ...seed(), version: 21 } as Record<string, unknown>;
    const todos = structuredClone((old as { todos: unknown[] }).todos);
    const db = migrate(old);
    expect(db.version).toBeGreaterThanOrEqual(22);
    expect(db.todos).toEqual(todos);
  });

  it('v22 → 23: Urlaubsansicht anfangs aus, Termine unverändert', () => {
    const old = { ...seed(), version: 22 } as Record<string, unknown>;
    delete (old.settings as { features: Record<string, unknown> }).features.vacation;
    const events = structuredClone((old as { events: unknown[] }).events);
    const db = migrate(old);
    expect(db.version).toBeGreaterThanOrEqual(23);
    expect(db.settings.features.vacation).toBe(false);
    expect(db.events).toEqual(events);
  });

  it('v23 → 24: Belohnungen/Nummern leer; Einkaufsliste behält, wer den Essensplaner an hatte', () => {
    for (const meal of [true, false]) {
      const old = { ...seed(), version: 23 } as Record<string, unknown>;
      for (const k of ['rewards', 'redemptions', 'contacts']) delete old[k];
      const feats = (old.settings as { features: Record<string, unknown> }).features;
      feats.mealPlanner = meal;
      delete feats.shopping;
      delete feats.contacts;
      delete (old.settings as { todos: Record<string, unknown> }).todos.rewards;
      const db = migrate(old);
      expect(db.version).toBeGreaterThanOrEqual(24);
      expect([db.rewards, db.redemptions, db.contacts]).toEqual([[], [], []]);
      expect(db.settings.features).toMatchObject({ shopping: meal, contacts: false });
      expect(db.settings.todos.rewards).toBe(false);
    }
  });

  it('v25 → 26: Urlaubstage und A/B-Wochen sind optional – Personen und Stundenpläne bleiben unverändert', () => {
    const old = { ...seed(), version: 25 } as Record<string, unknown>;
    const before = structuredClone({ members: old.members, timetables: old.timetables });
    const db = migrate(old);
    expect(db.version).toBeGreaterThanOrEqual(26);
    expect({ members: db.members, timetables: db.timetables }).toEqual(before);
  });

  it('v26 → 27: Nummern bekommen leere Sprechzeiten, Adresse und Symbol (automatisch); Rest bleibt', () => {
    const old = {
      ...seed(),
      version: 26,
      contacts: [{ id: 'ct-1', kind: 'emergency', name: 'Polizei', phone: '110', note: 'x', memberIds: [] }],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.contacts[0]).toEqual({
      id: 'ct-1',
      kind: 'emergency',
      name: 'Polizei',
      phone: '110',
      note: 'x',
      memberIds: [],
      hours: '',
      address: '',
      icon: '',
      openHours: [],
      phoneHours: [],
      website: '',
      fullName: '',
    });
  });

  it('v53 → 54: Nummern bekommen einen leeren ausführlichen Namen; kaputte Einträge stören nicht', () => {
    const old = {
      ...seed(),
      version: 53,
      contacts: [
        {
          id: 'ct-1',
          kind: 'doctor',
          name: 'Praxis',
          phone: '030 1',
          note: '',
          memberIds: [],
          hours: '',
          address: '',
          icon: '',
          openHours: [],
          phoneHours: [],
          website: '',
        },
        null,
      ],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.contacts[0]).toMatchObject({ name: 'Praxis', fullName: '' });
  });

  it('v56 → 57: Familienfotos anfangs aus und ohne Fotos, bestehende Einstellungen bleiben', () => {
    const old = { ...seed(), version: 56 } as Record<string, unknown>;
    (old.settings as { display: Record<string, unknown> }).display.quiet = { from: 21, to: 7 };
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.display.photos).toEqual({ on: false, ids: [] });
    expect(db.settings.display.quiet).toEqual({ from: 21, to: 7 });
  });

  it('v59 → 60: nur unberührte Personen der Ersteinrichtung werden Platzhalter', () => {
    const old = { ...seed(), version: 59 } as unknown as Db;
    old.members = [
      { id: 'm-1', name: 'Nutzer 1', color: '#94cafe', emoji: '' },
      { id: 'm-2', name: 'Nutzer 2', color: '#80d6d0', emoji: '' }, // hat einen Login
      { id: 'm-3', name: 'Kind', color: '#fbd46d', emoji: '' }, // umbenannt
      { id: 'x9', name: 'Nutzer 1', color: '#fbd46d', emoji: '' }, // selbst angelegt
    ];
    old.users = [{ id: 'u1', username: 'nutzer2', displayName: 'Nutzer 2', role: 'admin', memberId: 'm-2' } as Db['users'][number]];
    const db = migrate(old as unknown as Record<string, unknown>);
    expect(db.version).toBe(DB_VERSION);
    expect(db.members.map((m) => !!m.placeholder)).toEqual([true, false, false, false]);
  });

  it('v58 → 59: Leiste in der bisherigen Reihenfolge, Schalter bleiben', () => {
    const old = { ...seed(), version: 58 } as Record<string, unknown>;
    delete (old.settings as Record<string, unknown>).navOrder;
    (old.settings as { features: Record<string, unknown> }).features.home = true;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.navOrder).toEqual(['school', 'chores', 'lists', 'vacation', 'contacts', 'home']);
    expect(db.settings.features.home).toBe(true);
  });

  it('v66 → 67: Kalender bleibt an, Leerlauf führt weiter in den Kalender', () => {
    const old = { ...seed(), version: 66 } as Record<string, unknown>;
    delete (old.settings as { features: Record<string, unknown> }).features.calendar;
    delete (old.settings as { display: Record<string, unknown> }).display.idleTarget;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.features.calendar).toBe(true);
    expect(db.settings.display.idleTarget).toBe('calendar');
  });

  it('v60 → 61: Cookidoo anfangs nicht verbunden, Einkaufsliste bleibt', () => {
    const old = { ...seed(), version: 60 } as Record<string, unknown>;
    delete old.cookidoo;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.cookidoo).toEqual({ link: null, items: {} });
    expect(db.todos.filter((t) => t.list === 'shopping').map((t) => t.title)).toEqual(['Milch', 'Brot']);
  });

  it('v61 → 62: Sonos und Home Connect entfernt – gespeicherte Verbindungen samt Tokens weg, Musik-Schalter bleibt', () => {
    const old = { ...seed(), version: 61, home: { sonos: { token: 'x' }, homeconnect: null } } as Record<string, unknown>;
    (old.settings as { features: Record<string, unknown> }).features.home = true;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect('home' in db).toBe(false);
    expect(db.settings.features.home).toBe(true);
  });

  it('v54 → 56: Vorlesestimme kam und ging wieder – keine gewählte Stimme bleibt zurück', () => {
    const old = { ...seed(), version: 54 } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect('voice' in db.settings.todos).toBe(false);
    const withVoice = { ...seed(), version: 55 } as Record<string, unknown>;
    (withVoice.settings as { todos: Record<string, unknown> }).todos.voice = 'katja';
    expect('voice' in migrate(withVoice).settings.todos).toBe(false);
  });

  it('v50 → 51: Nummern bekommen leere Wochenzeiten und Webseite; alter 112-Vorschlag heißt „Feuerwehr & Notarzt“, eigene Namen bleiben', () => {
    const ct = (id: string, name: string, phone: string) => ({
      id,
      kind: 'emergency',
      name,
      phone,
      note: '',
      memberIds: [],
      hours: 'Mo 8–12',
      address: '',
      icon: '',
    });
    const old = {
      ...seed(),
      version: 50,
      contacts: [
        ct('a', 'Notruf (Feuerwehr, Rettungsdienst)', '112'),
        ct('b', 'Feuerwehr & Rettungsdienst', '112'),
        ct('c', 'Rettungsdienst', '112'),
        ct('d', 'Polizei', '110'),
      ],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.contacts.map((c) => c.name)).toEqual([
      'Feuerwehr & Notarzt',
      'Feuerwehr & Notarzt',
      'Rettungsdienst',
      'Polizei',
      'Apotheken-Notdienst',
    ]); // letzte: v62 → 63
    expect(db.contacts[0]).toMatchObject({ hours: 'Mo 8–12', openHours: [], phoneHours: [], website: '', fullName: '' });
  });

  it('v27 → 28: Platzhalter 🙂 wird zu „kein Symbol“ (Anfangsbuchstabe); gewählte Symbole bleiben', () => {
    const old = {
      ...seed(),
      version: 27,
      members: [
        { id: 'm-1', name: 'A', color: '#b8d8f8', emoji: '🙂' },
        { id: 'm-2', name: 'B', color: '#f8c4c1', emoji: '🦊' },
      ],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.members.map((m) => m.emoji)).toEqual(['', '🦊']);
  });

  it('v28 → 29: Kalender-Links bekommen „für wen“ aus ihrer Person (Familie = niemand)', () => {
    const cal = { name: 'X', account: '', provider: 'ics', enabled: true, url: 'https://x.example/a.ics', lastSync: null, lastError: null };
    const old = {
      ...seed(),
      version: 28,
      calendars: [
        { ...cal, id: 'a', memberId: 'm-1' },
        { ...cal, id: 'b', memberId: null },
      ],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.calendars.map((c) => [c.memberId, c.memberIds])).toEqual([
      ['m-1', ['m-1']],
      [null, []],
    ]);
  });

  it('v29 → 30: Termine mit „Vorfreude“ – bestehende Termine bleiben unverändert', () => {
    const e = {
      id: 'e1',
      title: 'Oma kommt',
      start: '2026-12-24',
      end: '2026-12-25',
      allDay: true,
      memberIds: [],
      repeat: 'none',
      repeatUntil: null,
      skip: [],
      createdBy: null,
      updatedAt: '',
    };
    const old = { ...seed(), version: 29, events: [e] } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.events).toEqual([e]);
  });

  it('v30 → 31: Stundenplan-Schalter – bestehende Einrichtungen behalten den Stundenplan (an), Pläne bleiben', () => {
    const old = { ...seed(), version: 30 } as Record<string, unknown>;
    const st = old.settings as { features: Record<string, unknown> };
    delete st.features.school;
    const before = structuredClone(old.timetables);
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.features.school).toBe(true);
    expect(db.timetables).toEqual(before);
  });

  it('v51 → 52: Aufgaben und Listen abschaltbar – bestehende Einrichtungen behalten beides (an), Einträge bleiben', () => {
    const old = { ...seed(), version: 51 } as Record<string, unknown>;
    const st = old.settings as { features: Record<string, unknown> };
    delete st.features.chores;
    delete st.features.lists;
    const before = structuredClone(old.todos);
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.features).toMatchObject({ chores: true, lists: true });
    expect(db.todos).toEqual(before);
  });

  it('v52 → 53: Schalter „Dienstreisen“ je Login – bestehende Logins bekommen ihn eingeschaltet, Rest bleibt', () => {
    const old = { ...seed(), version: 52 } as Record<string, unknown>;
    const us = old.users as { reminders: Record<string, unknown> }[];
    for (const u of us) {
      u.reminders = { lead: 30, scope: 'all', weekly: false, weeklyAt: '19:00' };
    }
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    for (const u of db.users) expect(u.reminders).toEqual({ lead: 30, scope: 'all', weekly: false, weeklyAt: '19:00', trips: true });
  });

  it('v31 → 32: „Für wen?“ bei Online-Terminen – leere Zuordnung, Konten bleiben', () => {
    const old = { ...seed(), version: 31 } as Record<string, unknown>;
    delete old.eventPeople;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.eventPeople).toEqual({});
    expect(seed().eventPeople).toEqual({});
  });

  it('neue Einrichtung: Wetter aus', () => {
    expect(seed().settings.features.weather).toBe(false);
  });

  it('neue Einrichtung: Design „Auto“ (nachts dunkel, 20–7 Uhr); bestehende behalten ihr Design', () => {
    expect(seed().settings.theme).toBe('auto');
    expect(seed().settings.autoDark).toEqual({ from: 20, to: 7 });
    const old = { ...seed(), version: DB_VERSION, settings: { ...seed().settings, theme: 'light' } } as Record<string, unknown>;
    expect(migrate(old).settings.theme).toBe('light');
  });
});

describe('maintainTodos', () => {
  beforeEach(() => {
    initStore(mkdtempSync(join(tmpdir(), 'pk-store-')));
  });
  const todo = (id: string, repeat: 'none' | 'daily' | 'weekly', doneAt: string) => ({
    id,
    title: id,
    list: 'chores' as const,
    memberId: null,
    done: true,
    doneAt,
    repeat,
    remind: null,
    createdAt: doneAt,
    createdBy: null,
  });

  it('setzt tägliche/wöchentliche zurück und räumt alte Einmal-Aufgaben weg', () => {
    const now = new Date('2026-12-03T12:00:00Z'); // Donnerstag
    getDb().todos = [
      todo('daily-gestern', 'daily', '2026-12-02T10:00:00Z'),
      todo('daily-heute', 'daily', '2026-12-03T08:00:00Z'),
      todo('weekly-letzte-woche', 'weekly', '2026-11-28T10:00:00Z'),
      todo('weekly-montag', 'weekly', '2026-11-30T10:00:00Z'),
      todo('einmal-alt', 'none', '2026-11-20T10:00:00Z'),
      todo('einmal-neu', 'none', '2026-12-02T10:00:00Z'),
    ];
    maintainTodos(now);
    const state = Object.fromEntries(getDb().todos.map((t) => [t.id, t.done]));
    expect(state).toEqual({
      'daily-gestern': false,
      'daily-heute': true,
      'weekly-letzte-woche': false,
      'weekly-montag': true,
      'einmal-neu': true,
    });
  });
});

describe('Migrationsschritte', () => {
  it('v34 → 35: Personenfarben kräftiger – frühere Pastelltöne werden zur neuen Farbe gleichen Namens, eigene bleiben', () => {
    const old = {
      ...seed(),
      version: 34,
      members: [
        { id: 'm-1', name: 'A', color: '#B8D8F8', emoji: '' },
        { id: 'm-2', name: 'B', color: '#fce7b2', emoji: '' },
        { id: 'm-3', name: 'C', color: '#123456', emoji: '' },
      ],
    } as Record<string, unknown>;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.members.map((m) => m.color)).toEqual(['#94cafe', '#fbd46d', '#123456']);
  });

  it('v35 → 36: Farbe für „Alle“ – alte Daten bleiben grau, eine gewählte Farbe bleibt erhalten', () => {
    const old = { ...seed(), version: 35 } as Record<string, unknown>;
    delete (old.settings as Record<string, unknown>).familyColor;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.familyColor).toBe('');
    const kept = { ...seed(), version: 35, settings: { ...seed().settings, familyColor: '#80D6D0' } } as Record<string, unknown>;
    expect(migrate(kept).settings.familyColor).toBe('#80d6d0');
  });

  it('v48 → 49: Essensplaner entfernt – Mahlzeiten, Schalter und Nutzungsvermerk weg, Einkaufsliste bleibt', () => {
    const old = {
      ...seed(),
      version: 48,
      meals: [{ date: '2026-12-04', slot: 'dinner', title: 'Essen' }],
      featureUse: { mealPlanner: '2026-12-01', shopping: '2026-12-02' },
    } as Record<string, unknown>;
    const feats = (old.settings as { features: Record<string, unknown> }).features;
    Object.assign(feats, { mealPlanner: true, shopping: true });
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect('meals' in db).toBe(false);
    expect(db.featureUse).toEqual({ shopping: '2026-12-02' });
    expect('mealPlanner' in db.settings.features).toBe(false);
    expect(db.settings.features.shopping).toBe(true);
  });

  it('v49 → 50: Holz-Design entfernt – wird zu „Auto“, andere Designs bleiben', () => {
    const wood = { ...seed(), version: 49 } as Record<string, unknown>;
    (wood.settings as Record<string, unknown>).theme = 'wood';
    expect(migrate(wood).settings.theme).toBe('auto');
    const dark = { ...seed(), version: 49 } as Record<string, unknown>;
    (dark.settings as Record<string, unknown>).theme = 'dark';
    expect(migrate(dark).settings.theme).toBe('dark');
  });

  it('v36 → 37: App-Stand je Gerät – bestehende Sitzungen bleiben unverändert (Stand „noch nicht gemeldet“)', () => {
    const session = {
      id: 's1',
      hash: 'h',
      userId: 'u1',
      kind: 'session',
      name: 'Browser',
      createdAt: '2026-12-01T00:00:00Z',
      lastSeenAt: '2026-12-01T00:00:00Z',
      expiresAt: null,
    };
    const db = migrate({ ...seed(), version: 36, sessions: [session] });
    expect(db.version).toBe(DB_VERSION);
    expect(db.sessions).toEqual([session]);
    expect(db.sessions[0]!.app).toBeUndefined();
  });

  it('v62 → 63: Apotheken-Notdienst kommt fest unter Notfall – nur bei schon eingetragenen Nummern, nie doppelt', () => {
    const ct = (phone: string) => ({
      id: `ct-${phone}`,
      kind: 'emergency',
      name: 'X',
      phone,
      note: '',
      memberIds: [],
      hours: '',
      address: '',
      icon: '',
      openHours: [],
      phoneHours: [],
      website: '',
      fullName: '',
    });
    const db = migrate({ ...seed(), version: 62, contacts: [ct('110'), ct('112')] });
    expect(db.version).toBe(DB_VERSION);
    const apo = db.contacts.find((c) => c.name === 'Apotheken-Notdienst')!;
    expect(apo).toMatchObject({ kind: 'emergency', phone: '0800 00 22833', website: 'https://www.aponet.de/notdienstsuche' });
    expect(apo.id).toMatch(/^ct-\w+$/);
    expect(db.contacts).toHaveLength(3);
    // Gegenproben: leere Liste (dort stehen die Vorschläge), schon eingetragen (auch nur die Kurzwahl), volle Liste
    expect(migrate({ ...seed(), version: 62, contacts: [] }).contacts).toEqual([]);
    expect(migrate({ ...seed(), version: 62, contacts: [ct('22 833')] }).contacts).toHaveLength(1);
    expect(migrate({ ...seed(), version: 62, contacts: [ct('0800 0022833')] }).contacts).toHaveLength(1);
    expect(
      migrate({ ...seed(), version: 62, contacts: Array.from({ length: MAX_CONTACTS }, (_, i) => ct(`11${i}`)) }).contacts,
    ).toHaveLength(MAX_CONTACTS); // voll ⇒ nichts dazu
  });

  it('v65 → 66: Fahrdienst – leer angelegt, sonst bleibt alles', () => {
    const old = { ...seed(), version: 65 } as Record<string, unknown>;
    delete old.eventRides;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.eventRides).toEqual({});
    expect(seed().eventRides).toEqual({});
  });

  it('v64 → 65: Einträge der früheren Kategorien Verein und Haus stehen unter „Weitere“, andere bleiben', () => {
    const ct = (id: string, kind: string) => ({
      id,
      kind,
      name: id,
      phone: '030 1',
      note: '',
      memberIds: [],
      hours: '',
      address: '',
      icon: '',
      openHours: [],
      phoneHours: [],
      website: '',
      fullName: '',
    });
    const db = migrate({ ...seed(), version: 64, contacts: [ct('a', 'club'), ct('b', 'home'), ct('c', 'office'), ct('d', 'emergency')] });
    expect(db.version).toBe(DB_VERSION);
    expect(db.contacts.map((c) => c.kind)).toEqual(['other', 'other', 'office', 'emergency']);
  });

  it('v63 → 64: Plexamp-Karte – ohne Verbindung (plex: null), sonst bleibt alles, wie es war', () => {
    const old = { ...seed(), version: 63 } as Record<string, unknown>;
    delete old.plex;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.plex).toBeNull();
    expect(db.cookidoo).toEqual({ link: null, items: {} });
  });

  it('v68 → 69: Urlaubstage je Person sind optional – Personen bleiben unverändert', () => {
    const old = { ...seed(), version: 68 };
    const before = structuredClone(old.members);
    const db = migrate(old as unknown as Record<string, unknown>);
    expect(db.version).toBe(DB_VERSION);
    expect(db.members).toEqual(before);
  });

  it('v69 → 70: wer ein Wochenziel hat, bekommt die Liste und behält sein Ziel – alle anderen Bilder', () => {
    const old = { ...seed(), version: 69 } as Record<string, unknown>;
    const s = old.settings as { todos: Record<string, unknown> };
    const { kidViews: _k, ...todos } = s.todos;
    const goal = { goal: 12, allowance: 2.5 };
    const kid = 'm-1';
    const db = migrate({ ...old, settings: { ...s, todos: { ...todos, weekGoals: { [kid]: goal } } } });
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.todos.kidViews).toEqual({ [kid]: { view: 'list' } });
    expect(db.settings.todos.weekGoals).toEqual({ [kid]: goal });
    // ohne Wochenziele (auch sehr alte Dateien ohne das Feld): alle Bilder
    expect(migrate({ ...old, settings: { ...s, todos } }).settings.todos.kidViews).toEqual({});
  });

  it('v70 → 71: „neu üben ab“ ist optional – Aufgaben bleiben unverändert', () => {
    const old = { ...seed(), version: 70 };
    const before = structuredClone(old.todos);
    const db = migrate(old as unknown as Record<string, unknown>);
    expect(db.version).toBe(DB_VERSION);
    expect(db.todos).toEqual(before);
  });

  it('jede frühere Pastellfarbe wird zu einer Farbe der heutigen Auswahl', () => {
    const now = PASTELS.map((p) => p.hex);
    for (const v of Object.values(SOFT_TO_STRONG)) expect(now).toContain(v);
    expect(Object.keys(SOFT_TO_STRONG)).toHaveLength(PASTELS.length);
  });

  it('lückenlos von Version 1 bis DB_VERSION – ein vergessener Schritt fällt hier auf', async () => {
    const { STEPS } = await import('./migrations.ts');
    const have = Object.keys(STEPS)
      .map(Number)
      .sort((a, b) => a - b);
    expect(have).toEqual(Array.from({ length: DB_VERSION - 1 }, (_, i) => i + 1));
  });
});

describe('seed', () => {
  it('neue Familie: Startfarben ohne Rotton (Rot heißt „Heute“)', () => {
    const reds = ['#ffa8a4', '#fca8d1']; // Koralle, Rosé
    for (const m of seed().members) expect(reds).not.toContain(m.color);
  });
});
