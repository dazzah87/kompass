// Microsoft Graph (Outlook.com, Hotmail, Microsoft 365)
import { TZ } from '../config.ts';
import { FEED_TRUNCATED } from '../ical.ts';
import { accessToken, api, SyncError, withProblem, type Adapter, type EventWrite, type RemoteEvent } from './adapter.ts';
import { wallTime } from './icsZone.ts';

const BASE = 'https://graph.microsoft.com/v1.0';
const enc = encodeURIComponent;
const DAY = 86400_000;

/** Graph erwartet Windows-Zeitzonennamen; fuer unbekannte Zonen weichen wir auf UTC aus. */
const WINDOWS_TZ: Record<string, string> = {
  'Europe/Berlin': 'W. Europe Standard Time',
  'Europe/Vienna': 'W. Europe Standard Time',
  'Europe/Zurich': 'W. Europe Standard Time',
  'Europe/Amsterdam': 'W. Europe Standard Time',
  'Europe/Rome': 'W. Europe Standard Time',
  'Europe/Stockholm': 'W. Europe Standard Time',
  'Europe/Oslo': 'W. Europe Standard Time',
  'Europe/Luxembourg': 'W. Europe Standard Time',
  'Europe/Paris': 'Romance Standard Time',
  'Europe/Brussels': 'Romance Standard Time',
  'Europe/Madrid': 'Romance Standard Time',
  'Europe/Copenhagen': 'Romance Standard Time',
  'Europe/London': 'GMT Standard Time',
  'Europe/Lisbon': 'GMT Standard Time',
  UTC: 'UTC',
};
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

interface GraphEvent {
  id: string;
  subject?: string;
  isAllDay: boolean;
  isCancelled?: boolean;
  seriesMasterId?: string;
  type?: string;
  start: { dateTime: string };
  end: { dateTime: string };
  location?: { displayName?: string };
  bodyPreview?: string;
}

/** Ganztaegige Termine liefert Graph um Mitternacht (je nach Zone +-Stunden) – auf den naechsten Tag runden */
const allDayKey = (utc: string) => new Date(Math.round(Date.parse(`${utc}Z`) / DAY) * DAY).toISOString().slice(0, 10);

export function fromGraph(e: GraphEvent): RemoteEvent | null {
  if (e.isCancelled) return null;
  const recurring = e.type === 'occurrence' || e.type === 'exception';
  return {
    id: e.id,
    seriesId: e.seriesMasterId,
    recurring,
    title: e.subject || '(ohne Titel)',
    allDay: e.isAllDay,
    location: e.location?.displayName || undefined,
    notes: e.bodyPreview || undefined,
    start: e.isAllDay ? allDayKey(e.start.dateTime) : new Date(`${e.start.dateTime.replace(/Z$/, '')}Z`).toISOString(),
    end: e.isAllDay ? allDayKey(e.end.dateTime) : new Date(`${e.end.dateTime.replace(/Z$/, '')}Z`).toISOString(),
  };
}

export function toGraph(ev: EventWrite, withRecurrence: boolean) {
  const win = WINDOWS_TZ[TZ];
  const at = (v: string) =>
    ev.allDay
      ? { dateTime: `${v}T00:00:00`, timeZone: win ?? 'UTC' }
      : win
        ? { dateTime: wallTime(v, TZ).replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/, '$1-$2-$3T$4:$5:$6'), timeZone: win }
        : { dateTime: v.replace(/Z$/, ''), timeZone: 'UTC' };
  const start = new Date(ev.allDay ? `${ev.start}T12:00:00` : ev.start);
  const startKey = ev.allDay ? ev.start : wallTime(ev.start, TZ).replace(/(\d{4})(\d{2})(\d{2}).*/, '$1-$2-$3');
  const pattern = {
    daily: { type: 'daily', interval: 1 },
    weekly: { type: 'weekly', interval: 1, daysOfWeek: [WEEKDAYS[start.getDay()]] },
    biweekly: { type: 'weekly', interval: 2, daysOfWeek: [WEEKDAYS[start.getDay()]] },
    monthly: { type: 'absoluteMonthly', interval: 1, dayOfMonth: start.getDate() },
    yearly: { type: 'absoluteYearly', interval: 1, dayOfMonth: start.getDate(), month: start.getMonth() + 1 },
  } as const;
  return {
    subject: ev.title,
    isAllDay: ev.allDay,
    start: at(ev.start),
    end: at(ev.end),
    location: { displayName: ev.location ?? '' },
    body: { contentType: 'text', content: ev.notes ?? '' },
    ...(withRecurrence && ev.repeat !== 'none'
      ? {
          recurrence: {
            pattern: pattern[ev.repeat],
            range: ev.repeatUntil
              ? { type: 'endDate', startDate: startKey, endDate: ev.repeatUntil }
              : { type: 'noEnd', startDate: startKey },
          },
        }
      : {}),
  };
}

export const microsoft: Adapter = {
  async calendars(acc) {
    try {
      const r = await api<{ value: { id: string; name: string; canEdit: boolean; isDefaultCalendar?: boolean }[] }>(
        `${BASE}/me/calendars?$select=id,name,canEdit,isDefaultCalendar`,
        accessToken(acc),
      );
      return r.value.map((c) => ({
        id: c.id,
        name: c.isDefaultCalendar ? 'Hauptkalender' : c.name,
        writable: c.canEdit,
        enabled: Boolean(c.isDefaultCalendar) || c.canEdit,
      }));
    } catch (e) {
      // Bei manchen privaten Konten verweigert Microsoft die Kalenderliste (403/404) -> Standardkalender verwenden.
      // Andere Fehler (Störung, 429, Zeitüberschreitung) weiterreichen: sonst ersetzt „Neu laden“ die Liste
      // stillschweigend durch den Hauptkalender und die übrigen Kalender samt Auswahl wären weg.
      if (!(e instanceof SyncError) || (e.status !== 403 && e.status !== 404)) throw e;
      const c = await api<{ id: string }>(`${BASE}/me/calendar?$select=id`, accessToken(acc));
      return [{ id: c.id, name: 'Hauptkalender', writable: true, enabled: true }];
    }
  },

  async list(acc, cal, from, to) {
    const out: RemoteEvent[] = [];
    let url: string | undefined =
      `${BASE}/me/calendars/${enc(cal)}/calendarView?` +
      new URLSearchParams({
        startDateTime: from.toISOString(),
        endDateTime: to.toISOString(),
        $top: '200',
        $select: 'id,subject,isAllDay,isCancelled,seriesMasterId,type,start,end,location,bodyPreview',
      });
    for (let i = 0; url && i < 10; i++) {
      const r: { value: GraphEvent[]; '@odata.nextLink'?: string } = await api(url, accessToken(acc), {
        headers: { Prefer: 'outlook.timezone="UTC"' },
      });
      out.push(...r.value.map(fromGraph).filter((e): e is RemoteEvent => e !== null));
      // Nächste Seite nur bei Microsoft holen – sonst ginge der Zugangsschlüssel an eine fremde Adresse
      const next = r['@odata.nextLink'];
      if (next && !next.startsWith(`${BASE}/`)) throw new SyncError('Unerwartete Folgeseite von Microsoft', 502);
      url = next;
    }
    // Nach 10 Seiten noch mehr da: nicht still abschneiden, sondern am Konto melden
    return withProblem(out, url ? FEED_TRUNCATED : null);
  },

  // transactionId: Outlook legt bei wiederholtem Senden desselben Schlüssels keinen zweiten Termin an
  // (https://learn.microsoft.com/en-us/graph/api/calendar-post-events, Eigenschaft „transactionId“)
  async create(acc, cal, ev, writeId) {
    const body = writeId ? { ...toGraph(ev, true), transactionId: writeId } : toGraph(ev, true);
    await api(`${BASE}/me/calendars/${enc(cal)}/events`, accessToken(acc), { method: 'POST', body });
  },

  async update(acc, _cal, t, ev) {
    // Kompass kennt nur die Vorschau (bodyPreview, max. 255 Zeichen, nur Text). Notiz unverändert ⇒ Inhalt nicht
    // mitschicken – sonst ersetzt Verschieben eine lange Einladung (Teams-Link, Formatierung) durch die gekürzte Vorschau.
    const cur = await api<{ bodyPreview?: string }>(`${BASE}/me/events/${enc(t.id)}?$select=bodyPreview`, accessToken(acc));
    const { body, ...rest } = toGraph(ev, false);
    const same = (ev.notes ?? '').trim() === (cur.bodyPreview ?? '').trim();
    await api(`${BASE}/me/events/${enc(t.id)}`, accessToken(acc), { method: 'PATCH', body: same ? rest : { ...rest, body } });
  },

  async remove(acc, _cal, t, scope) {
    const id = scope === 'series' && t.seriesId ? t.seriesId : t.id;
    try {
      await api(`${BASE}/me/events/${enc(id)}`, accessToken(acc), { method: 'DELETE' });
    } catch (e) {
      if (!(e instanceof SyncError && e.status === 404)) throw e; // schon gelöscht (z. B. zweites Antippen) = erledigt
    }
  },
};
