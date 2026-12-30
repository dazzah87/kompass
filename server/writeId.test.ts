// Erneutes Senden nach verlorener Antwort (gleicher Schlüssel `writeId`) legt nichts doppelt an.
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from './store';
import { testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin = '';
const writeId = 'a1b2c3d4e5f6a7b8c9d0';
beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
});

describe('Termin', () => {
  const body = { title: 'Zahnarzt', start: '2027-03-04T09:00:00Z', end: '2027-03-04T10:00:00Z', allDay: false, memberIds: [] };
  const post = (p: object = {}, cookie = admin) => t.call('POST', '/events', { cookie, body: { ...body, writeId, ...p } });

  it('zweimal mit demselben Schlüssel ⇒ ein Termin, mit dem Stand des zweiten Sendens', async () => {
    const n = getDb().events.length;
    const a = await post();
    expect(a.status).toBe(201);
    expect(a.json.writeId).toBeUndefined();
    const b = await post({ title: 'Zahnarzt Kontrolle' });
    expect(b.status).toBe(200);
    expect(b.json).toMatchObject({ id: a.json.id, title: 'Zahnarzt Kontrolle' });
    expect(getDb().events).toHaveLength(n + 1);
  });

  it('anderer, fehlender oder ungültiger Schlüssel ⇒ neuer Termin', async () => {
    const n = getDb().events.length;
    await post();
    await post({ writeId: 'ffffffffffffffffffff' });
    await post({ writeId: undefined });
    await post({ writeId: 'kurz' });
    await post({ writeId: 'kurz' });
    expect(getDb().events).toHaveLength(n + 5);
  });

  it('erneutes Senden holt inzwischen ausgelassene Tage einer Serie nicht zurück', async () => {
    const a = await post({ repeat: 'weekly' });
    await t.call('POST', `/events/${a.json.id}/skip`, { cookie: admin, body: { date: '2027-03-11' } });
    expect((await post({ repeat: 'weekly' })).json.skip).toEqual(['2027-03-11']);
  });

  it('Wand-iPad ohne Eltern-PIN: erneutes Senden ja, dabei ändern nein', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '2468' } });
    await t.call('PUT', '/settings', { cookie: admin, body: { wall: { kidsCreate: true } } });
    const wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
    const a = await post({}, wall);
    expect(a.status).toBe(201);
    expect((await post({}, wall)).json).toEqual(a.json);
    expect((await post({ title: 'Anders' }, wall)).status).toBe(403);
    expect(getDb().events.find((e) => e.id === a.json.id)!.title).toBe('Zahnarzt');
  });

  it('auch nach einem Neustart des Servers: unverändert noch einmal gesendet ist kein Ändern', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '2468' } });
    await t.call('PUT', '/settings', { cookie: admin, body: { wall: { kidsCreate: true } } });
    const wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
    const a = await post({}, wall);
    getDb().events = JSON.parse(JSON.stringify(getDb().events)); // wie aus db.json gelesen: leere Felder fehlen
    const b = await post({}, wall);
    expect([b.status, b.json]).toEqual([200, a.json]);
  });

  it('gleicher Schlüssel von einem anderen Login ändert den fremden Termin nicht', async () => {
    const other = await t.userCookie(admin, 'eltern1', 'member');
    const a = await post();
    const b = await post({ title: 'Fremd' }, other.cookie);
    expect(b.status).toBe(201);
    expect(getDb().events.find((e) => e.id === a.json.id)!.title).toBe('Zahnarzt');
  });
});

it('Aufgabe: zweimal mit demselben Schlüssel ⇒ eine', async () => {
  const n = getDb().todos.length;
  const post = () => t.call('POST', '/todos', { cookie: admin, body: { title: 'Altpapier', list: 'todo', writeId } });
  const a = await post();
  const b = await post();
  expect([a.status, b.status]).toEqual([201, 200]);
  expect(b.json).toEqual(a.json);
  expect(b.json).not.toHaveProperty('writeId');
  expect(getDb().todos).toHaveLength(n + 1);
});

it('Aufgabe inzwischen abgehakt ⇒ die gleiche noch einmal ist eine neue', async () => {
  const post = () => t.call('POST', '/todos', { cookie: admin, body: { title: 'Hefe', list: 'shopping', writeId } });
  const a = await post();
  await t.call('PATCH', `/todos/${a.json.id}`, { cookie: admin, body: { done: true } });
  const b = await post();
  expect(b.status).toBe(201);
  expect(b.json.id).not.toBe(a.json.id);
});

it('Einkaufsliste: der eigene Eintrag ist beim erneuten Senden kein „steht schon drauf“', async () => {
  const post = (p = {}) => t.call('POST', '/todos', { cookie: admin, body: { title: 'Hefe', list: 'shopping', ...p } });
  await post({ writeId });
  expect((await post({ writeId })).json).not.toHaveProperty('duplicate');
  expect((await post()).json).toHaveProperty('duplicate', true);
});

it('Belohnung: zweimal mit demselben Schlüssel ⇒ einmal eingelöst, auch wenn die Sterne danach nicht mehr reichen', async () => {
  const kid = getDb().members[2]!.id;
  getDb().starTotals[kid] = 30;
  await t.call('PUT', '/settings', { cookie: admin, body: { todos: { rewards: true } } });
  const eis = (await t.call('POST', '/rewards', { cookie: admin, body: { title: 'Eis', icon: '🍦', cost: 20 } })).json.id as string;
  const redeem = () => t.call('POST', `/rewards/${eis}/redeem`, { cookie: admin, body: { memberId: kid, writeId } });
  const a = await redeem();
  const b = await redeem();
  expect([a.status, b.status]).toEqual([201, 200]);
  expect(b.json).toEqual(a.json);
  expect(getDb().redemptions).toHaveLength(1);
  // zurückgenommen ⇒ derselbe Schlüssel löst wieder ein
  await t.call('DELETE', `/redemptions/${a.json.id}`, { cookie: admin });
  expect((await redeem()).status).toBe(201);
});
