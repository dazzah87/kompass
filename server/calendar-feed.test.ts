// Kalender-Links (iCal): Abruf mit Zwischenspeicher, gleichzeitige Abrufe nur einmal, Fehler sichtbar, alter Stand bei Ausfall.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarSourcePrivate } from '../shared/types';

let fail = false;
let calls = 0;
const ICS = (title: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:a@test\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:20261204T090000Z\r\nDTEND:20261204T100000Z\r\nSUMMARY:${title}\r\nLOCATION:Halle\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:b@test\r\nDTSTAMP:20260101T000000Z\r\nDTSTART;VALUE=DATE:20261205\r\nSUMMARY:Ohne Ende\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:c@test\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:20261206T090000Z\r\nEND:VEVENT\r\nEND:VCALENDAR`;
let title = 'Training';
vi.mock('./net.js', async (orig) => ({
  ...(await orig<typeof import('./net.ts')>()),
  fetchIcs: vi.fn(async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 5));
    if (fail) throw new Error('HTTP 404');
    return ICS(title);
  }),
}));
const { getEvents, invalidate, testFeed } = await import('./calendar');
const { getDb } = await import('./store');
const { testApp } = await import('./test-utils');

const feed = (over: Partial<CalendarSourcePrivate> = {}): CalendarSourcePrivate => ({
  id: 'f1', name: 'Schule', account: 'schule.ics', provider: 'ics', memberId: 'm-3', memberIds: ['m-3'], enabled: true,
  url: 'https://schule.example/kalender.ics', lastSync: null, lastError: null, ...over,
});
const from = new Date('2026-12-01T00:00:00Z');
const to = new Date('2026-12-08T00:00:00Z');

beforeEach(() => {
  testApp();
  getDb().calendars = [feed()];
  invalidate('f1');
  fail = false; calls = 0; title = 'Training';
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
    vi.restoreAllMocks();
    expect(ev.map((e) => e.title)).toContain('Training');
    expect(getDb().calendars[0]!.lastError).toBe('HTTP 404');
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
    getDb().calendars = [feed({ id: 'fam', memberId: null, memberIds: [], url: 'https://a.example/a.ics' }), feed({ id: 'dad', memberIds: ['m-1'], url: 'https://b.example/b.ics' })];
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
});
