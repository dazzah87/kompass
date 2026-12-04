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
    const stars = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid];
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

  it('altes Protokoll wird aufgeräumt', () => {
    getDb().todoLog.push({ todoId: 'x', memberId: 'm', day: '2020-01-01' });
    maintainTodos();
    expect(getDb().todoLog.some((l) => l.day === '2020-01-01')).toBe(false);
  });
});
