// API: Stundenplaene (lesen alle, aendern nur Eltern).
import { Hono } from 'hono';
import { parseTimetable } from '../../shared/timetable.ts';
import type { Env } from '../auth.ts';
import { getDb, save } from '../store.ts';
import { bad, body, manage, notFound } from './util.ts';

/** Stundenplaene (manuell gepflegt): ansehen alle, bearbeiten Eltern. Einer pro Person. */
export const timetableRoutes = new Hono<Env>();

timetableRoutes.get('/timetables', (c) => c.json(getDb().timetables));

timetableRoutes.put('/timetables/:memberId', manage, async (c) => {
  const memberId = c.req.param('memberId');
  if (!getDb().members.some((m) => m.id === memberId)) return notFound(c);
  const r = parseTimetable(await body(c));
  if (!r.ok) return bad(c, r.error);
  const db = getDb();
  const t = { memberId, ...r.v };
  db.timetables = [...db.timetables.filter((x) => x.memberId !== memberId), t];
  save('timetables');
  return c.json(t);
});

timetableRoutes.delete('/timetables/:memberId', manage, (c) => {
  const db = getDb();
  db.timetables = db.timetables.filter((x) => x.memberId !== c.req.param('memberId'));
  save('timetables');
  return c.json({ ok: true });
});
