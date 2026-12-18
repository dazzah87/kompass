// Google Calendar API v3
import { TZ } from '../config.ts';
import { FEED_TRUNCATED } from '../ical.ts';
import { accessToken, api, SyncError, withProblem, writeKey, type Adapter, type EventWrite, type RemoteEvent } from './adapter.ts';
import { NOTES_MAX } from '../events.ts';
import { cleanText } from '../../shared/text.ts';
import { toRRule } from './rrule.ts';

const BASE = 'https://www.googleapis.com/calendar/v3';
const enc = encodeURIComponent;

interface GTime {
  date?: string;
  dateTime?: string;
}
interface GReminder {
  method?: string;
  minutes?: number;
}
interface GEvent {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  description?: string;
  start: GTime;
  end: GTime;
  recurringEventId?: string;
  recurrence?: string[];
  reminders?: { useDefault?: boolean; overrides?: GReminder[] };
}

/** Erinnerungen eines Termins in Minuten vor Beginn (Handy-Hinweis und E-Mail gleich, doppelte zusammengefasst).
 *  „useDefault“ = Standard des Kalenders (`defaultReminders` der Liste) – gilt laut Google nur für Termine mit Uhrzeit;
 *  die Ganztags-Standards gibt die API nicht heraus. https://developers.google.com/workspace/calendar/api/concepts/reminders */
export function googleReminders(e: Pick<GEvent, 'reminders' | 'start'>, defaults: GReminder[] = []): number[] {
  const raw = e.reminders?.useDefault ? (e.start.date ? [] : defaults) : e.reminders?.overrides;
  const list = Array.isArray(raw) ? raw : []; // unerwartete Antwort: lieber keine Erinnerung als ein abgebrochener Abruf
  const mins = list.map((r) => r.minutes).filter((m): m is number => typeof m === 'number' && Number.isInteger(m) && m >= 0 && m <= 40320);
  return [...new Set(mins)].sort((a, b) => a - b);
}

const time = (iso: string, allDay: boolean): GTime & { timeZone?: string } =>
  allDay ? { date: iso.slice(0, 10) } : { dateTime: iso, timeZone: TZ };

/** Notiz im Formular = Beschreibung bei Google, oder deren auf NOTES_MAX gekürzter Anfang? Beide so bereinigt, wie Kompass
 *  Notizen speichert (\r\n ⇒ \n, ohne Steuerzeichen) – sonst gälte eine lange Einladung mit Windows-Zeilenumbrüchen als
 *  geändert, und Verschieben ersetzte sie bei Google durch die gekürzte Fassung. */
export function notesUnchanged(notes: string | null | undefined, description: string | undefined): boolean {
  const n = cleanText(notes, Infinity, true),
    d = cleanText(description, Infinity, true);
  return n === d || (d.length > NOTES_MAX && n.length >= NOTES_MAX - 10 && d.startsWith(n));
}

export function toGoogle(ev: EventWrite, withRecurrence: boolean) {
  const rrule = toRRule(ev.repeat, ev.repeatUntil, ev.allDay);
  return {
    // Leere Felder als '' senden: PATCH lässt fehlende Felder stehen – sonst ließe sich ein Ort nie löschen
    summary: ev.title,
    location: ev.location ?? '',
    description: ev.notes ?? '',
    start: time(ev.start, ev.allDay),
    end: time(ev.end, ev.allDay),
    ...(withRecurrence && rrule ? { recurrence: [`RRULE:${rrule}`] } : {}),
  };
}

export function fromGoogle(e: GEvent, defaults?: GReminder[]): RemoteEvent | null {
  if (e.status === 'cancelled' || !(e.start.date || e.start.dateTime)) return null;
  const allDay = Boolean(e.start.date);
  const reminders = googleReminders(e, defaults);
  return {
    id: e.id,
    seriesId: e.recurringEventId,
    recurring: Boolean(e.recurringEventId),
    title: e.summary || '(ohne Titel)',
    allDay,
    location: e.location,
    notes: e.description,
    start: allDay ? e.start.date! : new Date(e.start.dateTime!).toISOString(),
    end: allDay ? e.end.date! : new Date(e.end.dateTime!).toISOString(),
    ...(reminders.length ? { reminders } : {}),
  };
}

export const google: Adapter = {
  async calendars(acc) {
    const r = await api<{ items: { id: string; summary: string; accessRole: string; primary?: boolean }[] }>(
      `${BASE}/users/me/calendarList`,
      accessToken(acc),
    );
    return r.items.map((c) => {
      const writable = c.accessRole === 'owner' || c.accessRole === 'writer';
      return { id: c.id, name: c.primary ? 'Hauptkalender' : c.summary, writable, enabled: Boolean(c.primary) || c.accessRole === 'owner' };
    });
  },

  async list(acc, cal, from, to) {
    const out: RemoteEvent[] = [];
    let page: string | undefined;
    for (let i = 0; i < 5; i++) {
      const q = new URLSearchParams({
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
        singleEvents: 'true',
        maxResults: '2500',
        ...(page ? { pageToken: page } : {}),
      });
      const r = await api<{ items: GEvent[]; nextPageToken?: string; defaultReminders?: GReminder[] }>(
        `${BASE}/calendars/${enc(cal)}/events?${q}`,
        accessToken(acc),
      );
      out.push(...r.items.map((e) => fromGoogle(e, r.defaultReminders)).filter((e): e is RemoteEvent => e !== null));
      page = r.nextPageToken;
      if (!page) break;
    }
    // Nach 5 Seiten noch mehr da: nicht still abschneiden, sondern am Konto melden
    return withProblem(out, page ? FEED_TRUNCATED : null);
  },

  // Eigene Termin-ID aus dem Schlüssel: ein zweites Anlegen mit derselben ID lehnt Google mit 409 ab – der Termin
  // steht dann schon da (https://developers.google.com/calendar/v3/reference/events/insert, Feld „id“)
  async create(acc, cal, ev, writeId) {
    const id = writeId ? writeKey(writeId) : undefined;
    try {
      await api(`${BASE}/calendars/${enc(cal)}/events`, accessToken(acc), { method: 'POST', body: { ...toGoogle(ev, true), id } });
    } catch (e) {
      if (!(id && e instanceof SyncError && e.status === 409)) throw e;
      // steht schon da (erster Versuch kam an) – auf den Stand dieses Formulars bringen, falls inzwischen geändert
      await api(`${BASE}/calendars/${enc(cal)}/events/${enc(id)}`, accessToken(acc), { method: 'PATCH', body: toGoogle(ev, true) });
    }
  },

  async update(acc, cal, t, ev) {
    const url = `${BASE}/calendars/${enc(cal)}/events/${enc(t.id)}`;
    // Lange Beschreibung (Einladung, Meet-Block) kommt nur gekürzt im Formular an: unverändert ⇒ nicht mitschicken,
    // sonst ersetzte schon das Verschieben den vollen Text bei Google durch die gekürzte Fassung (wie bei Outlook)
    const cur = await api<{ description?: string }>(`${url}?fields=description`, accessToken(acc));
    const { description, ...rest } = toGoogle(ev, false);
    await api(url, accessToken(acc), {
      method: 'PATCH',
      body: notesUnchanged(ev.notes, cur.description) ? rest : { ...rest, description },
    });
  },

  async remove(acc, cal, t, scope) {
    // Ein Vorkommen loeschen = diese Instanz absagen; ganze Serie = Haupttermin loeschen
    const id = scope === 'series' && t.seriesId ? t.seriesId : t.id;
    try {
      await api(`${BASE}/calendars/${enc(cal)}/events/${enc(id)}`, accessToken(acc), { method: 'DELETE' });
    } catch (e) {
      if (!(e instanceof SyncError && e.status === 410)) throw e; // schon gelöscht (z. B. zweites Antippen) = erledigt
    }
  },
};
