// API: Termine in verbundenen Online-Kalendern anlegen, aendern, loeschen – nur Eltern.
import { Hono } from 'hono';
import type { RemoteRef } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { parseEvent } from '../events.ts';
import { createRemote, removeRemote, updateRemote } from '../sync/service.ts';
import { fail } from './sync.ts';
import { bad, body, manage, str } from './util.ts';

/** Termine direkt in Google/Outlook/iCloud anlegen, aendern, loeschen. */
export const syncEventRoutes = new Hono<Env>();

// ---------- Termine schreiben: nur Eltern (das Wand-Display darf Online-Kalender nicht aendern) ----------

const asRef = (v: unknown): RemoteRef | null => {
  const r = v as Partial<RemoteRef> | null;
  return r && typeof r.accountId === 'string' && typeof r.calendarId === 'string' && typeof r.eventId === 'string'
    ? { accountId: r.accountId, calendarId: r.calendarId, eventId: r.eventId, seriesId: r.seriesId, href: r.href, etag: r.etag, recurring: Boolean(r.recurring) }
    : null;
};

syncEventRoutes.post('/sync/events', manage, async (c) => {
  const b = await body(c);
  const r = parseEvent(b);
  if (!r.ok) return bad(c, r.error);
  try { await createRemote({ accountId: String(b.accountId), calendarId: String(b.calendarId) }, r.v); } catch (e) { return fail(c, e); }
  return c.json({ ok: true }, 201);
});

syncEventRoutes.patch('/sync/events', manage, async (c) => {
  const b = await body(c);
  const ref = asRef(b.ref);
  if (!ref) return bad(c, 'Verweis fehlt');
  const r = parseEvent({ ...b, repeat: 'none' });
  if (!r.ok) return bad(c, r.error);
  try { await updateRemote(ref, r.v); } catch (e) { return fail(c, e); }
  return c.json({ ok: true });
});

syncEventRoutes.post('/sync/events/delete', manage, async (c) => {
  const b = await body(c);
  const ref = asRef(b.ref);
  if (!ref) return bad(c, 'Verweis fehlt');
  try { await removeRemote(ref, b.scope === 'series' ? 'series' : 'one', { start: str(b.start, 40), allDay: Boolean(b.allDay) }); } catch (e) { return fail(c, e); }
  return c.json({ ok: true });
});
