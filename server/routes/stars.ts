// API: Sterne für „Mein Tag“ – Stand je Person, gefeierte Beförderung, Neustart bei 0.
import { Hono } from 'hono';
import { weekStars } from '../../shared/kidday.ts';
import { MAX_RANK_INDEX } from '../../shared/ranks.ts';
import { spendable } from '../../shared/rewards.ts';
import type { StarCount } from '../../shared/types.ts';
import { mondayKey } from '../../shared/zone.ts';
import type { Env } from '../auth.ts';
import { today } from '../config.ts';
import { getDb, save } from '../store.ts';
import { f, json } from '../validate.ts';
import { bad, manage, notFound, ok } from './util.ts';

export const starRoutes = new Hono<Env>()
  .get('/todos/stars', (c) => {
    const db = getDb();
    const from = mondayKey(today());
    const out: Record<string, StarCount> = Object.fromEntries(db.members.map((m) => {
      const total = db.starTotals[m.id] ?? 0;
      return [m.id, { week: weekStars(db.todoLog, m.id, from), total, seen: db.rankSeen[m.id] ?? -1, spendable: spendable(total, db.redemptions, m.id) }];
    }));
    return c.json(out);
  })

  /** Beförderung gefeiert (auf irgendeinem Geraet) ⇒ auf keinem anderen noch einmal. Nur hoeher, nie zurueck. */
  .post('/todos/stars/:memberId/seen', json({ index: f.number() }), (c) => {
    const db = getDb();
    const id = c.req.param('memberId');
    const { index } = c.req.valid('json');
    if (!db.members.some((m) => m.id === id)) return notFound(c);
    if (index === undefined || !Number.isInteger(index) || index < 0 || index > MAX_RANK_INDEX) return bad(c, 'Ungültige Stufe');
    const seen = Math.max(db.rankSeen[id] ?? -1, index);
    db.rankSeen[id] = seen;
    save('todos');
    return c.json({ seen }, 200);
  })

  /** Eltern: Sterne eines Kindes neu bei 0 beginnen – alle Sterne, Woche, Stufe und Eingelöstes (zählt sonst gegen neue Sterne) */
  .post('/todos/stars/:memberId/reset', manage, (c) => {
    const db = getDb();
    const id = c.req.param('memberId');
    if (!db.members.some((m) => m.id === id)) return notFound(c);
    db.starTotals[id] = 0;
    db.todoLog = db.todoLog.filter((l) => l.memberId !== id);
    db.redemptions = db.redemptions.filter((r) => r.memberId !== id);
    delete db.rankSeen[id];
    save('todos', 'rewards');
    return ok(c);
  });
