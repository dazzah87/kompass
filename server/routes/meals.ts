// API: Essensplan (per Schalter, Einstellungen → Allgemein → Funktionen) – je Tag Frühstück, Mittag, Abend.
import { Hono } from 'hono';
import type { Meal, MealSlot } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { markUsed } from '../featureUse.ts';
import { getDb, save } from '../store.ts';
import { f, json, query } from '../validate.ts';
import { bad, isDateKey, ok, str, wallPin } from './util.ts';

const SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner'];

export const mealRoutes = new Hono<Env>()
  .get('/meals', query({ from: f.string(), to: f.string() }), (c) => {
    const q = c.req.valid('query');
    if ((q.from !== undefined && !isDateKey(q.from)) || (q.to !== undefined && !isDateKey(q.to))) return bad(c, 'from/to ungültig');
    const from = q.from ?? '0000-00-00';
    const to = q.to ?? '9999-99-99';
    return c.json(getDb().meals.filter((m) => m.date >= from && m.date <= to));
  })

  .put('/meals/:date/:slot', wallPin, json({ title: f.string() }), (c) => {
    const date = c.req.param('date');
    const slot = c.req.param('slot') as MealSlot;
    if (!isDateKey(date) || !SLOTS.includes(slot)) return bad(c, 'Datum oder Mahlzeit ungültig');
    const title = str(c.req.valid('json').title, 120);
    const db = getDb();
    db.meals = db.meals.filter((m) => !(m.date === date && m.slot === slot));
    if (title) db.meals.push({ date, slot, title } satisfies Meal);
    markUsed('mealPlanner');
    save('meals');
    return ok(c);
  });
