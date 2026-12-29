// „Mein Tag“: Sterne zählen erledigte Kinder-Aufgaben der Woche – am Wand-Display abhakbar.
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb } from './store.ts';
import { maintainTodos } from './todoMaintenance.ts';
import { today } from './config.ts';
import { testApp } from './test-utils';

const t = testApp();
let admin = '';
let wall = '';

beforeAll(async () => {
  admin = await t.setupAdmin();
  wall = (await t.userCookie(admin, 'wand1', 'display')).cookie;
});

describe('Sterne', () => {
  it('abhaken = Stern, wieder öffnen = weg, gleicher Tag nur einmal; Familien-Aufgaben zählen nicht', async () => {
    const kid = getDb().members[2]!.id;
    const mk = async (memberId: string | null) =>
      (await t.call('POST', '/todos', { cookie: admin, body: { title: 'Zähne putzen', list: 'chores', memberId, repeat: 'daily' } })).json
        .id as string;
    const a = await mk(kid);
    const fam = await mk(null);
    const stars = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid].week;
    expect(await stars()).toBe(0);
    await t.call('PATCH', `/todos/${a}`, { cookie: wall, body: { done: true } });
    expect(await stars()).toBe(1);
    await t.call('PATCH', `/todos/${a}`, { cookie: wall, body: { done: false } });
    expect(await stars()).toBe(0);
    await t.call('PATCH', `/todos/${a}`, { cookie: wall, body: { done: true } });
    await t.call('PATCH', `/todos/${a}`, { cookie: wall, body: { done: true } }); // doppelt
    await t.call('PATCH', `/todos/${fam}`, { cookie: wall, body: { done: true } });
    expect(await stars()).toBe(1);
    expect(getDb().todoLog).toHaveLength(1);
  });

  it('Öffnen und wieder Abhaken an einem späteren Tag gibt keinen zweiten Stern für dieselbe Erledigung', async () => {
    const kid = getDb().members[2]!.id;
    const total = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid].total as number;
    const id = (
      await t.call('POST', '/todos', { cookie: admin, body: { title: 'Zimmer aufräumen', list: 'chores', memberId: kid, repeat: 'none' } })
    ).json.id as string;
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } });
    const after = await total();
    // wie an einem früheren Tag abgehakt
    const yesterday = new Date(Date.now() - 86400_000);
    const todo = getDb().todos.find((x) => x.id === id)!;
    todo.doneAt = yesterday.toISOString();
    const log = getDb().todoLog.find((l) => l.todoId === id)!;
    log.day = today(yesterday.getTime());
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: false } });
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } });
    expect(await total()).toBe(after);
  });

  it('Gesamt-Sterne für die Stufen: zählen mit, bleiben nach dem Aufräumen des Protokolls', async () => {
    const kid = getDb().members[2]!.id;
    const total = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid].total as number;
    const before = await total();
    const id = (
      await t.call('POST', '/todos', { cookie: admin, body: { title: 'Bett machen', list: 'chores', memberId: kid, repeat: 'daily' } })
    ).json.id as string;
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } });
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } }); // doppelt = ein Stern
    expect(await total()).toBe(before + 1);
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: false } });
    expect(await total()).toBe(before);
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } });
    getDb().todoLog = []; // wie nach 5 Wochen
    expect(await total()).toBe(before + 1);
  });

  it('Aufgabe für alle: ohne Kind kein Stern; in „Mein Tag“ abgehakt bekommt ihn das Kind (und gibt ihn beim Öffnen zurück)', async () => {
    const kid = getDb().members[2]!.id;
    const total = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid].total as number;
    const fam = (
      await t.call('POST', '/todos', { cookie: admin, body: { title: 'Staubsaugen', list: 'chores', memberId: null, repeat: 'weekly' } })
    ).json.id as string;
    const before = await total();
    await t.call('PATCH', `/todos/${fam}`, { cookie: wall, body: { done: true } }); // in der Spalte „Alle“: wer war's?
    expect(await total()).toBe(before);
    await t.call('PATCH', `/todos/${fam}`, { cookie: wall, body: { done: false } });
    await t.call('PATCH', `/todos/${fam}`, { cookie: wall, body: { done: true, by: kid } });
    expect(await total()).toBe(before + 1);
    await t.call('PATCH', `/todos/${fam}`, { cookie: wall, body: { done: false } });
    expect(await total()).toBe(before);
    await t.call('PATCH', `/todos/${fam}`, { cookie: wall, body: { done: true, by: 'gibtsnicht' } });
    expect(await total()).toBe(before);
  });

  it('Eltern sammeln keine Sterne: eigene Aufgaben abhaken gibt keinen, „Alle“ mit Eltern als by auch nicht', async () => {
    const parent = (await t.userCookie(admin, 'elternteil1', 'member')).user.memberId as string;
    expect(parent).toBeTruthy();
    const total = async () => (await t.call('GET', '/todos/stars', { cookie: admin })).json[parent].total as number;
    const own = (
      await t.call('POST', '/todos', {
        cookie: admin,
        body: { title: 'Müll rausbringen', list: 'chores', memberId: parent, repeat: 'daily' },
      })
    ).json.id as string;
    const fam = (
      await t.call('POST', '/todos', { cookie: admin, body: { title: 'Spülmaschine', list: 'chores', memberId: null, repeat: 'daily' } })
    ).json.id as string;
    await t.call('PATCH', `/todos/${own}`, { cookie: admin, body: { done: true } });
    await t.call('PATCH', `/todos/${fam}`, { cookie: wall, body: { done: true, by: parent } });
    expect(await total()).toBe(0);
    expect(getDb().todoLog.some((l) => l.memberId === parent)).toBe(false);
    // Öffnen nimmt nichts weg, was es nie gab
    await t.call('PATCH', `/todos/${own}`, { cookie: admin, body: { done: false } });
    expect(await total()).toBe(0);
  });

  it('am Wand-iPad selbst angelegt: Stern erst ab morgen; von den Eltern angelegt: sofort', async () => {
    await t.call('PUT', '/settings', { cookie: admin, body: { wall: { kidsCreate: true } } }); // Kinder dürfen anlegen
    const kid = getDb().members[2]!.id;
    const total = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid].total as number;
    const mine = (
      await t.call('POST', '/todos', { cookie: wall, body: { title: 'Lesen', list: 'chores', memberId: kid, repeat: 'daily' } })
    ).json.id as string;
    const before = await total();
    await t.call('PATCH', `/todos/${mine}`, { cookie: wall, body: { done: true } });
    expect(await total()).toBe(before); // heute angelegt
    await t.call('PATCH', `/todos/${mine}`, { cookie: wall, body: { done: false } });
    getDb().todos.find((x) => x.id === mine)!.createdAt = new Date(Date.now() - 86400_000).toISOString(); // „morgen“
    await t.call('PATCH', `/todos/${mine}`, { cookie: wall, body: { done: true } });
    expect(await total()).toBe(before + 1);
    const parents = (
      await t.call('POST', '/todos', { cookie: admin, body: { title: 'Tisch decken', list: 'chores', memberId: kid, repeat: 'daily' } })
    ).json.id as string;
    await t.call('PATCH', `/todos/${parents}`, { cookie: wall, body: { done: true } });
    expect(await total()).toBe(before + 2);
  });

  it('altes Protokoll wird aufgeräumt', () => {
    getDb().todoLog.push({ todoId: 'x', memberId: 'm', day: '2020-01-01' });
    maintainTodos();
    expect(getDb().todoLog.some((l) => l.day === '2020-01-01')).toBe(false);
  });

  it('gefeierte Stufe gilt für alle Geräte: nur höher, nie zurück; Unsinn abgelehnt', async () => {
    const kid = getDb().members[2]!.id;
    const seen = async () => (await t.call('GET', '/todos/stars', { cookie: admin })).json[kid].seen as number;
    expect(await seen()).toBe(-1);
    expect((await t.call('POST', `/todos/stars/${kid}/seen`, { cookie: wall, body: { index: 2 } })).status).toBe(200);
    await t.call('POST', `/todos/stars/${kid}/seen`, { cookie: wall, body: { index: 1 } });
    expect(await seen()).toBe(2);
    expect((await t.call('POST', `/todos/stars/${kid}/seen`, { cookie: wall, body: { index: 10_001 } })).status).toBe(400);
    expect((await t.call('POST', '/todos/stars/gibtsnicht/seen', { cookie: wall, body: { index: 1 } })).status).toBe(404);
  });

  it('Person gelöscht ⇒ ihre Sterne und Stufe auch', async () => {
    const id = (await t.call('POST', '/members', { cookie: admin, body: { name: 'Nutzer 9', emoji: '🙂', color: '#a3c4f3' } })).json
      .id as string;
    const todo = (
      await t.call('POST', '/todos', { cookie: admin, body: { title: 'Lesen', list: 'chores', memberId: id, repeat: 'daily' } })
    ).json.id as string;
    await t.call('PATCH', `/todos/${todo}`, { cookie: admin, body: { done: true } });
    await t.call('POST', `/todos/stars/${id}/seen`, { cookie: admin, body: { index: 0 } });
    getDb().settings.todos.kidViews[id] = { view: 'list' };
    expect(getDb().starTotals[id]).toBe(1);
    await t.call('DELETE', `/members/${id}`, { cookie: admin });
    expect(getDb().starTotals[id]).toBeUndefined();
    expect(getDb().rankSeen[id]).toBeUndefined();
    expect(getDb().settings.todos.kidViews[id]).toBeUndefined();
    expect(getDb().todoLog.some((l) => l.memberId === id)).toBe(false);
  });

  it('Eltern setzen die Sterne eines Kindes auf 0 (alle, Woche, Stufe, Eingelöstes); Wand-iPad darf das nicht', async () => {
    const id = (await t.call('POST', '/members', { cookie: admin, body: { name: 'Nutzer 8', emoji: '🙂', color: '#a3c4f3' } })).json
      .id as string;
    const todo = (
      await t.call('POST', '/todos', { cookie: admin, body: { title: 'Duschen', list: 'chores', memberId: id, repeat: 'daily' } })
    ).json.id as string;
    await t.call('PATCH', `/todos/${todo}`, { cookie: admin, body: { done: true } });
    await t.call('POST', `/todos/stars/${id}/seen`, { cookie: admin, body: { index: 0 } });
    getDb().redemptions.push({
      id: 'rd-x',
      memberId: id,
      rewardId: 'rw-x',
      title: 'Eis',
      icon: '🍦',
      cost: 1,
      at: new Date().toISOString(),
      doneAt: null,
    });
    const count = async () => (await t.call('GET', '/todos/stars', { cookie: admin })).json[id];
    expect((await count()).total).toBe(1);
    expect((await t.call('POST', `/todos/stars/${id}/reset`, { cookie: wall })).status).toBe(403);
    expect((await t.call('POST', `/todos/stars/${id}/reset`, { cookie: admin })).status).toBe(200);
    expect(await count()).toEqual({ week: 0, lastWeek: 0, total: 0, seen: -1, spendable: 0 });
    expect(getDb().redemptions.some((r) => r.memberId === id)).toBe(false);
    expect((await t.call('POST', '/todos/stars/gibtsnicht/reset', { cookie: admin })).status).toBe(404);
    // danach zählt es wieder ab 0 hoch
    const next = (await t.call('POST', '/todos', { cookie: admin, body: { title: 'Lesen', list: 'chores', memberId: id, repeat: 'none' } }))
      .json.id as string;
    await t.call('PATCH', `/todos/${next}`, { cookie: admin, body: { done: true } });
    expect((await count()).total).toBe(1);
  });
});

describe('Sterne mit Augenmaß', () => {
  it('„Ohne Stern weiterführen“: abhaken gibt keinen Stern; nur Eltern dürfen umschalten', async () => {
    const kid = getDb().members[2]!.id;
    const stars = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid] as { week: number; total: number };
    const id = (
      await t.call('POST', '/todos', {
        cookie: admin,
        body: { title: 'Hände waschen', list: 'chores', memberId: kid, repeat: 'daily', noStar: true },
      })
    ).json.id as string;
    expect(getDb().todos.find((x) => x.id === id)!.noStar).toBe(true);
    const before = await stars();
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } });
    expect(await stars()).toEqual(before);
    // Wand-iPad ohne PIN darf den Schalter nicht umlegen
    expect((await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { noStar: false } })).status).toBe(403);
    await t.call('PATCH', `/todos/${id}`, { cookie: admin, body: { noStar: false } });
    expect(getDb().todos.find((x) => x.id === id)!.noStar).toBeUndefined();
  });

  it('Stern vor dem Umschalten: Öffnen nimmt ihn trotzdem zurück', async () => {
    const kid = getDb().members[2]!.id;
    const total = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid].total as number;
    const id = (
      await t.call('POST', '/todos', { cookie: admin, body: { title: 'Schuhe wegräumen', list: 'chores', memberId: kid, repeat: 'daily' } })
    ).json.id as string;
    const before = await total();
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } });
    await t.call('PATCH', `/todos/${id}`, { cookie: admin, body: { noStar: true } });
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: false } });
    expect(await total()).toBe(before);
  });

  it('„Sitzt schon“: nach acht Wochen Vorschlag an die Eltern; „Weiter üben“ und „Ohne Stern“ beenden ihn', async () => {
    const { addDay } = await import('../shared/zone.ts');
    const kid = getDb().members[2]!.id;
    const id = (
      await t.call('POST', '/todos', { cookie: admin, body: { title: 'Tisch decken', list: 'chores', memberId: kid, repeat: 'daily' } })
    ).json.id as string;
    const mine = async () =>
      ((await t.call('GET', '/todos/settled', { cookie: admin })).json as { todoId: string }[]).filter((s) => s.todoId === id);
    const todo = () => getDb().todos.find((x) => x.id === id)!;
    const patch = (body: object, cookie = admin) => t.call('PATCH', `/todos/${id}`, { cookie, body });
    const keep = getDb().todoLog;
    getDb().todoLog = Array.from({ length: 50 }, (_, i) => ({ todoId: id, memberId: kid, day: addDay(today(), -1 - i) }));
    try {
      expect(await mine()).toEqual([]); // gerade erst angelegt
      todo().createdAt = new Date(Date.now() - 100 * 86400_000).toISOString();
      expect(await mine()).toEqual([{ todoId: id, memberId: kid, done: 50, due: 56 }]);
      // nur Eltern: weder sehen noch antworten am Wand-iPad ohne PIN
      expect((await t.call('GET', '/todos/settled', { cookie: wall })).status).toBe(403);
      expect((await patch({ practise: true }, wall)).status).toBe(403);
      expect(todo().starSince).toBeUndefined();

      expect((await patch({ practise: true })).status).toBe(200);
      expect(todo()).toMatchObject({ starSince: today() });
      expect(todo().noStar).toBeUndefined();
      expect(await mine()).toEqual([]);

      await patch({ practise: false }); // Rückgängig, nachdem schon gespeichert war
      expect(await mine()).toHaveLength(1);
      await patch({ noStar: true });
      expect(await mine()).toEqual([]);
      await patch({ noStar: false, practise: false });
      expect(await mine()).toHaveLength(1);
      await patch({ noStar: true });
      await patch({ noStar: false }); // Stern wieder an ⇒ neu üben, nicht gleich wieder vorschlagen
      expect(await mine()).toEqual([]);
      delete todo().starSince;
      await patch({ noStar: false }); // war gar nicht ohne Stern ⇒ nichts beginnt neu
      expect(await mine()).toHaveLength(1);
    } finally {
      getDb().todoLog = keep;
    }
  });

  it('Einkauf und To-Dos bekommen den Schalter nicht', async () => {
    const id = (await t.call('POST', '/todos', { cookie: admin, body: { title: 'Brief abschicken', list: 'todo', noStar: true } })).json
      .id as string;
    expect(getDb().todos.find((x) => x.id === id)!.noStar).toBeUndefined();
  });

  it('Vorwoche fürs Wochenziel: zählt Mo–So der letzten Woche, nicht diese', async () => {
    const kid = getDb().members[2]!.id;
    const { addDay, mondayKey } = await import('../shared/zone.ts');
    const monday = mondayKey(today());
    const keep = getDb().todoLog;
    getDb().todoLog = [
      { todoId: 'a', memberId: kid, day: addDay(monday, -7) },
      { todoId: 'b', memberId: kid, day: addDay(monday, -1) },
      { todoId: 'c', memberId: kid, day: addDay(monday, -8) },
      { todoId: 'd', memberId: kid, day: monday },
    ];
    const s = (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid];
    expect(s).toMatchObject({ week: 1, lastWeek: 2 });
    getDb().todoLog = keep;
  });
});
