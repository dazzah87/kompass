// OpenHolidays simuliert (kein Netz): Filter nach Bundesland, Zwischenspeicher, Rueckfall.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { testApp } from './test-utils';

const calls: string[] = [];
let fail = false;
const name = (text: string) => [
  { language: 'DE', text },
  { language: 'EN', text: 'x' },
];
const PUBLIC = [
  { startDate: '2026-12-25', endDate: '2026-12-25', name: name('1. Weihnachtstag'), nationwide: true, regionalScope: 'National' },
  { startDate: '2026-10-31', endDate: '2026-10-31', name: name('Reformationstag'), nationwide: false, subdivisions: [{ code: 'DE-BB' }] },
  {
    startDate: '2026-03-08',
    endDate: '2026-03-08',
    name: name('Internationaler Frauentag'),
    nationwide: false,
    subdivisions: [{ code: 'DE-BE' }, { code: 'DE-MV' }],
  },
  {
    startDate: '2026-08-08',
    endDate: '2026-08-08',
    name: name('Friedensfest'),
    nationwide: false,
    regionalScope: 'Local',
    subdivisions: [{ code: 'DE-BE' }],
  },
];
const SCHOOL: Record<string, object[]> = {
  'DE-BE': [
    {
      startDate: '2026-12-21',
      endDate: '2027-01-02',
      name: name('Weihnachtsferien'),
      nationwide: false,
      subdivisions: [{ code: 'DE-BE' }],
    },
  ],
  'DE-BB': [
    {
      startDate: '2026-12-21',
      endDate: '2027-01-02',
      name: name('Weihnachtsferien'),
      nationwide: false,
      subdivisions: [{ code: 'DE-BB' }],
    },
    {
      startDate: '2026-12-07',
      endDate: '2026-12-08',
      name: name('Beweglicher Ferientag'),
      nationwide: false,
      subdivisions: [{ code: 'DE-BB' }],
    },
  ],
};

vi.mock('./net.js', async (orig) => ({
  ...(await orig<typeof import('./net.ts')>()),
  request: vi.fn(async (u: URL) => {
    calls.push(u.toString());
    if (fail) throw new Error('getaddrinfo ENOTFOUND');
    return {
      status: 200,
      body: JSON.stringify(u.pathname === '/SchoolHolidays' ? (SCHOOL[u.searchParams.get('subdivisionCode')!] ?? []) : PUBLIC),
    };
  }),
}));
const { refreshHolidays, holidayHealth, holidayItems, isFreeDay, mergeSchool, parseOpenHolidays, resetHolidayBackoff } =
  await import('./holidays');
const { getDb } = await import('./store');

let t: ReturnType<typeof testApp>;
let admin: string;
beforeEach(async () => {
  t = testApp();
  getDb().holidayCache = null;
  resetHolidayBackoff();
  vi.restoreAllMocks();
  admin = await t.setupAdmin();
  calls.length = 0;
  fail = false;
});
const dec = [new Date('2026-12-01T00:00:00Z'), new Date('2027-01-10T00:00:00Z')] as const;

describe('Feiertage & Schulferien', () => {
  it('Abruf scheitert ohne gespeicherte Ferien ⇒ „Schulferien fehlen“ mit Ursache; nach geklapptem Abruf nicht mehr', async () => {
    getDb().settings.holidays.school = true;
    fail = true;
    await expect(refreshHolidays(true)).rejects.toThrow();
    expect(holidayHealth()).toMatchObject({ schoolMissing: true, error: expect.stringMatching(/ENOTFOUND/), fetchedAt: null });
    const ids = ((await t.call('GET', '/problems', { cookie: admin })).json as { id: string }[]).map((p) => p.id);
    expect(ids).toContain('holidays'); // steht am Zahnrad
    fail = false;
    await refreshHolidays(true);
    expect(holidayHealth()).toMatchObject({ schoolMissing: false, error: null });
    // neues Land dazu, für das noch nichts geladen ist ⇒ fehlt wieder
    getDb().settings.holidays.schoolRegions = [...getDb().settings.holidays.schoolRegions, 'HH'];
    expect(holidayHealth().schoolMissing).toBe(true);
  });

  it('nimmt nur, was im eigenen Bundesland gilt (deutscher Name)', () => {
    const be = parseOpenHolidays(PUBLIC, 'public', 'BE').map((h) => h.name);
    expect(be).toEqual(['1. Weihnachtstag', 'Internationaler Frauentag']);
    expect(parseOpenHolidays(PUBLIC, 'public', 'BB').map((h) => h.name)).toEqual(['1. Weihnachtstag', 'Reformationstag']);
    expect(() => parseOpenHolidays({ error: 1 }, 'public', 'BE')).toThrow();
  });

  it('verwirft unglaubwürdig lange Zeiträume aus der Antwort', () => {
    const item = (startDate: string, endDate: string) => ({ startDate, endDate, nationwide: true, name: [{ language: 'DE', text: 'X' }] });
    expect(parseOpenHolidays([item('0001-01-01', '9999-12-31'), item('2026-07-09', '2026-08-22')], 'school', 'BE')).toHaveLength(1);
  });

  it('fragt Schulferien fürs gewählte Land ab und speichert sie zwischen', async () => {
    expect(await refreshHolidays()).toBe(true);
    expect(calls.some((c) => c.includes('subdivisionCode=DE-BE') && c.includes('/SchoolHolidays'))).toBe(true);
    expect(await refreshHolidays()).toBe(false); // frisch -> keine neue Anfrage
    expect(calls).toHaveLength(2);
    expect(holidayItems(...dec).map((h) => h.name)).toEqual(['1. Weihnachtstag', 'Weihnachtsferien']);
  });

  it('erscheint im Kalender als ganztägiger Familien-Eintrag (Ende exklusiv)', async () => {
    await refreshHolidays();
    const r = await t.call('GET', `/events?from=${dec[0].toISOString()}&to=${dec[1].toISOString()}`, { cookie: admin });
    const ferien = r.json.find((e: { origin: string; title: string }) => e.origin === 'holiday' && e.title.includes('Weihnachtsferien'));
    expect(ferien).toMatchObject({ allDay: true, start: '2026-12-21', end: '2027-01-03', memberIds: [], calendarName: 'Schulferien' });
  });

  it('„an Schultagen“: Ferien und Feiertage sind frei, normale Tage nicht; Schalter wirken', async () => {
    await refreshHolidays();
    expect(isFreeDay('2026-12-22')).toBe(true); // Weihnachtsferien
    expect(isFreeDay('2026-12-25')).toBe(true); // Feiertag
    expect(isFreeDay('2026-12-15')).toBe(false);
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { school: false } } });
    expect(isFreeDay('2026-12-22')).toBe(false); // Schulferien aus ⇒ zählt als Schultag
  });

  it('ohne Netz: Feiertage selbst berechnet; Schalter in den Einstellungen wirken', async () => {
    fail = true;
    await expect(refreshHolidays()).rejects.toThrow();
    expect(holidayItems(...dec).map((h) => h.name)).toEqual(['1. Weihnachtstag', '2. Weihnachtstag', 'Neujahr']);
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { public: false } } });
    expect(holidayItems(...dec)).toEqual([]);
  });

  it('ohne Netz über drei Kalenderjahre (Dez – Jan übernächsten Jahres): auch das mittlere Jahr hat Feiertage', async () => {
    fail = true;
    await expect(refreshHolidays()).rejects.toThrow();
    const names = holidayItems(new Date('2026-12-01T12:00:00'), new Date('2028-01-01T12:00:00')).map((h) => h.start);
    expect(names).toContain('2027-05-06'); // Christi Himmelfahrt 2027
    expect(names).toContain('2028-01-01');
  });

  it('Schulferien für mehrere Länder: gleiche Ferien nur einmal; Länder nur, wenn nicht alle frei haben', async () => {
    await refreshHolidays();
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { schoolRegions: ['BE', 'BB'] } } });
    await refreshHolidays();
    expect(calls.some((c) => c.includes('subdivisionCode=DE-BB'))).toBe(true);
    const r = await t.call('GET', `/events?from=${dec[0].toISOString()}&to=${dec[1].toISOString()}`, { cookie: admin });
    const titles = r.json.filter((e: { calendarName: string }) => e.calendarName === 'Schulferien').map((e: { title: string }) => e.title);
    expect(titles).toEqual(['Beweglicher Ferientag (BB)', 'Weihnachtsferien']);
  });

  it('ohne Netz: wartet nach einem Fehler eine Stunde statt ständig neu zu fragen', async () => {
    fail = true;
    await expect(refreshHolidays()).rejects.toThrow();
    const n = calls.length;
    expect(await refreshHolidays()).toBe(false);
    expect(calls.length).toBe(n); // keine neue Anfrage
    const later = Date.now() + 61 * 60_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    fail = false;
    expect(await refreshHolidays()).toBe(true);
  });

  it('ruft nur ab, was eingeschaltet ist', async () => {
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { school: false } } });
    await refreshHolidays();
    expect(calls.some((c) => c.includes('/SchoolHolidays'))).toBe(false);
    expect(calls.some((c) => c.includes('/PublicHolidays'))).toBe(true);
    calls.length = 0;
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { school: true, public: false } } });
    await refreshHolidays();
    expect(calls.some((c) => c.includes('/PublicHolidays'))).toBe(false);
    expect(calls.some((c) => c.includes('/SchoolHolidays'))).toBe(true);
    calls.length = 0;
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { school: false } } });
    expect(await refreshHolidays()).toBe(false);
    expect(calls).toEqual([]); // alles aus -> gar keine Anfrage
  });

  it('ohne Netz nach Länder-Wechsel: bekannte Schulferien bleiben sichtbar', async () => {
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { schoolRegions: ['BE', 'BB'] } } });
    await refreshHolidays();
    fail = true;
    // Land abgewählt: nur noch BB, ohne neuen Abruf
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { schoolRegions: ['BB'] } } });
    await expect(refreshHolidays()).rejects.toThrow();
    const school = holidayItems(...dec).filter((i) => i.kind === 'school');
    expect(school.map((i) => [i.name, i.regions])).toEqual([
      ['Beweglicher Ferientag', ['BB']],
      ['Weihnachtsferien', ['BB']],
    ]);
    // Land dazu, das noch nie abgerufen wurde: die bekannten bleiben
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { schoolRegions: ['BB', 'HH'] } } });
    expect(holidayItems(...dec).filter((i) => i.kind === 'school')).toHaveLength(2);
    // Feiertage bleiben aus dem Speicher (gleiches Land)
    expect(
      holidayItems(...dec)
        .filter((i) => i.kind === 'public')
        .map((i) => i.name),
    ).toEqual(['1. Weihnachtstag']);
  });

  it('leere Antwort von OpenHolidays: alte Schulferien bleiben, Hinweis nennt die Störung', async () => {
    expect(await refreshHolidays()).toBe(true);
    const saved = SCHOOL['DE-BE']!;
    SCHOOL['DE-BE'] = [];
    try {
      await expect(refreshHolidays(true)).rejects.toThrow(/keine Einträge \(Schulferien BE\)/);
    } finally {
      SCHOOL['DE-BE'] = saved;
    }
    expect(holidayItems(...dec).map((h) => h.name)).toContain('Weihnachtsferien');
    expect(holidayHealth().error).toMatch(/bisherige Stand bleibt/);
  });

  it('mergeSchool: gleiche Ferien zusammen, verschiedene getrennt, sortiert', () => {
    const w = { start: '2026-12-21', end: '2027-01-02', name: 'Weihnachtsferien', kind: 'school' as const };
    const h = { start: '2026-10-19', end: '2026-10-31', name: 'Herbstferien', kind: 'school' as const };
    expect(
      mergeSchool([
        ['BE', [w]],
        ['BB', [w, h]],
      ]),
    ).toEqual([
      { ...h, regions: ['BB'] },
      { ...w, regions: ['BE', 'BB'] },
    ]);
  });
});
