// Urlaubstage je Person über die echte API: nur der Verwalter trägt ein, alle sehen den Stand
import { beforeAll, describe, expect, it } from 'vitest';
import { today } from './config';
import { getDb } from './store';
import { testApp } from './test-utils';

const t = testApp();
let admin = '';
let id = '';
const year = Number(today().slice(0, 4));
beforeAll(async () => {
  admin = await t.setupAdmin();
  id = getDb().members[0]!.id;
});
const put = (body: object, cookie = admin, who = id) => t.call('PUT', `/members/${who}/leave`, { cookie, body });

describe('PUT /members/:id/leave', () => {
  it('Anspruch und Resturlaub speichern, einzeln ändern, mit 0 entfernen', async () => {
    expect((await put({ days: 30 })).json.leave).toEqual({ days: 30, carry: {} });
    expect((await put({ year: year + 1, carry: 4.5 })).json.leave).toEqual({ days: 30, carry: { [year + 1]: 4.5 } });
    const list = (await t.call('GET', '/members', { cookie: admin })).json as { id: string; leave?: unknown }[];
    expect(list.find((m) => m.id === id)!.leave).toEqual({ days: 30, carry: { [year + 1]: 4.5 } });
    await put({ year: year + 1, carry: 0 });
    expect((await put({ days: 0 })).json).not.toHaveProperty('leave');
  });

  it('Falsches ⇒ 400 bzw. 404, nichts gespeichert', async () => {
    expect((await put({ days: 101 })).status).toBe(400);
    expect((await put({ days: '30' })).status).toBe(400);
    expect((await put({ year: year + 5, carry: 3 })).status).toBe(400);
    expect((await put({ days: 30 }, admin, 'gibt-es-nicht')).status).toBe(404);
    expect(getDb().members[0]!.leave).toBeUndefined();
  });

  it('Elternteil ohne Verwalter-Rechte: 403 – auch über PATCH kommt nichts durch', async () => {
    await t.call('POST', '/users', {
      cookie: admin,
      body: { username: 'nutzer2', password: 'geheim-geheim-2', displayName: 'Nutzer 2', role: 'member' },
    });
    const parent = (await t.call('POST', '/auth/login', { body: { username: 'nutzer2', password: 'geheim-geheim-2' } })).cookie!;
    expect((await put({ days: 40 }, parent)).status).toBe(403);
    expect((await t.call('PATCH', `/members/${id}`, { cookie: parent, body: { leave: { days: 40, carry: {} } } })).status).toBe(200);
    expect(getDb().members[0]!.leave).toBeUndefined();
  });
});
