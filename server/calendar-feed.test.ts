// Kalender-Links (iCal): Abruf mit Zwischenspeicher, gleichzeitige Abrufe nur einmal, Fehler sichtbar, alter Stand bei Ausfall.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarSourcePrivate } from '../shared/types';

let fail = false;
let calls = 0;
const ICS = (title: string) =>
  `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:a@test\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:20261204T090000Z\r\nDTEND:20261204T100000Z\r\nSUMMARY:${title}\r\nLOCATION:Halle\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:b@test\r\nDTSTAMP:20260101T000000Z\r\nDTSTART;VALUE=DATE:20261205\r\nSUMMARY:Ohne Ende\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:c@test\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:20261206T090000Z\r\nEND:VEVENT\r\nEND:VCALENDAR`;
let title = 'Training';
let body: string | null = null; // eigener Feed-Inhalt (sonst ICS(title))
let delay = 5;
vi.mock('./net.js', async (orig) => ({
  ...(await orig<typeof import('./net.ts')>()),
  fetchIcs: vi.fn(async () => {
    calls++;
    await new Promise((r) => setTimeout(r, delay));
    if (fail) throw Object.assign(new Error('HTTP 404'), { status: 404 }); // wie net.ts
    return body ?? ICS(title);
  }),
}));
const { getEvents, invalidate, testFeed } = await import('./calendar');
const { getDb } = await import('./store');
const { testApp } = await import('./test-utils');
const { problemsFor } = await import('./problems');
const { resetAbsent } = await import('./sourceStatus');

const feed = (over: Partial<CalendarSourcePrivate> = {}): CalendarSourcePrivate => ({
  id: 'f1',
  name: 'Schule',
  account: 'schule.ics',
  provider: 'ics',
  memberId: 'm-3',
  memberIds: ['m-3'],
  enabled: true,
  url: 'https://schule.example/kalender.ics',
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
  ...over,
});
const from = new Date('2026-12-01T00:00:00Z');
const to = new Date('2026-12-08T00:00:00Z');

beforeEach(() => {
  testApp();
  getDb().calendars = [feed()];
  invalidate('f1');
  resetAbsent();
  fail = false;
  calls = 0;
  title = 'Training';
  body = null;
  delay = 5;
});

describe('Kalender-Links', () => {
  it('Termine mit Person und Ort; Ganztägiges ohne Ende = ein Tag; ohne Titel ⇒ „(ohne Titel)“', async () => {
    const ev = (await getEvents(from, to)).filter((e) => e.origin === 'feed');
    expect(ev.map((e) => e.title).sort()).toEqual(['(ohne Titel)', 'Ohne Ende', 'Training']);
    expect(ev.find((e) => e.title === 'Training')).toMatchObject({ memberIds: ['m-3'], location: 'Halle', calendarName: 'Schule' });
    expect(ev.find((e) => e.title === 'Ohne Ende')).toMatchObject({ start: '2026-12-05', end: '2026-12-06', allDay: true });
    expect(getDb().calendars[0]!.lastSync).not.toBeNull();
  });

  it('gleichzeitige Abrufe holen den Link nur einmal; danach aus dem Zwischenspeicher', async () => {
    await Promise.all([getEvents(from, to), getEvents(from, to), getEvents(from, to)]);
    expect(calls).toBe(1);
    await getEvents(from, to);
    expect(calls).toBe(1);
    getDb().calendars[0]!.url = 'https://schule.example/neu.ics'; // anderer Link ⇒ neu laden
    await getEvents(from, to);
    expect(calls).toBe(2);
  });

  it('Ausfall: Fehler wird vermerkt, der letzte Stand bleibt sichtbar; ohne Stand leer', async () => {
    await getEvents(from, to);
    fail = true;
    // Zwischenspeicher künstlich veralten lassen
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3600_000);
    const ev = (await getEvents(from, to)).filter((e) => e.origin === 'feed');
    expect(ev.map((e) => e.title)).toContain('Training');
    await vi.waitFor(() => expect(getDb().calendars[0]!.lastError).toBe('HTTP 404')); // neu geladen wird im Hintergrund
    expect(getDb().calendars[0]!.lastErrorKind).toBe('notFound'); // Grund am Status festgehalten, nicht am Text
    vi.restoreAllMocks();
    invalidate('f1');
    expect((await getEvents(from, to)).filter((e) => e.origin === 'feed')).toEqual([]);
  });

  it('Link für mehrere Personen: jeder Termin gehört allen (erste bestimmt die Farbe)', async () => {
    getDb().calendars = [feed({ memberId: null, memberIds: ['m-1', 'm-3'] })];
    const ev = (await getEvents(from, to)).filter((e) => e.origin === 'feed');
    expect(ev.length).toBeGreaterThan(0);
    expect(ev.every((e) => e.memberIds.join() === 'm-1,m-3')).toBe(true);
  });

  it('derselbe Termin in zwei Kalendern (Familie + Person) erscheint einmal, bei der Person', async () => {
    getDb().calendars = [
      feed({ id: 'fam', memberId: null, memberIds: [], url: 'https://a.example/a.ics' }),
      feed({ id: 'dad', memberIds: ['m-1'], url: 'https://b.example/b.ics' }),
    ];
    const ev = (await getEvents(from, to)).filter((e) => e.origin === 'feed' && e.title === 'Training');
    expect(ev).toHaveLength(1);
    expect(ev[0]!.memberIds).toEqual(['m-1']);
  });

  it('Link in einer Personenkarte ohne Auswahl („für wen“ leer) gehört dieser Person', async () => {
    getDb().calendars = [feed({ memberId: 'm-3', memberIds: [] })];
    const ev = (await getEvents(from, to)).filter((e) => e.origin === 'feed');
    expect(ev.length).toBeGreaterThan(0);
    expect(ev.every((e) => e.memberIds.join() === 'm-3')).toBe(true);
  });

  it('ausgeschaltete Links und Beispieldaten (mit Person)', async () => {
    getDb().calendars = [feed({ enabled: false }), feed({ id: 'd', provider: 'demo', url: '', memberId: 'm-1', memberIds: ['m-1'] })];
    const ev = await getEvents(new Date(), new Date(Date.now() + 7 * 86400_000));
    expect(ev.some((e) => e.origin === 'feed')).toBe(false);
    const demo = ev.filter((e) => e.origin === 'demo');
    expect(demo.length).toBeGreaterThan(0);
    expect(demo.every((e) => e.memberIds.join() === 'm-1')).toBe(true);
  });

  it('Link prüfen: zählt Termine bzw. nennt den Fehler', async () => {
    expect(await testFeed('https://schule.example/kalender.ics')).toEqual({ ok: true, events: 3 });
    fail = true;
    expect(await testFeed('https://schule.example/kalender.ics')).toEqual({ ok: false, error: 'HTTP 404' });
  });

  it('veralteter Stand wird sofort gezeigt – ein langsamer Kalender-Server hält niemanden auf', async () => {
    await getEvents(from, to);
    delay = 60_000; // Server antwortet „nie“
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3600_000);
    const t0 = performance.now();
    const ev = (await getEvents(from, to)).filter((e) => e.origin === 'feed');
    vi.restoreAllMocks();
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(ev.map((e) => e.title)).toContain('Training');
  });

  it('kaputter Termin im Feed (ohne Beginn) reißt nichts mit: eigene Termine und übrige Einträge bleiben', async () => {
    body = ICS('Training').replace(
      'END:VCALENDAR',
      'BEGIN:VEVENT\r\nUID:kaputt\r\nSUMMARY:x\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:k2\r\nDTSTART:20261204T090000Z\r\nRRULE:FREQ=SECONDLY;COUNT=999999\r\nSUMMARY:y\r\nEND:VEVENT\r\nEND:VCALENDAR',
    );
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ev = (await getEvents(from, to)).filter((e) => e.origin === 'feed');
    await getEvents(from, to);
    // Grund steht im Protokoll – je abgerufenem Stand einmal, nicht bei jedem Lesen
    const lines = warn.mock.calls.map((c) => String(c[0])).filter((l) => l.includes('fehlerhaft, übersprungen'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/\d+ Termin\(e\) fehlerhaft, übersprungen – z\. B\. \S/);
    warn.mockRestore();
    expect(ev.map((e) => e.title)).toContain('Training');
    // … fehlt aber nicht mehr still: Hinweis am Kalender, bis der Link wieder sauber ist
    expect(getDb().calendars[0]!.lastError).toMatch(/fehlerhaft und fehlen/);
    // anderer Zeitraum ohne die kaputten Einträge (z. B. Erinnerungsprüfung): Hinweis bleibt, statt hin und her zu springen
    await getEvents(new Date('2025-06-01T00:00:00Z'), new Date('2025-06-08T00:00:00Z'));
    expect(getDb().calendars[0]!.lastError).toMatch(/fehlerhaft und fehlen/);
    body = null;
    invalidate('f1');
    await getEvents(from, to);
    expect(getDb().calendars[0]!.lastError).toBeNull();
  });

  it('riesiger Feed wird begrenzt und als Fehler sichtbar, statt den Server zu blockieren', async () => {
    const one = (i: number) => `BEGIN:VEVENT\r\nUID:u${i}\r\nDTSTART:20261204T090000Z\r\nSUMMARY:Masse\r\nEND:VEVENT\r\n`;
    body = `BEGIN:VCALENDAR\r\n${Array.from({ length: 20_000 }, (_, i) => one(i)).join('')}END:VCALENDAR`;
    const ev = (await getEvents(from, to)).filter((e) => e.origin === 'feed');
    expect(ev.length).toBeLessThanOrEqual(10_000);
    expect(getDb().calendars[0]!.lastError).toMatch(/zu groß/);
    body = null; // Feed wieder normal ⇒ Hinweis verschwindet
    invalidate('f1');
    await getEvents(from, to);
    expect(getDb().calendars[0]!.lastError).toBeNull();
  });

  it('alte Einzeltermine zählen nicht gegen die Grenze: aktuelle Termine eines langen Feeds bleiben', async () => {
    const old = (i: number) => `BEGIN:VEVENT\r\nUID:alt${i}\r\nDTSTART:20200101T090000Z\r\nSUMMARY:Alt\r\nEND:VEVENT\r\n`;
    body = ICS('Training').replace('BEGIN:VEVENT', `${Array.from({ length: 8000 }, (_, i) => old(i)).join('')}BEGIN:VEVENT`);
    const ev = (await getEvents(from, to)).filter((e) => e.origin === 'feed');
    expect(ev.map((e) => e.title)).toContain('Training');
    expect(getDb().calendars[0]!.lastError).toBeNull();
  });

  it('nach einem Neustart: Link lädt nicht ⇒ Hinweis sofort (nicht erst nach 2 Std.); klappt es wieder ⇒ weg', async () => {
    getDb().calendars = [feed({ lastSync: new Date().toISOString() })]; // „zuletzt geladen“ von vor dem Neustart
    fail = true;
    const missing: string[] = [];
    await getEvents(from, to, missing);
    expect(missing).toEqual(['schule.ics']);
    expect((await problemsFor(false)).map((p) => p.id)).toContain('cal:f1');
    fail = false;
    invalidate('f1');
    await getEvents(from, to);
    expect((await problemsFor(false)).map((p) => p.id)).not.toContain('cal:f1');
  });

  it('alter Stand vorhanden, Link fällt kurz aus ⇒ noch kein Hinweis (Schonfrist)', async () => {
    await getEvents(from, to);
    fail = true;
    const later = Date.now() + 6 * 60_000; // Zwischenstand abgelaufen ⇒ neuer Abruf im Hintergrund, alter Stand bleibt
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    await getEvents(from, to);
    await new Promise((r) => setTimeout(r, 30));
    clock.mockRestore();
    expect(getDb().calendars[0]!.lastError).toBeTruthy();
    expect((await problemsFor(false)).map((p) => p.id)).not.toContain('cal:f1');
  });
});
