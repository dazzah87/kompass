// Belohnungen gegen Sterne und Wichtige Nummern: Rechte, Sterne zum Einlösen, Zurücknehmen, Erfüllen, Aufräumen.
import { beforeEach, describe, expect, it } from 'vitest';
import { getDb } from './store';
import { testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin = '',
  wall = '',
  kid = '';

beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
  wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
  kid = getDb().members[2]!.id;
  getDb().starTotals[kid] = 30;
});

const stars = async () => (await t.call('GET', '/todos/stars', { cookie: wall })).json[kid] as { total: number; spendable: number };

describe('Belohnungen', () => {
  it('nur Eltern legen fest; Eingaben werden geprüft', async () => {
    expect((await t.call('POST', '/rewards', { cookie: wall, body: { title: 'Eis', icon: '🍦', cost: 20 } })).status).toBe(403);
    expect((await t.call('POST', '/rewards', { cookie: admin, body: { title: 'Eis', icon: '🍦', cost: 0 } })).status).toBe(400);
    const r = await t.call('POST', '/rewards', { cookie: admin, body: { title: 'Eis', icon: '🍦', cost: 20 } });
    expect(r.status).toBe(201);
    expect((await t.call('PATCH', `/rewards/${r.json.id}`, { cookie: admin, body: { cost: 25 } })).json.cost).toBe(25);
    expect((await t.call('DELETE', `/rewards/${r.json.id}`, { cookie: wall })).status).toBe(403);
    expect((await t.call('GET', '/rewards', { cookie: wall })).json.rewards).toHaveLength(1);
  });

  it('einlösen: nur eingeschaltet und mit genug Sternen; Stufen zählen weiter alles', async () => {
    const eis = (await t.call('POST', '/rewards', { cookie: admin, body: { title: 'Eis', icon: '🍦', cost: 20 } })).json.id as string;
    const redeem = () => t.call('POST', `/rewards/${eis}/redeem`, { cookie: wall, body: { memberId: kid } });
    expect((await redeem()).status).toBe(400); // ausgeschaltet
    await t.call('PUT', '/settings', { cookie: admin, body: { todos: { rewards: true } } });
    const r = await redeem();
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ title: 'Eis', cost: 20, doneAt: null });
    expect(await stars()).toMatchObject({ total: 30, spendable: 10 });
    expect((await redeem()).json.error).toMatch(/genug Sterne/);
    expect((await t.call('POST', `/rewards/${eis}/redeem`, { cookie: wall, body: { memberId: 'gibtsnicht' } })).status).toBe(404);
  });

  it('zurücknehmen: Wand-iPad nur kurz danach, Eltern immer; erfüllen nur Eltern; Preisänderung ändert Eingelöstes nicht', async () => {
    await t.call('PUT', '/settings', { cookie: admin, body: { todos: { rewards: true } } });
    const eis = (await t.call('POST', '/rewards', { cookie: admin, body: { title: 'Eis', icon: '🍦', cost: 20 } })).json.id as string;
    const a = (await t.call('POST', `/rewards/${eis}/redeem`, { cookie: wall, body: { memberId: kid } })).json.id as string;
    expect((await t.call('DELETE', `/redemptions/${a}`, { cookie: wall })).status).toBe(200); // vertippt
    expect((await stars()).spendable).toBe(30);
    const b = (await t.call('POST', `/rewards/${eis}/redeem`, { cookie: wall, body: { memberId: kid } })).json.id as string;
    await t.call('PATCH', `/rewards/${eis}`, { cookie: admin, body: { cost: 5 } });
    expect((await stars()).spendable).toBe(10); // eingelöst zum damaligen Preis
    getDb().redemptions.find((r) => r.id === b)!.at = new Date(Date.now() - 3600_000).toISOString();
    expect((await t.call('DELETE', `/redemptions/${b}`, { cookie: wall })).status).toBe(403);
    expect((await t.call('PATCH', `/redemptions/${b}`, { cookie: wall, body: { done: true } })).status).toBe(403);
    expect((await t.call('PATCH', `/redemptions/${b}`, { cookie: admin, body: { done: true } })).json.doneAt).toBeTruthy();
    expect((await t.call('DELETE', `/redemptions/${b}`, { cookie: admin })).status).toBe(200);
  });

  it('Person gelöscht ⇒ ihr Eingelöstes weg, aus Nummern ausgetragen', async () => {
    getDb().redemptions.push({
      id: 'x',
      memberId: kid,
      rewardId: 'r',
      title: 'Eis',
      icon: '🍦',
      cost: 5,
      at: new Date().toISOString(),
      doneAt: null,
    });
    const c = (
      await t.call('POST', '/contacts', {
        cookie: admin,
        body: { name: 'Kinderarzt', phone: '030 1234', kind: 'doctor', memberIds: [kid] },
      })
    ).json.id as string;
    await t.call('DELETE', `/members/${kid}`, { cookie: admin });
    expect(getDb().redemptions).toEqual([]);
    expect(getDb().contacts.find((k) => k.id === c)!.memberIds).toEqual([]);
  });
});

describe('Wichtige Nummern', () => {
  it('alle sehen sie, nur Eltern ändern; ungültige Nummer abgelehnt', async () => {
    expect((await t.call('POST', '/contacts', { cookie: wall, body: { name: 'Schule', phone: '030 99' } })).status).toBe(403);
    expect((await t.call('POST', '/contacts', { cookie: admin, body: { name: 'Schule', phone: 'abc' } })).status).toBe(400);
    const c = await t.call('POST', '/contacts', {
      cookie: admin,
      body: { name: 'Schule', phone: '030 99', kind: 'school', note: 'Sekretariat' },
    });
    expect(c.status).toBe(201);
    expect((await t.call('PATCH', `/contacts/${c.json.id}`, { cookie: admin, body: { note: 'bis 13 Uhr' } })).json).toMatchObject({
      name: 'Schule',
      note: 'bis 13 Uhr',
    });
    expect((await t.call('GET', '/contacts', { cookie: wall })).json).toHaveLength(1);
    expect((await t.call('DELETE', `/contacts/${c.json.id}`, { cookie: wall })).status).toBe(403);
    expect((await t.call('DELETE', `/contacts/${c.json.id}`, { cookie: admin })).status).toBe(200);
  });
});
