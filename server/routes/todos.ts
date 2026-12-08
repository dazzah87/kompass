// API: Aufgaben, Listen (Einkauf ohne Doppelte) und Essensplan.
import { kidTodoPatch } from '../../shared/pin.ts';
import { lockedWall, parentUse, pinRequired } from '../elevation.ts';
import { spendable } from '../../shared/rewards.ts';
import { Hono } from 'hono';
import { earnsStars, starFor, starsFromTomorrow, weekStars } from '../../shared/kidday.ts';
import { MAX_RANK_INDEX } from '../../shared/ranks.ts';
import { normalizeRemind } from '../../shared/todoReminders.ts';
import { routineDay } from '../../shared/routines.ts';
import { TODO_REPEATS } from '../../shared/todos.ts';
import type { Meal, MealSlot, StarCount, Todo, TodoList } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { mondayKey } from '../../shared/zone.ts';
import { today } from '../config.ts';
import { getDb, nowIso, save, uid } from '../store.ts';
import { maintainTodos } from '../todoMaintenance.ts';
import { f, json } from '../validate.ts';
import { hasParentLogin } from './family.ts';
import { bad, isDateKey, manage, memberRef, notFound, ok, str, wallCreate, wallPin } from './util.ts';

const LISTS = ['chores', 'todo', 'shopping'] as const satisfies readonly TodoList[];
const SLOTS: readonly MealSlot[] = ['breakfast', 'lunch', 'dinner'];

/** Routine nur bei Aufgaben (chores) und nur, wenn es sie in den Einstellungen gibt – sonst keine */
const routineRef = (v: unknown, list: TodoList) =>
  list === 'chores' && getDb().settings.todos.routines.some((r) => r.id === v) ? (v as string) : null;

/** Eingaben einer Aufgabe (zugleich Vertrag zur App) */
const TodoIn = {
  title: f.string(), list: f.oneOf(LISTS), memberId: f.ref(), repeat: f.oneOf(TODO_REPEATS),
  done: f.boolean(), remind: f.nested<Todo['remind']>(), routine: f.ref(),
  /** Nur beim Abhaken einer Aufgabe für alle in „Mein Tag“: welches Kind den Stern bekommt */
  by: f.ref(),
};

/** Sterne fuer „Mein Tag“ (Woche) und die Stufen (gesamt): erledigt = Eintrag fuer heute; wieder geoeffnet = Eintrag weg.
 *  Nur Kinder sammeln Sterne. Zweimal abhaken = ein Stern. Aufgabe fuer alle: Stern an `by` (Kind in „Mein Tag“). Am Wand-iPad heute angelegt: erst ab morgen. */
/** `doneAt`: wann die Aufgabe zuletzt abgehakt wurde – beim Öffnen wird der Stern DIESES Abhakens zurückgenommen,
 *  auch von einem früheren Tag (sonst gäbe Öffnen + Abhaken an jedem neuen Tag einen weiteren Stern). */
function logDone(t: Todo, done: boolean, by: string | null | undefined, doneAt: string | null) {
  if (t.list !== 'chores') return;
  const db = getDb();
  // Routine mit Uhrzeit: Stern für ihren Tag (Abendroutine nach Mitternacht zählt noch zum Vortag)
  const dayOf = (ms: number) => routineDay(t, db.settings.todos.routines, ms, today);
  const day = dayOf(Date.now());
  if (!done) {
    const doneDay = doneAt ? dayOf(Date.parse(doneAt)) : day;
    const given = db.todoLog.find((l) => l.todoId === t.id && l.day === doneDay);
    if (!given) return;
    db.todoLog = db.todoLog.filter((l) => l !== given);
    db.starTotals[given.memberId] = Math.max(0, (db.starTotals[given.memberId] ?? 0) - 1);
    return;
  }
  const prev = db.todoLog.find((l) => l.todoId === t.id && l.day === day);
  const who = db.members.find((m) => m.id === starFor(t, by));
  // Sterne sammeln nur Kinder – Eltern-Aufgaben geben keine
  if (prev || !who || !earnsStars({ ...who, parent: hasParentLogin(who.id) }, today())) return;
  const onWall = db.users.find((u) => u.id === t.createdBy)?.role === 'display';
  if (starsFromTomorrow(today(Date.parse(t.createdAt)), onWall, today())) return;
  db.todoLog.push({ todoId: t.id, memberId: who.id, day });
  db.starTotals[who.id] = (db.starTotals[who.id] ?? 0) + 1;
}

/** Aufgaben (chores), To-Dos, Einkaufsliste und Essensplan */
export const todoRoutes = new Hono<Env>()
  .get('/todos', (c) => { maintainTodos(); return c.json(getDb().todos); })

  .post('/todos', wallCreate, json(TodoIn), (c) => {
    const b = c.req.valid('json');
    const title = str(b.title, 120);
    if (!title) return bad(c, 'Titel erforderlich');
    const list: TodoList = b.list ?? 'todo';
    // Einkaufsliste: steht es schon offen drauf (z. B. beide tragen „Milch“ ein)? Dann nicht doppelt anlegen.
    const same = list === 'shopping' && getDb().todos.find((x) => x.list === 'shopping' && !x.done && x.title.toLocaleLowerCase('de') === title.toLocaleLowerCase('de'));
    if (same) return c.json({ ...same, duplicate: true as const }, 200);
    const repeat = b.repeat ?? 'none';
    const t: Todo = {
      id: uid(), title, list, memberId: memberRef(b.memberId),
      done: false, doneAt: null, repeat, remind: c.get('user').role === 'display' ? null : normalizeRemind(b.remind, repeat),
      routine: routineRef(b.routine, list), createdAt: nowIso(), createdBy: c.get('user').id,
    };
    getDb().todos.push(t);
    save('todos');
    return c.json(t, 201);
  })

  .patch('/todos/:id', json(TodoIn), (c) => {
    const t = getDb().todos.find((x) => x.id === c.req.param('id'));
    if (!t) return notFound(c);
    const b = c.req.valid('json');
    // Wand-iPad (Kinder): abhaken ja – umbenennen, anderen zuweisen usw. nur mit Eltern-PIN
    if (!kidTodoPatch(b) && lockedWall(c.get('user'), c.get('session'))) return pinRequired(c);
    if (!kidTodoPatch(b)) parentUse(c);
    if (b.done !== undefined && b.done !== t.done) {
      const doneAt = t.doneAt;
      t.done = b.done;
      t.doneAt = b.done ? nowIso() : null;
      logDone(t, b.done, b.by, doneAt);
    }
    if (str(b.title, 120)) t.title = str(b.title, 120);
    if ('memberId' in b) t.memberId = memberRef(b.memberId);
    if (b.repeat) t.repeat = b.repeat;
    if ('routine' in b) t.routine = routineRef(b.routine, t.list);
    // Erinnerung: nur Eltern (Wand-Display wird ignoriert); muss zur (evtl. neuen) Wiederholung passen, sonst entfaellt sie
    const remind = c.get('user').role === 'display' ? undefined : b.remind;
    if (remind !== undefined || b.repeat) t.remind = normalizeRemind(remind !== undefined ? remind : t.remind, t.repeat);
    save('todos');
    return c.json(t, 200);
  })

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
  })

  // Wand-Display (Kinder) darf abhaken, aber nicht loeschen – auch nicht am Server vorbei
  .delete('/todos/:id', manage, (c) => {
    getDb().todos = getDb().todos.filter((t) => t.id !== c.req.param('id'));
    save('todos');
    return ok(c);
  })

  // `ids`: nur diese (die gerade sichtbaren) – sonst verschwänden auch Erledigte, die der Personen-Filter ausblendet
  .post('/todos/clear-done', wallPin, json({ list: f.oneOf(LISTS), ids: f.strings() }), (c) => {
    const { list, ids } = c.req.valid('json');
    const only = ids ? new Set(ids) : null;
    getDb().todos = getDb().todos.filter((t) => !(t.done && t.list === list && t.repeat === 'none' && (!only || only.has(t.id))));
    save('todos');
    return ok(c);
  })

  // ---------- Essensplan (im Frontend per Schalter aus) ----------
  .get('/meals', (c) => {
    const from = c.req.query('from') ?? '0000-00-00';
    const to = c.req.query('to') ?? '9999-99-99';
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
    save('meals');
    return ok(c);
  });
