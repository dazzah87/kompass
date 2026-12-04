// „Mein Tag“: Sterne zählen erledigte Kinder-Aufgaben der Woche – am Wand-Display abhakbar.
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb, maintainTodos } from './store.ts';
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
    const kid = getDb().members[2].id;
    const mk = async (memberId: string | null) => (await t.call('POST', '/todos', { cookie: admin, body: { title: 'Zähne putzen', list: 'chores', memberId, repeat: 'daily' } })).json.id as string;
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

  it('Gesamt-Sterne für die Stufen: zählen mit, bleiben nach dem Aufräumen des Protokolls', async () => {
    const kid = getDb().members[2].id;
    const total = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid].total as number;
    const before = await total();
    const id = (await t.call('POST', '/todos', { cookie: admin, body: { title: 'Bett machen', list: 'chores', memberId: kid, repeat: 'daily' } })).json.id as string;
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } });
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } }); // doppelt = ein Stern
    expect(await total()).toBe(before + 1);
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: false } });
    expect(await total()).toBe(before);
    await t.call('PATCH', `/todos/${id}`, { cookie: wall, body: { done: true } });
    getDb().todoLog = []; // wie nach 5 Wochen
    expect(await total()).toBe(before + 1);
  });

  it('altes Protokoll wird aufgeräumt', () => {
    getDb().todoLog.push({ todoId: 'x', memberId: 'm', day: '2020-01-01' });
    maintainTodos();
    expect(getDb().todoLog.some((l) => l.day === '2020-01-01')).toBe(false);
  });
});
