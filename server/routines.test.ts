// Routinen (Morgen-/Abendroutine): Aufgaben merken sich ihre Routine; nur bestehende, nur bei Aufgaben, am Wand-iPad nur mit PIN.
import { beforeEach, describe, expect, it } from 'vitest';
import { resetElevation } from './elevation';
import { DB_VERSION, getDb, migrate, seed } from './store';
import { testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin = '', wall = '';
beforeEach(async () => {
  t = testApp();
  resetElevation();
  admin = await t.setupAdmin();
  wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
});

const add = (body: Record<string, unknown>, cookie = admin) => t.call('POST', '/todos', { cookie, body: { list: 'chores', memberId: null, ...body } });

describe('Routinen', () => {
  it('Aufgabe mit Routine anlegen und ändern; unbekannte Routine oder andere Liste ⇒ keine', async () => {
    const a = await add({ title: 'Zähne putzen', routine: 'evening' });
    expect(a.json.routine).toBe('evening');
    expect((await add({ title: 'X', routine: 'gibtsnicht' })).json.routine).toBeNull();
    expect((await add({ title: 'Y', list: 'todo', routine: 'morning' })).json.routine).toBeNull();
    const p = await t.call('PATCH', `/todos/${a.json.id}`, { cookie: admin, body: { routine: 'morning' } });
    expect(p.json.routine).toBe('morning');
    expect((await t.call('PATCH', `/todos/${a.json.id}`, { cookie: admin, body: { title: 'Zähne' } })).json.routine).toBe('morning'); // bleibt
    expect((await t.call('PATCH', `/todos/${a.json.id}`, { cookie: admin, body: { routine: null } })).json.routine).toBeNull();
  });

  it('Wand-iPad: Routine ändern braucht die Eltern-PIN, Abhaken nicht', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    const id = (await add({ title: 'Bett machen', routine: 'morning' })).json.id as string;
    const r = await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { routine: 'evening' } });
    expect(r.status).toBe(403);
    expect(getDb().todos.find((x) => x.id === id)!.routine).toBe('morning');
    expect((await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } })).status).toBe(200);
  });

  it('Routinen in den Einstellungen nur von Eltern; das Wand-iPad nicht', async () => {
    const mine = [{ id: 'morning', name: 'Früh', from: '06:30' }];
    expect((await t.call('PUT', '/settings', { cookie: admin, body: { todos: { routines: mine } } })).json.todos.routines).toEqual(mine);
    await t.call('PUT', '/settings', { cookie: wall, body: { todos: { routines: [] } } });
    expect(getDb().settings.todos.routines).toEqual(mine);
  });

  it('alte Datei (v33) bekommt Morgen- und Abendroutine, Aufgaben bleiben ohne', () => {
    const old = { ...seed(), version: 33, todos: [{ id: 't', title: 'A', list: 'chores', memberId: null, done: false, doneAt: null, repeat: 'daily', remind: null, createdAt: '', createdBy: null }] };
    delete (old.settings.todos as Partial<typeof old.settings.todos>).routines;
    const db = migrate(old as never);
    expect(db.version).toBe(DB_VERSION);
    expect(db.settings.todos.routines.map((r) => r.id)).toEqual(['morning', 'evening']);
    expect(db.todos[0]!.routine).toBeUndefined();
  });
});
