// API: Stundenplaene (lesen alle, aendern nur Eltern). Pro Person mehrere Plaene mit „gilt ab“ (z. B. Einschulung).
import { Hono } from 'hono';
import { MAX_PLANS_PER_MEMBER, canHaveTimetable, parseTimetable, samePlan } from '../../shared/timetable.ts';
import type { Timetable, TimetableInput } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { today } from '../config.ts';
import { getDb, save } from '../store.ts';
import { f, query, whole } from '../validate.ts';
import { hasParentLogin } from './family.ts';
import { bad, isDateKey, manage, notFound, ok } from './util.ts';

export const timetableRoutes = new Hono<Env>()
  .get('/timetables', (c) => c.json(getDb().timetables))

  /**
   * Plan speichern (ausführliche Prüfung: parseTimetable). Ersetzt den Plan derselben Person mit gleichem „gilt ab“.
   * `previousValidFrom`: beim Bearbeiten das bisherige Datum (falls es geaendert wurde, wird der alte Plan ersetzt).
   */
  .put('/timetables/:memberId', manage, whole<TimetableInput>(), (c) => {
    const memberId = c.req.param('memberId');
    const member = getDb().members.find((m) => m.id === memberId);
    if (!member) return notFound(c);
    if (!canHaveTimetable({ ...member, parent: hasParentLogin(memberId) }, today())) return bad(c, 'Stundenpläne gibt es nur für Kinder (nicht für Eltern, Verwandte oder Erwachsene)');
    const b = c.req.valid('json');
    const r = parseTimetable(b);
    if (!r.ok) return bad(c, r.error);
    const db = getDb();
    const t: Timetable = { memberId, ...r.v };
    const prev = b.previousValidFrom === undefined ? undefined : { memberId, validFrom: isDateKey(b.previousValidFrom) ? b.previousValidFrom : null };
    if (prev && !samePlan(prev, t) && db.timetables.some((x) => samePlan(x, t))) return bad(c, 'Für dieses Datum gibt es schon einen Stundenplan');
    const rest = db.timetables.filter((x) => !samePlan(x, t) && !(prev && samePlan(x, prev)));
    if (rest.filter((x) => x.memberId === memberId).length >= MAX_PLANS_PER_MEMBER) return bad(c, `Höchstens ${MAX_PLANS_PER_MEMBER} Stundenpläne pro Person`);
    db.timetables = [...rest, t];
    save('timetables');
    return c.json(t, 200);
  })

  /** Ohne Angabe: alle Plaene der Person. Mit ?validFrom=YYYY-MM-DD (leer = Plan ohne Startdatum): nur diesen. */
  .delete('/timetables/:memberId', manage, query({ validFrom: f.string() }), (c) => {
    const memberId = c.req.param('memberId');
    const q = c.req.valid('query').validFrom;
    const db = getDb();
    db.timetables = db.timetables.filter((x) => x.memberId !== memberId || (q !== undefined && !samePlan(x, { memberId, validFrom: q || null })));
    save('timetables');
    return ok(c);
  });
