// iCloud/CalDAV mit simuliertem Server: Erkennung der Kalender, Lesen, Schreiben, Schutz vor fremden Adressen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncAccountPrivate } from '../../shared/types';

const sent: { method: string; url: string; headers: Record<string, string>; body?: string }[] = [];
let redirectTo: string | null = null;
/** Einzelne Antworten für einen Test vorgeben (null = normaler simulierter Server) */
type Res = { status: number; body: string; location?: string; etag?: string };
let override: ((u: URL, o: { method?: string }) => Res | undefined) | null = null;
const ICS =
  'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:ev1\r\nDTSTAMP:20260101T000000Z\r\nDTSTART:20261204T090000Z\r\nDTEND:20261204T100000Z\r\nSUMMARY:Elternabend\r\nEND:VEVENT\r\nEND:VCALENDAR';
const ms = (inner: string) =>
  `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">${inner}</d:multistatus>`;

vi.mock('../net.js', () => ({
  request: vi.fn(async (u: URL, o: { method?: string; headers?: Record<string, string>; body?: string }) => {
    sent.push({ method: o.method ?? 'GET', url: u.toString(), headers: o.headers ?? {}, body: o.body });
    const forced = override?.(u, o);
    if (forced) return forced;
    if (redirectTo && u.hostname !== 'evil.example') return { status: 301, location: redirectTo, body: '' };
    if (o.headers?.Authorization !== `Basic ${Buffer.from('nutzer@icloud.com:abcd-efgh-ijkl-mnop').toString('base64')}`)
      return { status: 401, body: '' };
    const p = u.pathname;
    if (o.method === 'PROPFIND' && p === '/')
      return {
        status: 207,
        body: ms(
          '<d:response><d:href>/</d:href><d:propstat><d:prop><d:current-user-principal><d:href>/123/principal/</d:href></d:current-user-principal></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>',
        ),
      };
    if (o.method === 'PROPFIND' && p === '/123/principal/')
      return {
        status: 207,
        body: ms(
          '<d:response><d:href>/123/principal/</d:href><d:propstat><d:prop><c:calendar-home-set><d:href>https://p42-caldav.icloud.com/123/calendars/</d:href></c:calendar-home-set></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>',
        ),
      };
    if (o.method === 'PROPFIND')
      return {
        status: 207,
        body: ms(
          '<d:response><d:href>/123/calendars/home/</d:href><d:propstat><d:prop><d:displayname>Privat</d:displayname><d:resourcetype><d:collection/><c:calendar/></d:resourcetype><c:supported-calendar-component-set><c:comp name="VEVENT"/></c:supported-calendar-component-set></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>' +
            '<d:response><d:href>/123/calendars/tasks/</d:href><d:propstat><d:prop><d:displayname>Erinnerungen</d:displayname><d:resourcetype><d:collection/><c:calendar/></d:resourcetype><c:supported-calendar-component-set><c:comp name="VTODO"/></c:supported-calendar-component-set></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>',
        ),
      };
    if (o.method === 'REPORT')
      return {
        status: 207,
        body: ms(
          `<d:response><d:href>/123/calendars/home/ev1.ics</d:href><d:propstat><d:prop><d:getetag>"e1"</d:getetag><c:calendar-data>${ICS}</c:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`,
        ),
      };
    return { status: 201, body: '' };
  }),
}));

const { caldav, sameSite } = await import('./caldav');
const acc = (password = 'abcd-efgh-ijkl-mnop'): SyncAccountPrivate => ({
  id: 'a',
  memberId: null,
  provider: 'caldav',
  email: 'nutzer@icloud.com',
  serverUrl: 'https://caldav.icloud.com',
  calendars: [],
  defaultCalendarId: null,
  lastSync: null,
  lastError: null,
  lastErrorKind: null,
  secret: { password },
});
const CAL = 'https://p42-caldav.icloud.com/123/calendars/home/';

beforeEach(() => {
  sent.length = 0;
  override = null;
  redirectTo = null;
});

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
    const ev = {
      title: 'Neu',
      start: '2026-12-04T09:00:00Z',
      end: '2026-12-04T10:00:00Z',
      allDay: false,
      repeat: 'none' as const,
      repeatUntil: null,
    };
    await caldav.create(acc(), CAL, ev);
    expect(sent[0]).toMatchObject({ method: 'PUT', headers: { 'If-None-Match': '*' } });
    expect(sent[0]!.url.startsWith(CAL)).toBe(true);
    await caldav.update(
      acc(),
      CAL,
      { id: 'ev1', href: `${CAL}ev1.ics`, etag: '"e1"', recurring: false, start: ev.start, allDay: false },
      ev,
    );
    expect(sent.map((x) => x.method)).toEqual(['PUT', 'GET', 'PUT']); // erst aktuellen Stand holen
    expect(sent[2]).toMatchObject({ method: 'PUT', url: `${CAL}ev1.ics`, headers: { 'If-Match': '"e1"' } });
  });

  it('ändern behält Erinnerung, Teilnehmer und Link; liest die Notiz mit', async () => {
    const FULL = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:ev1',
      'SEQUENCE:2',
      'DTSTAMP:20260101T000000Z',
      'DTSTART;TZID=Europe/Berlin:20261204T100000',
      'DTEND;TZID=Europe/Berlin:20261204T110000',
      'SUMMARY:Zahnarzt',
      'DESCRIPTION:Versichertenkarte\\nmitbringen',
      'URL:https://praxis.example/termin',
      'ATTENDEE:mailto:nutzer1@example.com',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Erinnerung',
      'TRIGGER:-PT30M',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    override = (_u, o) =>
      o.method === 'REPORT'
        ? {
            status: 207,
            body: ms(
              `<d:response><d:href>/123/calendars/home/ev1.ics</d:href><d:propstat><d:prop><d:getetag>"e1"</d:getetag><c:calendar-data>${FULL}</c:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`,
            ),
          }
        : o.method === 'GET'
          ? { status: 200, body: FULL, etag: '"e1"' }
          : undefined;
    const [e] = await caldav.list(acc(), CAL, new Date('2026-12-01'), new Date('2026-12-08'));
    expect(e!.notes).toBe('Versichertenkarte\nmitbringen');
    // verschieben: Notiz aus der Liste wird mitgegeben
    await caldav.update(acc(), CAL, e!, {
      title: 'Zahnarzt',
      start: '2026-12-04T13:00:00.000Z',
      end: '2026-12-04T14:00:00.000Z',
      allDay: false,
      notes: e!.notes,
      repeat: 'none',
      repeatUntil: null,
    });
    const put = sent.at(-1)!;
    expect(put).toMatchObject({ method: 'PUT', url: `${CAL}ev1.ics`, headers: { 'If-Match': '"e1"' } });
    const body = put.body!.replace(/\r\n /g, '');
    for (const keep of [
      'URL:https://praxis.example/termin',
      'ATTENDEE:mailto:nutzer1@example.com',
      'BEGIN:VALARM',
      'DESCRIPTION:Erinnerung',
      'TRIGGER:-PT30M',
      'SEQUENCE:3',
    ])
      expect(body).toContain(keep);
    expect(body).toContain('DTSTART:20261204T130000Z');
    expect(body).not.toContain('TZID=Europe/Berlin:20261204T100000');
    expect(body.match(/^DESCRIPTION:Versichertenkarte\\nmitbringen$/gm)).toHaveLength(1);
    expect(body.match(/^DTSTART/gm)).toHaveLength(1);
    // Notiz geleert ⇒ nur die Notiz des Termins verschwindet, nicht die der Erinnerung
    await caldav.update(acc(), CAL, e!, {
      title: 'Zahnarzt',
      start: '2026-12-04T13:00:00.000Z',
      end: '2026-12-04T14:00:00.000Z',
      allDay: false,
      notes: '',
      repeat: 'none',
      repeatUntil: null,
    });
    const cleared = sent.at(-1)!.body!;
    expect(cleared).not.toContain('Versichertenkarte');
    expect(cleared).toContain('DESCRIPTION:Erinnerung');
  });

  it('mit Schlüssel gegen Doppelanlage: gleiche Datei, zweites Anlegen (412) gilt als erledigt', async () => {
    const ev = {
      title: 'Neu',
      start: '2026-12-04T09:00:00Z',
      end: '2026-12-04T10:00:00Z',
      allDay: false,
      repeat: 'none' as const,
      repeatUntil: null,
    };
    await caldav.create(acc(), CAL, ev, 'formular-1234567890ab');
    let once = true;
    override = () => (once ? ((once = false), { status: 412, body: '' }) : undefined);
    await caldav.create(acc(), CAL, ev, 'formular-1234567890ab');
    expect(sent[1]!.url).toBe(sent[0]!.url);
    expect(sent[2]).toMatchObject({ method: 'PUT', url: sent[0]!.url }); // ohne Bedingung: auf den Stand des Formulars bringen
    expect(sent[2]!.headers['If-None-Match']).toBeUndefined();
  });

  it('Passwort nur an die eigene Domain (iCloud-Unterserver ja, fremde nein)', () => {
    expect(sameSite(new URL('https://p42-caldav.icloud.com/x'), 'https://caldav.icloud.com')).toBe(true);
    expect(sameSite(new URL('https://caldav.icloud.com.evil.example/x'), 'https://caldav.icloud.com')).toBe(false);
    expect(sameSite(new URL('https://evil.example/x'), 'https://cloud.example.org')).toBe(false);
    expect(sameSite(new URL('https://dav.example.org/x'), 'https://example.org')).toBe(true);
    // Nachbarn derselben Elterndomain nicht (vorher: alle *.example.org)
    expect(sameSite(new URL('https://mail.example.org/x'), 'https://cloud.example.org')).toBe(false);
    expect(sameSite(new URL('https://p1.cloud.example.org/x'), 'https://cloud.example.org')).toBe(true);
    expect(sameSite(new URL('https://www.icloud.com/x'), 'https://caldav.icloud.com')).toBe(true);
    expect(sameSite(new URL('https://evilicloud.com/x'), 'https://caldav.icloud.com')).toBe(false);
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

  it('löscht nie den ganzen Kalender: Verweis auf den Kalender selbst oder Unterordner wird abgelehnt', async () => {
    for (const href of [
      '',
      '.',
      '?x',
      '#x',
      'x.ics?y',
      CAL,
      CAL.slice(0, -1),
      `${CAL}?x`,
      `${CAL}sub/x.ics`,
      `${CAL}../other/x.ics`,
      `${CAL}%2F`,
    ]) {
      const t = { id: 'x', href, recurring: false, start: '', allDay: false };
      await expect(caldav.remove(acc(), CAL, t, 'one')).rejects.toThrow(/Ungültiger/);
    }
    // ganz ohne Verweis: kein Geistertermin „<Kalender>/undefined“
    await expect(
      caldav.update(
        acc(),
        CAL,
        { id: 'x', recurring: false, start: '', allDay: false },
        { title: 'x', start: '2026-12-04T09:00:00Z', end: '2026-12-04T10:00:00Z', allDay: false, repeat: 'none', repeatUntil: null },
      ),
    ).rejects.toThrow(/Ungültiger/);
    expect(sent).toHaveLength(0);
  });

  it('Serie: einzelnes Vorkommen löschen = Ausnahme eintragen (mit Version), ganze Serie = löschen', async () => {
    const SERIES = ICS.replace('SUMMARY:Elternabend', 'SUMMARY:Training\r\nRRULE:FREQ=WEEKLY');
    override = (_u, o) => (o.method === 'GET' ? { status: 200, body: SERIES, etag: '"s1"' } : undefined);
    const t = {
      id: 'ev1@2026-12-04T09:00:00.000Z',
      href: `${CAL}ev1.ics`,
      etag: '"s1"',
      recurring: true,
      start: '2026-12-04T09:00:00.000Z',
      allDay: false,
    };
    await caldav.remove(acc(), CAL, t, 'one');
    expect(sent.map((x) => x.method)).toEqual(['GET', 'PUT']);
    expect(sent[1]!.body).toMatch(/EXDATE/);
    expect(sent[1]!.headers['If-Match']).toBe('"s1"');
    sent.length = 0;
    await caldav.remove(acc(), CAL, { ...t, etag: undefined }, 'series');
    expect(sent).toMatchObject([{ method: 'DELETE', headers: {} }]);
    await caldav.remove(acc(), CAL, { ...t, recurring: false }, 'one');
    expect(sent[1]).toMatchObject({ method: 'DELETE', headers: { 'If-Match': '"s1"' } });
  });

  it('Serien aus iCloud werden nicht hier geändert; Anlegen klappt auch ohne „/“ am Ende', async () => {
    const ev = {
      title: 'X',
      start: '2026-12-04T09:00:00Z',
      end: '2026-12-04T10:00:00Z',
      allDay: false,
      repeat: 'none' as const,
      repeatUntil: null,
    };
    await expect(
      caldav.update(acc(), CAL, { id: 'a', href: `${CAL}a.ics`, recurring: true, start: '', allDay: false }, ev),
    ).rejects.toThrow(/Kalender-App/);
    await caldav.update(acc(), CAL, { id: 'a', href: `${CAL}a.ics`, recurring: false, start: '', allDay: false }, ev);
    expect(sent.at(-1)!.headers['If-Match']).toBeUndefined(); // ohne Version: ohne Bedingung
    await caldav.create(acc(), CAL.slice(0, -1), ev);
    expect(sent.at(-1)!.url.startsWith(CAL)).toBe(true);
  });

  it('liest Serien als einzelne Vorkommen mit Serien-Kennung', async () => {
    const SERIES = ICS.replace('SUMMARY:Elternabend', 'SUMMARY:Training\r\nRRULE:FREQ=DAILY;COUNT=3');
    override = (_u, o) =>
      o.method === 'REPORT'
        ? {
            status: 207,
            body: ms(
              `<d:response><d:href>/123/calendars/home/s.ics</d:href><d:propstat><d:prop><c:calendar-data>${SERIES}</c:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response><d:response><d:href>/leer.ics</d:href><d:propstat><d:prop><c:calendar-data></c:calendar-data></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`,
            ),
          }
        : undefined;
    const list = await caldav.list(acc(), CAL, new Date('2026-12-01'), new Date('2026-12-10'));
    expect(list).toHaveLength(3);
    expect(list[0]).toMatchObject({ seriesId: 'ev1', recurring: true, etag: undefined });
    expect(list[0]!.id).toMatch(/^ev1@/);
  });

  it('Antwort ohne Terminliste (z. B. Wartungsseite mit 200) ist ein Fehler, nicht „keine Termine“', async () => {
    override = (_u, o) => (o.method === 'REPORT' ? { status: 200, body: '<html><body>Wartung</body></html>' } : undefined);
    await expect(caldav.list(acc(), CAL, new Date('2026-12-01'), new Date('2026-12-10'))).rejects.toThrow(/keine Terminliste/);
    override = (_u, o) => (o.method === 'REPORT' ? { status: 207, body: ms('') } : undefined);
    expect(await caldav.list(acc(), CAL, new Date('2026-12-01'), new Date('2026-12-10'))).toEqual([]); // echte leere Liste bleibt leer
  });

  it('Kalender-Liste: nur lesbare Kalender nicht beschreibbar, Name fehlt ⇒ „Kalender“, ohne Konto klare Meldung', async () => {
    override = (u, o) =>
      o.method === 'PROPFIND' && u.pathname === '/123/calendars/'
        ? {
            status: 207,
            body: ms(
              '<d:response><d:href>/123/calendars/ro/</d:href><d:propstat><d:prop><d:resourcetype><c:calendar/></d:resourcetype><d:current-user-privilege-set><d:privilege><d:read/></d:privilege></d:current-user-privilege-set></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>',
            ),
          }
        : undefined;
    const [ro] = await caldav.calendars(acc());
    expect(ro).toMatchObject({ name: 'Kalender', writable: false, enabled: false });
    override = (_u, o) => (o.method === 'PROPFIND' ? { status: 207, body: ms('<d:response><d:href>/</d:href></d:response>') } : undefined);
    await expect(caldav.calendars(acc())).rejects.toThrow(/nicht gefunden/);
  });

  it('verständliche Fehler: geändert (412), Serverfehler, kein https, endlose Weiterleitung', async () => {
    const ev = {
      title: 'X',
      start: '2026-12-04T09:00:00Z',
      end: '2026-12-04T10:00:00Z',
      allDay: false,
      repeat: 'none' as const,
      repeatUntil: null,
    };
    override = () => ({ status: 412, body: '' });
    await expect(caldav.create(acc(), CAL, ev)).rejects.toThrow(/woanders geändert/);
    override = () => ({ status: 503, body: '' });
    await expect(caldav.create(acc(), CAL, ev)).rejects.toThrow(/HTTP 503/);
    override = null;
    await expect(caldav.create(acc(), 'http://p42-caldav.icloud.com/123/calendars/home/', ev)).rejects.toThrow(/Nur https/);
    redirectTo = 'https://p43-caldav.icloud.com/kreis';
    await expect(caldav.create(acc(), CAL, ev)).rejects.toThrow(/Zu viele Weiterleitungen/);
  });

  it('ohne gespeichertes Passwort: Anmeldung schlägt sauber fehl', async () => {
    const a = acc();
    a.secret = {};
    await expect(caldav.calendars(a)).rejects.toThrow(/App-Passwort/);
  });
});
