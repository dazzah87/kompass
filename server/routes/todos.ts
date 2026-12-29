// API: Aufgaben, To-Dos und Einkaufsliste (ohne Doppelte). Sterne: routes/stars.ts.
import { Hono } from 'hono';
import { kidTodoPatch } from '../../shared/pin.ts';
import { normalizeRemind } from '../../shared/todoReminders.ts';
import { TODO_REPEATS, peopleFields } from '../../shared/todos.ts';
import { MAX_TODOS, type Todo, type TodoList } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { today } from '../config.ts';
import { lockedWall, parentUse, pinRequired } from '../elevation.ts';
import { logDone } from '../stars.ts';
import { getDb, nowIso, save, uid } from '../store.ts';
import { maintainTodos } from '../todoMaintenance.ts';
import { markUsed } from '../featureUse.ts';
import { idFor } from '../writeId.ts';
import { f, json } from '../validate.ts';
import { bad, manage, memberRef, notFound, ok, str, wallCreate, wallPin } from './util.ts';

const LISTS = ['chores', 'todo', 'shopping'] as const satisfies readonly TodoList[];

/** Routine nur bei Aufgaben (chores) und nur, wenn es sie in den Einstellungen gibt – sonst keine */
/** Für wen: To-Do-Liste darf mehrere Personen haben (memberIds), alles andere genau eine oder alle */
const people = (b: { memberId?: string | null; memberIds?: string[] }, list: TodoList) =>
  list === 'todo' && b.memberIds
    ? peopleFields(b.memberIds.slice(0, 50), (id) => memberRef(id) !== null)
    : { memberId: memberRef(b.memberId) };

const routineRef = (v: unknown, list: TodoList) =>
  list === 'chores' && getDb().settings.todos.routines.some((r) => r.id === v) ? (v as string) : null;

/** Eingaben einer Aufgabe (zugleich Vertrag zur App) */
const TodoIn = {
  title: f.string(),
  list: f.oneOf(LISTS),
  memberId: f.ref(),
  repeat: f.oneOf(TODO_REPEATS),
  /** Mehrere Personen (nur To-Do-Liste, geht memberId vor); leer = alle */
  memberIds: f.strings(),
  done: f.boolean(),
  remind: f.nested<Todo['remind']>(),
  routine: f.ref(),
  /** Ohne Stern weiterführen (nur Aufgaben/chores, nur Eltern) */
  noStar: f.boolean(),
  /** Vorschlag „Sitzt schon?“ abgelehnt: weiter mit Stern, die acht Wochen beginnen neu; false = Rückgängig (nur Eltern) */
  practise: f.boolean(),
  /** Nur beim Abhaken einer Aufgabe für alle in „Mein Tag“: welches Kind den Stern bekommt */
  by: f.ref(),
  /** Schlüssel gegen Doppelanlage (nur Anlegen) */
  writeId: f.string(),
};

/** Aufgaben (chores), To-Dos und Einkaufsliste */
export const todoRoutes = new Hono<Env>()
  .get('/todos', (c) => {
    maintainTodos();
    return c.json(getDb().todos);
  })

  .post('/todos', wallCreate, json(TodoIn), (c) => {
    const b = c.req.valid('json');
    const title = str(b.title, 120);
    if (!title) return bad(c, 'Titel erforderlich');
    const list: TodoList = b.list ?? 'todo';
    const key = idFor(b.writeId, c.get('user').id);
    const sent = getDb().todos.find((x) => x.id === key);
    if (sent && !sent.done) return c.json(sent, 200); // schon angekommen, nur die Antwort ging verloren
    const id = sent ? uid() : key; // inzwischen abgehakt und noch einmal eingetragen: ein neuer Wunsch
    // Einkaufsliste: steht es schon offen drauf (z. B. beide tragen „Milch“ ein)? Dann nicht doppelt anlegen.
    const same =
      list === 'shopping' &&
      getDb().todos.find((x) => x.list === 'shopping' && !x.done && x.title.toLocaleLowerCase('de') === title.toLocaleLowerCase('de'));
    if (list === 'shopping') markUsed('shopping');
    if (same) return c.json({ ...same, duplicate: true as const }, 200);
    if (getDb().todos.length >= MAX_TODOS) return bad(c, `Höchstens ${MAX_TODOS} Aufgaben und Einträge`);
    const repeat = b.repeat ?? 'none';
    const t: Todo = {
      id,
      title,
      list,
      ...people(b, list),
      done: false,
      doneAt: null,
      repeat,
      remind: c.get('user').role === 'display' ? null : normalizeRemind(b.remind, repeat),
      routine: routineRef(b.routine, list),
      createdAt: nowIso(),
      createdBy: c.get('user').id,
      ...(list === 'chores' && b.noStar ? { noStar: true } : {}),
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
    if (t.list === 'shopping') markUsed('shopping');
    if (b.done !== undefined && b.done !== t.done) {
      const doneAt = t.doneAt;
      t.done = b.done;
      t.doneAt = b.done ? nowIso() : null;
      logDone(t, b.done, b.by, doneAt);
    }
    if (str(b.title, 120)) t.title = str(b.title, 120);
    if ('memberId' in b || (t.list === 'todo' && b.memberIds)) {
      const p = people(b, t.list);
      t.memberId = p.memberId;
      if (p.alsoIds) t.alsoIds = p.alsoIds;
      else delete t.alsoIds;
    }
    if (b.repeat) t.repeat = b.repeat;
    if ('routine' in b) t.routine = routineRef(b.routine, t.list);
    if (b.noStar !== undefined) {
      if (b.noStar && t.list === 'chores') t.noStar = true;
      else if (t.noStar) {
        delete t.noStar;
        t.starSince = today(); // klappte ohne Stern nicht: neu üben
      }
    }
    if (b.practise && t.list === 'chores') t.starSince = today();
    else if (b.practise === false) delete t.starSince; // Rückgängig: der Vorschlag steht wieder da
    // Erinnerung: nur Eltern (Wand-Display wird ignoriert); muss zur (evtl. neuen) Wiederholung passen, sonst entfaellt sie
    const remind = c.get('user').role === 'display' ? undefined : b.remind;
    if (remind !== undefined || b.repeat) t.remind = normalizeRemind(remind !== undefined ? remind : t.remind, t.repeat);
    save('todos');
    return c.json(t, 200);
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
  });
