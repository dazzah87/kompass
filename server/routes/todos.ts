import { Hono } from 'hono';
import type { Meal, MealSlot, Repeat, Todo, TodoList } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { getDb, maintainTodos, nowIso, save, uid } from '../store.ts';
import { bad, body, isDateKey, manage, memberRef, notFound, str } from './util.ts';

/** Aufgaben (chores), To-Dos, Einkaufsliste und Essensplan */
export const todoRoutes = new Hono<Env>();

const LISTS: TodoList[] = ['chores', 'todo', 'shopping'];

todoRoutes.get('/todos', (c) => { maintainTodos(); return c.json(getDb().todos); });

todoRoutes.post('/todos', async (c) => {
  const b = await body(c);
  const title = str(b.title, 120);
  if (!title) return bad(c, 'Titel erforderlich');
  const t: Todo = {
    id: uid(), title, list: LISTS.includes(b.list) ? b.list : 'todo', memberId: memberRef(b.memberId),
    done: false, doneAt: null, repeat: (['daily', 'weekly'].includes(b.repeat) ? b.repeat : 'none') as Repeat,
    createdAt: nowIso(), createdBy: c.get('user').id,
  };
  getDb().todos.push(t);
  save('todos');
  return c.json(t, 201);
});

todoRoutes.patch('/todos/:id', async (c) => {
  const t = getDb().todos.find((x) => x.id === c.req.param('id'));
  if (!t) return notFound(c);
  const b = await body(c);
  if (typeof b.done === 'boolean' && b.done !== t.done) { t.done = b.done; t.doneAt = b.done ? nowIso() : null; }
  if (str(b.title, 120)) t.title = str(b.title, 120);
  if (b.memberId !== undefined) t.memberId = memberRef(b.memberId);
  if (['none', 'daily', 'weekly'].includes(b.repeat)) t.repeat = b.repeat;
  save('todos');
  return c.json(t);
});

// Wand-Display (Kinder) darf abhaken, aber nicht loeschen – auch nicht am Server vorbei
todoRoutes.delete('/todos/:id', manage, (c) => {
  getDb().todos = getDb().todos.filter((t) => t.id !== c.req.param('id'));
  save('todos');
  return c.json({ ok: true });
});

todoRoutes.post('/todos/clear-done', async (c) => {
  const list = (await body(c)).list;
  getDb().todos = getDb().todos.filter((t) => !(t.done && t.list === list && t.repeat === 'none'));
  save('todos');
  return c.json({ ok: true });
});

// ---------- Essensplan (im Frontend per Schalter aus) ----------
const SLOTS: MealSlot[] = ['breakfast', 'lunch', 'dinner'];

todoRoutes.get('/meals', (c) => {
  const from = c.req.query('from') ?? '0000-00-00';
  const to = c.req.query('to') ?? '9999-99-99';
  return c.json(getDb().meals.filter((m) => m.date >= from && m.date <= to));
});

todoRoutes.put('/meals/:date/:slot', async (c) => {
  const date = c.req.param('date');
  const slot = c.req.param('slot') as MealSlot;
  if (!isDateKey(date) || !SLOTS.includes(slot)) return bad(c, 'Datum oder Slot ungueltig');
  const title = str((await body(c)).title, 120);
  const db = getDb();
  db.meals = db.meals.filter((m) => !(m.date === date && m.slot === slot));
  if (title) db.meals.push({ date, slot, title } satisfies Meal);
  save('meals');
  return c.json({ ok: true });
});
