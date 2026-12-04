// API: Aufgaben, Listen (Einkauf ohne Doppelte) und Essensplan.
import { Hono } from 'hono';
import { normalizeRemind } from '../../shared/todoReminders.ts';
import { isTodoRepeat } from '../../shared/todos.ts';
import type { Meal, MealSlot, StarCount, Todo, TodoList } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { dateKey, getDb, maintainTodos, nowIso, save, uid, weekStartKey } from '../store.ts';
import { weekStars } from '../../shared/kidday.ts';
import { RANKS } from '../../shared/ranks.ts';
import { bad, body, isDateKey, manage, memberRef, notFound, str } from './util.ts';

/** Aufgaben (chores), To-Dos, Einkaufsliste und Essensplan */
export const todoRoutes = new Hono<Env>();

const LISTS: TodoList[] = ['chores', 'todo', 'shopping'];

todoRoutes.get('/todos', (c) => { maintainTodos(); return c.json(getDb().todos); });

todoRoutes.post('/todos', async (c) => {
  const b = await body(c);
  const title = str(b.title, 120);
  if (!title) return bad(c, 'Titel erforderlich');
  const list: TodoList = LISTS.includes(b.list) ? b.list : 'todo';
  // Einkaufsliste: steht es schon offen drauf (z. B. beide tragen „Milch“ ein)? Dann nicht doppelt anlegen.
  const same = list === 'shopping' && getDb().todos.find((x) => x.list === 'shopping' && !x.done && x.title.toLocaleLowerCase('de') === title.toLocaleLowerCase('de'));
  if (same) return c.json({ ...same, duplicate: true });
  const repeat = isTodoRepeat(b.repeat) ? b.repeat : 'none';
  const t: Todo = {
    id: uid(), title, list, memberId: memberRef(b.memberId),
    done: false, doneAt: null, repeat, remind: c.get('user').role === 'display' ? null : normalizeRemind(b.remind, repeat),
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
  if (typeof b.done === 'boolean' && b.done !== t.done) {
    t.done = b.done;
    t.doneAt = b.done ? nowIso() : null;
    logDone(t, b.done);
  }
  if (str(b.title, 120)) t.title = str(b.title, 120);
  if (b.memberId !== undefined) t.memberId = memberRef(b.memberId);
  if (isTodoRepeat(b.repeat)) t.repeat = b.repeat;
  // Erinnerung: nur Eltern (Wand-Display wird ignoriert); muss zur (evtl. neuen) Wiederholung passen, sonst entfaellt sie
  const remind = c.get('user').role === 'display' ? undefined : b.remind;
  if (remind !== undefined || isTodoRepeat(b.repeat)) t.remind = normalizeRemind(remind !== undefined ? remind : t.remind, t.repeat);
  save('todos');
  return c.json(t);
});

/** Sterne fuer „Mein Tag“ (Woche) und die Stufen (gesamt): erledigt = Eintrag fuer heute; wieder geoeffnet = Eintrag weg */
function logDone(t: Todo, done: boolean) {
  if (!t.memberId || t.list !== 'chores') return;
  const db = getDb();
  const day = dateKey(new Date());
  const had = db.todoLog.some((l) => l.todoId === t.id && l.day === day);
  db.todoLog = db.todoLog.filter((l) => !(l.todoId === t.id && l.day === day));
  if (done) db.todoLog.push({ todoId: t.id, memberId: t.memberId, day });
  // Gesamt fuer die Stufen: nur echte Aenderungen zaehlen (zweimal abhaken = ein Stern)
  const delta = done && !had ? 1 : !done && had ? -1 : 0;
  if (delta) db.starTotals[t.memberId] = Math.max(0, (db.starTotals[t.memberId] ?? 0) + delta);
}

todoRoutes.get('/todos/stars', (c) => {
  const db = getDb();
  const from = weekStartKey(new Date());
  const out: Record<string, StarCount> = Object.fromEntries(db.members.map((m) => [m.id, { week: weekStars(db.todoLog, m.id, from), total: db.starTotals[m.id] ?? 0, seen: db.rankSeen[m.id] ?? -1 }]));
  return c.json(out);
});

/** Beförderung gefeiert (auf irgendeinem Geraet) ⇒ auf keinem anderen noch einmal. Nur hoeher, nie zurueck. */
todoRoutes.post('/todos/stars/:memberId/seen', async (c) => {
  const db = getDb();
  const id = c.req.param('memberId');
  const index = (await body(c)).index;
  if (!db.members.some((m) => m.id === id)) return notFound(c);
  if (!Number.isInteger(index) || index < 0 || index >= RANKS.length) return bad(c, 'Ungültige Stufe');
  db.rankSeen[id] = Math.max(db.rankSeen[id] ?? -1, index);
  save('todos');
  return c.json({ seen: db.rankSeen[id] });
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
  if (!isDateKey(date) || !SLOTS.includes(slot)) return bad(c, 'Datum oder Mahlzeit ungültig');
  const title = str((await body(c)).title, 120);
  const db = getDb();
  db.meals = db.meals.filter((m) => !(m.date === date && m.slot === slot));
  if (title) db.meals.push({ date, slot, title } satisfies Meal);
  save('meals');
  return c.json({ ok: true });
});
