// iCloud/CalDAV mit simuliertem Server: Erkennung der Kalender, Lesen, Schreiben, Schutz vor fremden Adressen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';

const sent: { method: string; url: string; headers: Record<string, string>; body?: string }[] = [];
let redirectTo: string | null = null;
const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:ev1\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:20261204T090000Z\r\nDTEND:20261204T100000Z\r\nSUMMARY:Elternabend\r\nEND:VEVENT\r\nEND:VCALENDAR';
const ms = (inner: string) => `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${inner}</d:multistatus>`;

vi.mock('../net.js', () => ({
  request: vi.fn(async (u: URL, o: { method?: string; headers?: Record<string, string>; body?: string }) => {
    sent.push({ method: o.method ?? 'GET', url: u.toString(), headers: o.headers ?? {}, body: o.body });
    if (redirectTo && u.hostname !== 'evil.example') return { status: 301, location: redirectTo, body: '' };
    if (o.headers?.Authorization !== `Basic ${Buffer.from('nutzer@icloud.com:abcd-efgh-ijkl-mnop').toString('base64')}`) return { status: 401, body: '' };
    const p = u.pathname;
    if (o.method === 'PROPFIND' && p === '/') return { status: 207, body: ms('<d:response><d:href>/</d:href><d:propstat><d:prop><d:current-user-principal><d:href>/123/principal/</d:href></d:current-user-principal></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>') };
    if (o.method === 'PROPFIND' && p === '/123/principal/') return { status: 207, body: ms('<d:response><d:href>/123/principal/</d:href><d:propstat><d:prop><c:calendar-home-set><d:href>https://p42-caldav.icloud.com/123/calendars/</d:href></c:calendar-home-set></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>') };
    if (o.method === 'PROPFIND') return { status: 207, body: ms(
      '<d:response><d:href>/123/calendars/home/</d:href><d:propstat><d:prop><d:displayname>Privat</d:displayname><d:resourcetype><d:collection/><c:calendar/></d:resourcetype><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>'
      + '<d:response><d:href>/123/calendars/tasks/</d:href><d:propstat><d:prop><d:displayname>Erinnerungen</d:displayname><d:resourcetype><d:collection/><c:calendar/></d:resourcetype><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>') };
    if (o.method === 'REPORT') return { status: 207, body: ms(`<d:response><d:href>/123/calendars/home/ev1.ics</d:href><d:propstat><d:prop><d:getetag>"e1"</d:getetag><c:calendar-data>${ICS}</c:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`) };
    return { status: 201, body: '' };
  }),
}));

const { caldav, sameSite } = await import('./caldav');
const acc = (password = 'abcd-efgh-ijkl-mnop'): SyncAccountPrivate => ({
  id: 'a', memberId: null, provider: 'caldav', email: 'nutzer@icloud.com', serverUrl: 'https://caldav.icloud.com', calendars: [], defaultCalendarId: null,
  lastSync: null, lastError: null, secret: { password },
});
const CAL = 'https://p42-caldav.icloud.com/123/calendars/home/';

beforeEach(() => { sent.length = 0; });

describe('CalDAV / iCloud', () => {
  it('findet die Terminkalender (ohne Erinnerungen)', async () => {
    const cals = await caldav.calendars(acc());
    expect(cals).toEqual([{ id: CAL, name: 'Privat', writable: true, enabled: true }]);
  });

  it('meldet falsches App-Passwort verständlich', async () => {
    await expect(caldav.calendars(acc('falsch'))).rejects.toThrow(/App-Passwort/);
  });

  it('liest Termine mit Verweis und Version (ETag)', async () => {
    const [e] = await caldav.list(acc(), CAL, new Date('2026-12-01'), new Date('2026-12-08'));
    expect(e).toMatchObject({ id: 'ev1', title: 'Elternabend', href: `${CAL}ev1.ics`, etag: '"e1"', recurring: false });
    expect(sent[0]!.body).toContain('time-range start="20261201T000000Z"');
  });

  it('legt neu an (nie überschreiben) und ändert nur mit passender Version', async () => {
    const ev = { title: 'Neu', start: '2026-12-04T09:00:00Z', end: '2026-12-04T10:00:00Z', allDay: false, repeat: 'none' as const, repeatUntil: null };
    await caldav.create(acc(), CAL, ev);
    expect(sent[0]).toMatchObject({ method: 'PUT', headers: { 'If-None-Match': '*' } });
    expect(sent[0]!.url.startsWith(CAL)).toBe(true);
    await caldav.update(acc(), CAL, { id: 'ev1', href: `${CAL}ev1.ics`, etag: '"e1"', recurring: false, start: ev.start, allDay: false }, ev);
    expect(sent[1]).toMatchObject({ method: 'PUT', url: `${CAL}ev1.ics`, headers: { 'If-Match': '"e1"' } });
  });

  it('Passwort nur an die eigene Domain (iCloud-Unterserver ja, fremde nein)', () => {
    expect(sameSite(new URL('https://p42-caldav.icloud.com/x'), 'https://caldav.icloud.com')).toBe(true);
    expect(sameSite(new URL('https://caldav.icloud.com.evil.example/x'), 'https://caldav.icloud.com')).toBe(false);
    expect(sameSite(new URL('https://evil.example/x'), 'https://cloud.example.org')).toBe(false);
    expect(sameSite(new URL('https://dav.example.org/x'), 'https://example.org')).toBe(true);
  });

  it('folgt keiner Weiterleitung zu fremden Servern (Passwort bleibt geheim)', async () => {
    redirectTo = 'https://evil.example/steal';
    await expect(caldav.calendars(acc())).rejects.toThrow(/fremde Adresse/);
    expect(sent.map((s) => new URL(s.url).hostname)).not.toContain('evil.example');
    redirectTo = null;
  });

  it('schickt Zugangsdaten nie an fremde Adressen', async () => {
    const evil = { id: 'x', href: 'https://angreifer.example/x.ics', recurring: false, start: '', allDay: false };
    await expect(caldav.remove(acc(), CAL, evil, 'one')).rejects.toThrow(/Ungültiger/);
    expect(sent).toHaveLength(0);
  });
});
