// API: Sterne für „Mein Tag“ – Stand je Person, gefeierte Beförderung, Neustart bei 0 (Regeln: server/stars.ts).
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { clearStars, markSeen, starCounts } from '../stars.ts';
import { settledTodos } from '../settled.ts';
import { getDb, save } from '../store.ts';
import { f, json } from '../validate.ts';
import { bad, manage, notFound, ok } from './util.ts';

const known = (id: string) => getDb().members.some((m) => m.id === id);

export const starRoutes = new Hono<Env>()
  .get('/todos/stars', (c) => c.json(starCounts()))

  /** Eltern: Aufgaben, die schon sitzen (Vorschlag „ohne Stern weiterführen“, server/settled.ts) */
  .get('/todos/settled', manage, (c) => c.json(settledTodos()))

  /** Beförderung gefeiert (auf irgendeinem Geraet) ⇒ auf keinem anderen noch einmal. Nur hoeher, nie zurueck. */
  .post('/todos/stars/:memberId/seen', json({ index: f.number() }), (c) => {
    const id = c.req.param('memberId');
    if (!known(id)) return notFound(c);
    const seen = markSeen(id, c.req.valid('json').index ?? -1);
    if (seen === null) return bad(c, 'Ungültige Stufe');
    save('todos');
    return c.json({ seen }, 200);
  })

  /** Eltern: Sterne eines Kindes neu bei 0 beginnen – alle Sterne, Woche, Stufe und Eingelöstes (zählt sonst gegen neue Sterne) */
  .post('/todos/stars/:memberId/reset', manage, (c) => {
    const id = c.req.param('memberId');
    if (!known(id)) return notFound(c);
    clearStars(id, true);
    save('todos', 'rewards');
    return ok(c);
  });
