// API: Termine in verbundenen Online-Kalendern anlegen, aendern, loeschen – nur Eltern.
import { Hono } from 'hono';
import type { EventInput, RemoteRef, WriteTarget } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { parseEvent } from '../events.ts';
import { createRemote, removeRemote, updateRemote } from '../sync/write.ts';
import { accountPeople } from '../sync/toEvent.ts';
import { withPeople } from '../../shared/eventPeople.ts';
import { getDb, save } from '../store.ts';
import { fail } from './sync.ts';
import { f, json, whole } from '../validate.ts';
import { bad, manage, ok, str, wallPin } from './util.ts';
import { calendarMembers } from '../../shared/calendarMembers.ts';

/** Termine direkt in Google/Outlook/iCloud anlegen, aendern, loeschen. */

// ---------- Termine schreiben: nur Eltern (das Wand-Display darf Online-Kalender nicht aendern) ----------

// Kennungen vom Gerät landen in Adressen und im iCal-Text (UID): nur kurze Zeichenfolgen ohne Steuerzeichen/Zeilenumbruch
// eslint-disable-next-line no-control-regex
const SAFE_ID = /^[^\u0000-\u001f\u007f]{1,1024}$/;
// „.“ und „..“ wären in der Adresse ein Schritt nach oben (…/events/.. = der ganze Kalender)
const id = (v: unknown): v is string => typeof v === 'string' && SAFE_ID.test(v) && !/^\.{1,2}$/.test(v);
const optId = (v: unknown): v is string | undefined => v === undefined || v === null || id(v);

const asRef = (v: unknown): RemoteRef | null => {
  const r = v as Partial<RemoteRef> | null;
  return r && id(r.accountId) && id(r.calendarId) && id(r.eventId) && optId(r.seriesId) && optId(r.href) && optId(r.etag)
    ? {
        accountId: r.accountId,
        calendarId: r.calendarId,
        eventId: r.eventId,
        seriesId: r.seriesId ?? undefined,
        href: r.href ?? undefined,
        etag: r.etag ?? undefined,
        recurring: Boolean(r.recurring),
      }
    : null;
};

/** Termin in einem Online-Kalender: Ziel (Konto + Kalender) bzw. Verweis auf den vorhandenen Termin */
/** `writeId`: Schlüssel des Formulars gegen Doppelanlage (erneutes Speichern nach Zeitüberschreitung) */
type NewRemote = EventInput & WriteTarget & { writeId?: string };
const WRITE_ID = /^[a-z0-9-]{16,64}$/i;
type ChangeRemote = EventInput & { ref: RemoteRef };

export const syncEventRoutes = new Hono<Env>()
  // Ausführliche Prüfung des Termins: parseEvent (server/events.ts)
  .post('/sync/events', manage, whole<NewRemote>(), async (c) => {
    const b = c.req.valid('json');
    const r = parseEvent(b);
    if (!r.ok) return bad(c, r.error);
    const writeId = typeof b.writeId === 'string' && WRITE_ID.test(b.writeId) ? b.writeId : undefined;
    try {
      await createRemote({ accountId: String(b.accountId), calendarId: String(b.calendarId) }, r.v, writeId);
    } catch (e) {
      return fail(c, e);
    }
    return c.json({ ok: true as const }, 201);
  })
  .patch('/sync/events', manage, whole<ChangeRemote>(), async (c) => {
    const b = c.req.valid('json');
    const ref = asRef(b.ref);
    if (!ref) return bad(c, 'Verweis fehlt');
    const r = parseEvent({ ...b, repeat: 'none' });
    if (!r.ok) return bad(c, r.error);
    try {
      await updateRemote(ref, r.v);
    } catch (e) {
      return fail(c, e);
    }
    return ok(c);
  })
  // „Für wen?“ nur in Kompass: ändert nichts im Online-Kalender. id = Feld `id` aus `GET /events`
  // (Konto:Termin bzw. Kalender-Link:UID:Beginn). Wie eigene Termine: Wand-iPad nur mit Eltern-PIN.
  // series = Feld `series` aus `GET /events`, scope 'series' = für alle Termine der Serie (sonst nur dieser Termin)
  .put(
    '/sync/events/people',
    wallPin,
    json({ id: f.string(), memberIds: f.strings(), end: f.string(), series: f.string(), scope: f.oneOf(['one', 'series']) }),
    (c) => {
      const b = c.req.valid('json');
      const db = getDb();
      // Kennung beginnt mit Konto bzw. Kalender-Link (wie in GET /events); kurz halten, genau vergleichen
      const cut = typeof b.id === 'string' && b.id.length <= 300 && id(b.id) ? b.id.indexOf(':') : -1;
      const owner = cut > 0 && cut < b.id!.length - 1 ? b.id!.slice(0, cut) : '';
      const acc = db.accounts.find((a) => a.id === owner);
      // Kalender-Link: Kennung Link:UID:Beginn (server/ical.ts) – nur eingeschaltete Links
      const feed = /:\d+$/.test(b.id ?? '') ? db.calendars.find((k) => k.id === owner && k.enabled && k.provider !== 'demo') : undefined;
      const fallback = acc ? accountPeople(acc) : feed ? calendarMembers(feed) : null;
      if (!fallback) return bad(c, 'Termin nicht gefunden');
      // Serie gehört zum selben Konto/Link: Konto ⇒ Konto:~Serie, Link ⇒ Link:UID (die Termin-Kennung beginnt damit)
      const series = b.series;
      if (
        series !== undefined &&
        !(
          id(series) &&
          series.length <= 300 &&
          (acc
            ? series.startsWith(`${owner}:~`) && series.length > owner.length + 2
            : b.id!.startsWith(`${series}:`) && series.length > owner.length + 1)
        )
      ) {
        return bad(c, 'Serie ungültig');
      }
      if (b.scope === 'series' && !series) return bad(c, 'Serie fehlt');
      if (!b.memberIds || b.memberIds.length > db.members.length) return bad(c, 'Personen ungültig');
      if (b.memberIds.some((m) => !db.members.some((x) => x.id === m))) return bad(c, 'Unbekannte Person');
      const end = str(b.end, 40);
      // Ende nur im Abgleich-Zeitraum: ein Ende weit in der Zukunft würde nie aufgeräumt und echte Einträge verdrängen
      const t = Date.parse(end);
      if (Number.isNaN(t) || Math.abs(t - Date.now()) > 2 * 365 * 86_400_000) return bad(c, 'Ende ungültig');
      db.eventPeople = withPeople(db.eventPeople, { id: b.id!, series, scope: b.scope }, b.memberIds, end, fallback, new Date());
      save('events');
      return ok(c);
    },
  )
  .post(
    '/sync/events/delete',
    manage,
    json({ ref: f.nested<RemoteRef>(), scope: f.oneOf(['one', 'series']), start: f.string(), allDay: f.boolean() }),
    async (c) => {
      const b = c.req.valid('json');
      const ref = asRef(b.ref);
      if (!ref) return bad(c, 'Verweis fehlt');
      try {
        await removeRemote(ref, b.scope === 'series' ? 'series' : 'one', { start: str(b.start, 40), allDay: Boolean(b.allDay) });
      } catch (e) {
        return fail(c, e);
      }
      return ok(c);
    },
  );
