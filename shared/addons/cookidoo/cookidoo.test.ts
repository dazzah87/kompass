import { describe, expect, it } from 'vitest';
import { ingredientTitle, pairCreated, planSync, type CookidooBase, type RemoteItem } from './cookidoo';
import type { Todo } from '../../types';

let n = 0;
const todo = (title: string, extra: Partial<Todo> = {}): Todo => ({
  id: `t${++n}`,
  title,
  list: 'shopping',
  memberId: null,
  done: false,
  doneAt: null,
  repeat: 'none',
  remind: null,
  createdAt: '',
  createdBy: null,
  ...extra,
});
const make = (title: string, done: boolean) => todo(title, { done });
const ri = (kind: 'a' | 'i', id: string, title: string, owned = false): RemoteItem => ({ key: `${kind}:${id}`, kind, id, title, owned });

describe('planSync', () => {
  it('erstes Verbinden: gleichnamige Einträge verknüpfen, Neues in beide Richtungen', () => {
    const milk = todo('Milch'),
      bread = todo('Brot'),
      oldDone = todo('Käse', { done: true });
    const base: Record<string, CookidooBase> = {};
    const r = planSync([ri('a', '1', 'milch'), ri('a', '2', 'Eier'), ri('a', '3', 'Salz', true)], [milk, bread, oldDone], base, make);
    expect(milk.cookidoo).toBe('a:1');
    expect(r.todos.map((t) => t.title)).toEqual(['Milch', 'Brot', 'Käse', 'Eier']);
    expect(r.todos.at(-1)!.cookidoo).toBe('a:2');
    expect(r.ops).toEqual([{ op: 'add', todoId: bread.id, title: 'Brot' }]); // Erledigtes und Abgehaktes bleiben, wo sie sind
    expect(base['a:3']).toEqual({ title: 'Salz', owned: true, hidden: true });
  });

  it('Abhaken: die Seite, die vom letzten Stand abweicht, gewinnt', () => {
    const a = todo('Milch', { cookidoo: 'a:1', done: true }),
      b = todo('Brot', { cookidoo: 'a:2' });
    const base = { 'a:1': { title: 'Milch', owned: false }, 'a:2': { title: 'Brot', owned: false } };
    const r = planSync([ri('a', '1', 'Milch'), ri('a', '2', 'Brot', true)], [a, b], base, make);
    expect(r.ops).toEqual([{ op: 'own', key: 'a:1', kind: 'a', id: '1', owned: true }]);
    expect(base['a:1'].owned).toBe(false); // erst nach Erfolg
    expect(b.done).toBe(true);
    expect(base['a:2'].owned).toBe(true);
  });

  it('Umbenennen: eigene Einträge in beide Richtungen, Zutaten nur von Cookidoo', () => {
    const a = todo('Hafermilch', { cookidoo: 'a:1' }),
      b = todo('Brot', { cookidoo: 'a:2' }),
      c = todo('Mehl (200 g)', { cookidoo: 'i:9' });
    const base = {
      'a:1': { title: 'Milch', owned: false },
      'a:2': { title: 'Brot', owned: false },
      'i:9': { title: 'Mehl (200 g)', owned: false },
    };
    planSync([ri('a', '1', 'Milch'), ri('a', '2', 'Vollkornbrot'), ri('i', '9', 'Mehl (300 g)')], [a, b, c], base, make);
    const r = planSync([ri('a', '1', 'Milch'), ri('a', '2', 'Vollkornbrot'), ri('i', '9', 'Mehl (300 g)')], [a, b, c], base, make);
    expect(r.ops).toEqual([{ op: 'rename', key: 'a:1', id: '1', title: 'Hafermilch' }]);
    expect(b.title).toBe('Vollkornbrot');
    expect(c.title).toBe('Mehl (300 g)');
  });

  it('in Kompass gelöscht: eigener Eintrag wird in Cookidoo entfernt, Zutat abgehakt und ausgeblendet', () => {
    const base: Record<string, CookidooBase> = { 'a:1': { title: 'Milch', owned: false }, 'i:9': { title: 'Mehl', owned: false } };
    const r = planSync([ri('a', '1', 'Milch'), ri('i', '9', 'Mehl')], [], base, make);
    expect(r.ops).toEqual([
      { op: 'remove', key: 'a:1', id: '1' },
      { op: 'own', key: 'i:9', kind: 'i', id: '9', owned: true },
    ]);
    expect(base['i:9']!.hidden).toBe(true);
    // Nächster Abgleich: Zutat bleibt weg, bis sie in Cookidoo wieder offen ist
    base['i:9']!.owned = true;
    expect(planSync([ri('i', '9', 'Mehl', true)], [], base, make).todos).toEqual([]);
    const back = planSync([ri('i', '9', 'Mehl', false)], [], base, make);
    expect(back.todos.map((t) => [t.title, t.cookidoo])).toEqual([['Mehl', 'i:9']]);
    expect(base['i:9']!.hidden).toBeUndefined();
  });

  it('in Cookidoo verschwunden: auch in Kompass weg; Verknüpfung ohne Stand fällt weg', () => {
    const a = todo('Milch', { cookidoo: 'a:1' }),
      stale = todo('Brot', { cookidoo: 'a:7' });
    const base: Record<string, CookidooBase> = { 'a:1': { title: 'Milch', owned: false } };
    const r = planSync([], [a, stale], base, make);
    expect(r.todos).toEqual([stale]);
    expect(stale.cookidoo).toBeUndefined();
    expect(r.ops).toEqual([{ op: 'add', todoId: stale.id, title: 'Brot' }]);
    expect(base).toEqual({});
    expect(r.changed).toBe(true);
  });

  it('ohne Änderung: nichts zu tun', () => {
    const a = todo('Milch', { cookidoo: 'a:1' });
    const r = planSync([ri('a', '1', 'Milch')], [a, todo('Wäsche', { list: 'todo' })], { 'a:1': { title: 'Milch', owned: false } }, make);
    expect(r).toMatchObject({ ops: [], changed: false });
  });
});

describe('ingredientTitle', () => {
  it('Menge und Einheit in Klammern, Spanne mit Strich', () => {
    expect(ingredientTitle('Mehl', { value: 200 }, 'g')).toBe('Mehl (200 g)');
    expect(ingredientTitle('Eier', { from: 2, to: 3 }, null)).toBe('Eier (2–3)');
    expect(ingredientTitle('Salz', null, null)).toBe('Salz');
  });
});

describe('pairCreated', () => {
  it('ordnet über den Namen zu, auch wenn Cookidoo die Reihenfolge ändert; Rest über die Stelle', () => {
    const created = [
      { id: 'b', name: 'brot' },
      { id: 'm', name: 'Milch' },
    ];
    expect(pairCreated(['Milch', 'Brot'], created).map((c) => c?.id)).toEqual(['m', 'b']);
    // anders geschriebener Name: über die Stelle; fehlt ein Eintrag, bleibt der Titel ohne
    expect(
      pairCreated(
        ['Äpfel', 'Milch'],
        [
          { id: 'a', name: 'Aepfel' },
          { id: 'm', name: 'Milch' },
        ],
      ).map((c) => c?.id),
    ).toEqual(['a', 'm']);
    expect(pairCreated(['Milch', 'Brot'], [{ id: 'b', name: 'Brot' }]).map((c) => c?.id)).toEqual([undefined, 'b']);
  });
});
