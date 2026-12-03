// OpenHolidays simuliert (kein Netz): Filter nach Bundesland, Zwischenspeicher, Rueckfall.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { testApp } from './test-utils';

const calls: string[] = [];
let fail = false;
const name = (text: string) => [{ language: 'DE', text }, { language: 'EN', text: 'x' }];
const PUBLIC = [
  { startDate: '2026-12-25', endDate: '2026-12-25', name: name('1. Weihnachtstag'), nationwide: true, regionalScope: 'National' },
  { startDate: '2026-10-31', endDate: '2026-10-31', name: name('Reformationstag'), nationwide: false, subdivisions: [{ code: 'DE-BB' }] },
  { startDate: '2026-03-08', endDate: '2026-03-08', name: name('Internationaler Frauentag'), nationwide: false, subdivisions: [{ code: 'DE-BE' }, { code: 'DE-MV' }] },
  { startDate: '2026-08-08', endDate: '2026-08-08', name: name('Friedensfest'), nationwide: false, regionalScope: 'Local', subdivisions: [{ code: 'DE-BE' }] },
];
const SCHOOL = [{ startDate: '2026-12-21', endDate: '2027-01-02', name: name('Weihnachtsferien'), nationwide: false, subdivisions: [{ code: 'DE-BE' }] }];

vi.mock('./net.js', async (orig) => ({
  ...(await orig<typeof import('./net.js')>()),
  request: vi.fn(async (u: URL) => {
    calls.push(u.toString());
    if (fail) throw new Error('getaddrinfo ENOTFOUND');
    return { status: 200, body: JSON.stringify(u.pathname === '/SchoolHolidays' ? SCHOOL : PUBLIC) };
  }),
}));
const { refreshHolidays, holidayItems, parseOpenHolidays, resetHolidayBackoff } = await import('./holidays');
const { getDb } = await import('./store');

let t: ReturnType<typeof testApp>;
let admin: string;
beforeEach(async () => { t = testApp(); getDb().holidayCache = null; resetHolidayBackoff(); vi.restoreAllMocks(); admin = await t.setupAdmin(); calls.length = 0; fail = false; });
const dec = [new Date('2026-12-01T00:00:00Z'), new Date('2027-01-10T00:00:00Z')] as const;

describe('Feiertage & Schulferien', () => {
  it('nimmt nur, was im eigenen Bundesland gilt (deutscher Name)', () => {
    const be = parseOpenHolidays(PUBLIC, 'public', 'BE').map((h) => h.name);
    expect(be).toEqual(['1. Weihnachtstag', 'Internationaler Frauentag']);
    expect(parseOpenHolidays(PUBLIC, 'public', 'BB').map((h) => h.name)).toEqual(['1. Weihnachtstag', 'Reformationstag']);
    expect(() => parseOpenHolidays({ error: 1 }, 'public', 'BE')).toThrow();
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

  it('ohne Netz: Feiertage selbst berechnet; Schalter in den Einstellungen wirken', async () => {
    fail = true;
    await expect(refreshHolidays()).rejects.toThrow();
    expect(holidayItems(...dec).map((h) => h.name)).toEqual(['1. Weihnachtstag', '2. Weihnachtstag', 'Neujahr']);
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { public: false } } });
    expect(holidayItems(...dec)).toEqual([]);
  });

  it('Bundesland wechseln lädt neu', async () => {
    await refreshHolidays();
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { region: 'BB' } } });
    expect(getDb().settings.holidays.region).toBe('BB');
    await refreshHolidays();
    expect(calls.some((c) => c.includes('subdivisionCode=DE-BB'))).toBe(true);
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
});
