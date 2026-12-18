// CalDAV (iCloud, Nextcloud, Fastmail, …) mit Benutzername + (App-)Passwort.
import { randomUUID } from 'node:crypto';
import type { SyncAccountPrivate, SyncCalendar } from '../../shared/types.ts';
import { eventsFromIcsChecked } from '../ical.ts';
import { request, type RawResponse } from '../net.ts';
import { TZ } from '../config.ts';
import { SyncError, withProblem, writeKey, type Adapter, type RemoteEvent, type RemoteHandle } from './adapter.ts';
import { addExdate, buildIcs, icsNotes, patchIcs } from './ics.ts';
import { decode, first, has, responses } from './xml.ts';

export const ICLOUD_URL = 'https://caldav.icloud.com';

const auth = (acc: SyncAccountPrivate) => `Basic ${Buffer.from(`${acc.email}:${acc.secret.password ?? ''}`).toString('base64')}`;

/**
 * Darf das Passwort an diese Adresse? Nur an den eingetragenen Server und dessen Unteradressen; bei iCloud auch an
 * andere icloud.com-Server (caldav.icloud.com -> p42-caldav.icloud.com). Nachbarn derselben Elterndomain
 * (cloud.example.org -> mail.example.org) bekommen es nicht – auch nicht per Weiterleitung.
 */
export function sameSite(url: URL, serverUrl: string): boolean {
  const host = new URL(serverUrl).hostname;
  const under = (h: string, parent: string) => h === parent || h.endsWith(`.${parent}`);
  return under(url.hostname, host) || (under(host, 'icloud.com') && under(url.hostname, 'icloud.com'));
}

/** DAV-Anfrage mit Weiterleitungen (nur https, nur eigene Domain) und verstaendlichen Fehlern */
async function dav(
  acc: SyncAccountPrivate,
  url: string,
  method: string,
  body?: string,
  headers: Record<string, string> = {},
): Promise<RawResponse & { url: string }> {
  let u = new URL(url);
  for (let hop = 0; hop < 4; hop++) {
    if (u.protocol !== 'https:') throw new SyncError('Nur https-Server sind erlaubt');
    if (!sameSite(u, acc.serverUrl ?? ICLOUD_URL))
      throw new SyncError('Kalender-Server verweist auf eine fremde Adresse – aus Sicherheitsgründen gestoppt');
    const res = await request(u, {
      method,
      body,
      headers: {
        Authorization: auth(acc),
        'Content-Type': body?.startsWith('BEGIN:') ? 'text/calendar; charset=utf-8' : 'application/xml; charset=utf-8',
        ...headers,
      },
    });
    if (res.location) {
      u = new URL(res.location, u);
      continue;
    }
    if (res.status === 401) throw new SyncError('Benutzername oder App-Passwort falsch', 401, true);
    if (res.status === 412) throw new SyncError('Termin wurde inzwischen woanders geändert – bitte neu laden', 412);
    if (res.status >= 400) throw new SyncError(`Kalender-Server antwortet mit HTTP ${res.status}`, res.status);
    return { ...res, url: u.toString() };
  }
  throw new SyncError('Zu viele Weiterleitungen');
}

const PROPFIND = (props: string) =>
  `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>${props}</d:prop></d:propfind>`;

const abs = (href: string, base: string) => new URL(href, base).toString();

/** Ressource gehoert zu diesem Kalender (Zugangsdaten nie an fremde Adressen) und ist eine Datei darin –
 *  nie der Kalender selbst: DELETE darauf löscht alles. */
function inside(href: string | undefined, calendarUrl: string): string {
  // ohne Verweis zeigte new URL(undefined, …) auf „<Kalender>/undefined“ – PUT legte dort einen Geistertermin an
  if (!href) throw new SyncError('Ungültiger Termin-Verweis');
  const u = abs(href, calendarUrl);
  const base = calendarUrl.endsWith('/') ? calendarUrl : `${calendarUrl}/`;
  const rest = u.startsWith(base) ? u.slice(base.length) : '';
  const parsed = new URL(u);
  // nur ein Dateiname: kein Unterordner, kein ?… oder #… (das träfe wieder den Kalender selbst)
  let name: string;
  try {
    name = decodeURIComponent(rest);
  } catch {
    name = '';
  }
  if (!name || name === '.' || name === '..' || /[/?#\\]/.test(name) || parsed.search || parsed.hash)
    throw new SyncError('Ungültiger Termin-Verweis');
  return u;
}

const stamp = (d: Date) =>
  d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');

export const caldav: Adapter = {
  async calendars(acc) {
    const root = acc.serverUrl ?? ICLOUD_URL;
    const p1 = await dav(acc, root, 'PROPFIND', PROPFIND('<d:current-user-principal/>'), { Depth: '0' });
    const principal = decode(first(first(p1.body, 'current-user-principal') ?? '', 'href') ?? '');
    if (!principal) throw new SyncError('Kalender-Konto nicht gefunden – stimmt die Server-Adresse?');
    const p2 = await dav(acc, abs(principal, p1.url), 'PROPFIND', PROPFIND('<c:calendar-home-set/>'), { Depth: '0' });
    const home = abs(decode(first(first(p2.body, 'calendar-home-set') ?? '', 'href') ?? ''), p2.url);
    const p3 = await dav(
      acc,
      home,
      'PROPFIND',
      PROPFIND('<d:displayname/><d:resourcetype/><c:supported-calendar-component-set/><d:current-user-privilege-set/>'),
      { Depth: '1' },
    );
    return responses(p3.body, ['displayname', 'resourcetype', 'supported-calendar-component-set', 'current-user-privilege-set'])
      .filter((r) => has(r.props.resourcetype, 'calendar'))
      .filter((r) => !r.props['supported-calendar-component-set'] || r.props['supported-calendar-component-set'].includes('VEVENT'))
      .map((r): SyncCalendar => {
        const priv = r.props['current-user-privilege-set'];
        const writable = !priv || has(priv, 'write') || has(priv, 'write-content') || has(priv, 'all');
        return { id: abs(r.href, home), name: decode(r.props.displayname) || 'Kalender', writable, enabled: writable };
      });
  },

  async list(acc, cal, from, to) {
    const body = `<?xml version="1.0"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
<d:prop><d:getetag/><c:calendar-data/></d:prop>
<c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${stamp(from)}" end="${stamp(to)}"/></c:comp-filter></c:comp-filter></c:filter>
</c:calendar-query>`;
    const res = await dav(acc, cal, 'REPORT', body, { Depth: '1' });
    // Wartungsseite o. Ä. mit 200: keine Liste – nicht als „keine Termine“ werten (sonst verschwänden alle still)
    if (!has(res.body, 'multistatus')) throw new SyncError('Kalender-Server liefert keine Terminliste – bitte später erneut versuchen');
    let problem: string | null = null;
    const list = responses(res.body, ['getetag', 'calendar-data']).flatMap((r) => {
      const ics = decode(r.props['calendar-data']);
      if (!ics) return [];
      const recurring = /^RRULE:/m.test(ics);
      const uid = /^UID:(.+)$/m.exec(ics.replace(/\r?\n[ \t]/g, ''))?.[1]?.trim() ?? r.href;
      const read = eventsFromIcsChecked(ics, { id: 'caldav', name: '', memberIds: [] }, from, to);
      problem ??= read.problem;
      return read.events.map((e): RemoteEvent => ({
        id: recurring ? `${uid}@${e.start}` : uid,
        seriesId: recurring ? uid : undefined,
        recurring,
        title: e.title,
        start: e.start,
        end: e.end,
        allDay: e.allDay,
        location: e.location,
        notes: icsNotes(ics),
        href: abs(r.href, cal),
        etag: decode(r.props.getetag) || undefined,
      }));
    });
    return withProblem(list, problem);
  },

  // UID aus dem Schlüssel + „If-None-Match: *“: ein zweites Anlegen trifft dieselbe Datei und wird mit 412 abgelehnt
  async create(acc, cal, ev, writeId) {
    const uid = `${writeId ? writeKey(writeId).slice(0, 32) : randomUUID()}@kompass`;
    const url = new URL(`${uid}.ics`, cal.endsWith('/') ? cal : `${cal}/`).toString();
    try {
      await dav(acc, url, 'PUT', buildIcs(uid, ev, TZ), { 'If-None-Match': '*' });
    } catch (e) {
      if (!(writeId && e instanceof SyncError && e.status === 412)) throw e;
      await dav(acc, url, 'PUT', buildIcs(uid, ev, TZ)); // steht schon da (eigene UID) – auf den Stand dieses Formulars bringen
    }
  },

  async update(acc, cal, t: RemoteHandle, ev) {
    if (t.recurring) throw new SyncError('Serientermine aus iCloud bitte in der Kalender-App ändern');
    const url = inside(t.href, cal);
    // aktuellen Stand holen und nur die geänderten Felder ersetzen – sonst gingen Erinnerungen, Teilnehmer, Links … verloren
    const cur = await dav(acc, url, 'GET');
    const body = patchIcs(cur.body, ev) ?? buildIcs(t.id, ev, TZ);
    const etag = t.etag ?? cur.etag;
    await dav(acc, url, 'PUT', body, etag ? { 'If-Match': etag } : {});
  },

  async remove(acc, cal, t, scope) {
    const url = inside(t.href, cal);
    if (t.recurring && scope === 'one') {
      const cur = await dav(acc, url, 'GET');
      await dav(acc, url, 'PUT', addExdate(cur.body, t.start, t.allDay), cur.etag ? { 'If-Match': cur.etag } : {});
      return;
    }
    try {
      await dav(acc, url, 'DELETE', undefined, t.etag ? { 'If-Match': t.etag } : {});
    } catch (e) {
      if (!(e instanceof SyncError && e.status === 404)) throw e; // schon gelöscht = erledigt
    }
  },
};
