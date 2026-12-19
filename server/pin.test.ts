// Eltern-PIN am Wand-iPad: Kinder können nichts versehentlich (oder absichtlich) löschen oder ändern.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetParentPinForTest as resetElevation } from './parentPin';
import { getDb } from './store';
import { MAX_WALL_EVENTS } from '../shared/types';
import { testApp } from './test-utils';
import { pruneThrottle, resetLoginThrottle } from './auth';
import { fillThrottleForTest } from './throttle';

let t: ReturnType<typeof testApp>;
let admin = '',
  wall = '';
const ev = { title: 'Training', start: '2026-12-10', end: '2026-12-11', allDay: true, memberIds: [] };

beforeEach(async () => {
  t = testApp();
  resetElevation();
  resetLoginThrottle();
  admin = await t.setupAdmin();
  wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
});
afterEach(() => vi.useRealTimers());

const unlock = (pin: string) => t.call('POST', '/pin/unlock', { cookie: wall, body: { pin } });

describe('Eltern-PIN', () => {
  it('nur Eltern legen sie fest (4–6 Ziffern); gespeichert nur verschlüsselt, nie im Export', async () => {
    expect((await t.call('PUT', '/pin', { cookie: wall, body: { pin: '1234' } })).status).toBe(403);
    expect((await t.call('PUT', '/pin', { cookie: admin, body: { pin: '12' } })).status).toBe(400);
    expect((await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } })).status).toBe(200);
    expect(getDb().parentPin).toBeTruthy();
    expect(getDb().parentPin).not.toContain('4711');
    expect((await t.call('GET', '/pin', { cookie: wall })).json).toEqual({ set: true, left: null, locked: 0 });
    expect(JSON.stringify((await t.call('GET', '/admin/export', { cookie: admin })).json)).not.toContain('parentPin');
  });

  it('Wand-iPad ohne PIN: Termine nicht anlegen/ändern/löschen, Aufgaben nur abhaken – Server antwortet „PIN nötig“', async () => {
    const id = (await t.call('POST', '/events', { cookie: admin, body: ev })).json.id as string;
    const todo = (await t.call('POST', '/todos', { cookie: admin, body: { title: 'Zähne', list: 'chores', memberId: null } })).json
      .id as string;
    const denied = [
      await t.call('POST', '/events', { cookie: wall, body: ev }),
      await t.call('PATCH', `/events/${id}`, { cookie: wall, body: { title: 'X' } }),
      await t.call('DELETE', `/events/${id}`, { cookie: wall }),
      await t.call('POST', '/todos', { cookie: wall, body: { title: 'Neu', list: 'chores' } }),
      await t.call('PATCH', `/todos/${todo}`, { cookie: wall, body: { title: 'Umbenannt' } }),
      await t.call('POST', '/todos/clear-done', { cookie: wall, body: { list: 'chores' } }),
      await t.call('PUT', '/settings', { cookie: wall, body: { features: { vacation: true } } }),
    ];
    expect(denied.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403, 200]);
    expect(denied.slice(0, 6).every((r) => r.json.pin === true)).toBe(true);
    expect(getDb().settings.features.vacation).toBe(false); // Wand-iPad: nur das Design
    expect((await t.call('PATCH', `/todos/${todo}`, { cookie: wall, body: { done: true } })).status).toBe(200); // abhaken geht
    expect(getDb().events.some((e) => e.id === id)).toBe(true);
  });

  it('richtige PIN ⇒ 2 Minuten Eltern-Modus (auch Einstellungen), dann von selbst gesperrt; Sperren-Knopf', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    const id = (await t.call('POST', '/events', { cookie: admin, body: ev })).json.id as string;
    expect((await unlock('0000')).status).toBe(401);
    const r = await unlock('4711');
    expect(r.status).toBe(200);
    expect(r.json.left).toBeGreaterThan(119_000);
    expect((await t.call('GET', '/pin', { cookie: wall })).json.left).toBeLessThanOrEqual(120_000);
    expect((await t.call('PATCH', `/events/${id}`, { cookie: wall, body: { title: 'Fußball' } })).status).toBe(200);
    expect((await t.call('PUT', '/settings', { cookie: wall, body: { features: { vacation: true } } })).json.features.vacation).toBe(true);
    expect((await t.call('PUT', '/pin', { cookie: wall, body: { pin: '0000' } })).status).toBe(403); // PIN ändern nur am Eltern-Gerät
    expect((await t.call('GET', '/admin/export', { cookie: wall })).status).toBe(403); // nie Admin
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 2 * 60_000 + 1000);
    expect((await t.call('DELETE', `/events/${id}`, { cookie: wall })).status).toBe(403);
    vi.useRealTimers();
    await unlock('4711');
    await t.call('POST', '/pin/lock', { cookie: wall });
    expect((await t.call('DELETE', `/events/${id}`, { cookie: wall })).status).toBe(403);
  });

  it('Eltern-Modus verlängert sich beim Benutzen – endet nicht mitten im Tippen', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    const id = (await t.call('POST', '/events', { cookie: admin, body: ev })).json.id as string;
    const start = Date.now();
    await unlock('4711');
    vi.useFakeTimers({ now: start + 90_000, toFake: ['Date'] }); // nach 1,5 Min. noch etwas ändern
    const r = await t.call('PATCH', `/events/${id}`, { cookie: wall, body: { title: 'Fußball' } });
    expect(r.status).toBe(200);
    expect(Number(r.headers.get('x-parent-left'))).toBeGreaterThan(119_000); // App erfährt die neue Restzeit
    vi.setSystemTime(start + 3 * 60_000); // ohne Verlängerung wäre jetzt gesperrt
    expect((await t.call('DELETE', `/events/${id}`, { cookie: wall })).status).toBe(200);
    vi.setSystemTime(start + 6 * 60_000); // 2 Min. nichts getan ⇒ gesperrt
    expect((await t.call('GET', '/pin', { cookie: wall })).json.left).toBeNull();
  });

  it('PIN ändern oder löschen beendet einen laufenden Eltern-Modus sofort (auch kein Verlängern mehr)', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    await unlock('4711');
    expect((await t.call('GET', '/pin', { cookie: wall })).json.left).toBeGreaterThan(0);
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '8080' } });
    expect((await t.call('GET', '/pin', { cookie: wall })).json.left).toBeNull();
    expect((await t.call('POST', '/pin/extend', { cookie: wall })).json.left).toBeNull();
    expect((await t.call('POST', '/events', { cookie: wall, body: ev })).status).toBe(403);
    await unlock('8080');
    await t.call('DELETE', '/pin', { cookie: admin });
    expect((await t.call('GET', '/pin', { cookie: wall })).json.left).toBeNull();
  });

  it('Tippen im Formular (ohne Speichern) verlängert über /pin/extend – ein abgelaufener bleibt zu', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    expect((await t.call('POST', '/pin/extend', { cookie: wall })).json.left).toBeNull(); // gesperrt ⇒ bleibt gesperrt
    const start = Date.now();
    await unlock('4711');
    vi.useFakeTimers({ now: start + 100_000, toFake: ['Date'] });
    expect((await t.call('POST', '/pin/extend', { cookie: wall })).json.left).toBeGreaterThan(119_000);
    vi.setSystemTime(start + 3 * 60_000); // ohne Verlängerung wäre jetzt gesperrt
    expect((await t.call('GET', '/pin', { cookie: wall })).json.left).toBeGreaterThan(0);
    vi.setSystemTime(start + 5 * 60_000); // dann 2 Min. nichts ⇒ gesperrt, extend öffnet nicht wieder
    expect((await t.call('POST', '/pin/extend', { cookie: wall })).json.left).toBeNull();
    expect((await t.call('GET', '/pin', { cookie: wall })).json.left).toBeNull();
  });

  it('bloßes Tippen hält ihn höchstens 15 Min. nach der PIN offen; Speichern verlängert weiter', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    const start = Date.now();
    await unlock('4711');
    vi.useFakeTimers({ now: start, toFake: ['Date'] });
    for (let m = 1; m < 15; m++) {
      vi.setSystemTime(start + m * 60_000);
      await t.call('POST', '/pin/extend', { cookie: wall });
    }
    vi.setSystemTime(start + 15 * 60_000 + 1000);
    expect((await t.call('POST', '/pin/extend', { cookie: wall })).json.left).toBeLessThan(60_000); // nicht mehr voll
    vi.setSystemTime(start + 17 * 60_000);
    expect((await t.call('GET', '/pin', { cookie: wall })).json.left).toBeNull();
  });

  it('Abhaken der Kinder verlängert den Eltern-Modus nicht (Eltern gehen weg ⇒ er läuft ab)', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    const todo = (await t.call('POST', '/todos', { cookie: admin, body: { title: 'Zähne putzen', list: 'chores', memberId: null } })).json
      .id as string;
    const start = Date.now();
    await unlock('4711');
    vi.useFakeTimers({ now: start + 90_000, toFake: ['Date'] });
    const r = await t.call('PATCH', `/todos/${todo}`, { cookie: wall, body: { done: true } });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-parent-left')).toBeNull();
    vi.setSystemTime(start + 2 * 60_000 + 1000); // 2 Min. nach der PIN ⇒ gesperrt, trotz Abhaken
    expect((await t.call('GET', '/pin', { cookie: wall })).json.left).toBeNull();
  });

  it('Design umschalten verlängert den Eltern-Modus nicht (Kinder können ihn so nicht offen halten)', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    const start = Date.now();
    await unlock('4711');
    vi.useFakeTimers({ now: start + 90_000, toFake: ['Date'] });
    const r = await t.call('PUT', '/settings', { cookie: wall, body: { theme: 'dark' } });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-parent-left')).toBeNull();
  });

  it('Eltern-Logins bekommen keine Restzeit-Kopfzeile', async () => {
    const r = await t.call('POST', '/events', { cookie: admin, body: ev });
    expect(r.headers.get('x-parent-left')).toBeNull();
  });

  it('Durchprobieren wird gebremst; ohne festgelegte PIN klare Meldung', async () => {
    expect((await unlock('1234')).json.error).toMatch(/Noch keine Eltern-PIN/);
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    for (let i = 0; i < 5; i++) await unlock(String(1000 + i));
    const blocked = await unlock('4711'); // selbst die richtige nicht sofort
    expect(blocked.status).toBe(429);
    expect(blocked.json.retryAfter).toBeGreaterThan(0);
  });

  it('Kind hat sich am Wand-iPad gesperrt: Eltern sehen es am Handy und heben die Sperre auf (das Wand-iPad selbst nicht)', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    expect((await t.call('GET', '/pin', { cookie: admin })).json.locked).toBe(0);
    for (let i = 0; i < 5; i++) await unlock(String(1000 + i));
    const blocked = await unlock('4711');
    expect(blocked.status).toBe(429);
    expect(blocked.json.error).toMatch(/am eigenen Handy aufheben/);
    expect((await t.call('GET', '/pin', { cookie: admin })).json.locked).toBeGreaterThan(0);
    expect((await t.call('POST', '/pin/reset-lock', { cookie: wall })).status).toBe(403);
    expect((await t.call('POST', '/pin/reset-lock', { cookie: admin })).status).toBe(200);
    expect((await t.call('GET', '/pin', { cookie: admin })).json.locked).toBe(0);
    expect((await unlock('4711')).status).toBe(200);
  });

  it('neue PIN festlegen hebt eine Sperre ebenfalls auf', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    for (let i = 0; i < 6; i++) await unlock(String(1000 + i));
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '0815' } });
    expect((await unlock('0815')).status).toBe(200);
  });

  it('Fehlversuche verfallen nicht nach kurzer Pause – kein Neustart bei null nach jeder Sperre', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    for (let i = 0; i < 5; i++) await unlock(String(1000 + i));
    const later = Date.now() + 2 * 3600_000; // Sperre (1 Min.) längst vorbei, Aufräumen lief
    pruneThrottle(later);
    vi.useFakeTimers({ now: later, toFake: ['Date'] });
    expect((await unlock('1005')).status).toBe(401);
    expect((await unlock('4711')).status).toBe(429); // 6. Fehlversuch ⇒ sofort wieder gesperrt
    pruneThrottle(later + 25 * 3600_000); // nach einem Tag ohne Versuch ist der Zähler weg
    vi.setSystemTime(later + 25 * 3600_000);
    expect((await unlock('4711')).status).toBe(200);
  });

  it('richtige Eltern-PIN löscht die Fehlversuche des Kindes nicht', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    for (let i = 0; i < 4; i++) await unlock(String(1000 + i));
    const now = Date.now();
    vi.useFakeTimers({ now, toFake: ['Date'] });
    try {
      for (let i = 0; i < 2; i++) {
        vi.setSystemTime(now + (i + 1) * 3600_000);
        expect((await unlock('4711')).status).toBe(200); // Eltern entsperren
        expect((await unlock('1234')).status).toBe(401);
      }
      for (let i = 0; i < 3; i++) await unlock(String(2000 + i));
      expect((await unlock('4711')).status).toBe(429); // ohne Zurücksetzen längst über 5
    } finally {
      vi.useRealTimers();
    }
  });

  it('viele gleichzeitige Versuche kommen nicht an der Bremse vorbei', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    const all = await Promise.all(Array.from({ length: 20 }, (_, i) => unlock(String(2000 + i))));
    const checked = all.filter((r) => r.status === 401).length;
    expect(checked).toBeGreaterThan(0);
    expect(checked).toBeLessThanOrEqual(5); // höchstens 5 wirklich geprüft, der Rest gesperrt oder „gerade belegt“
    expect(all.filter((r) => r.status === 429)).toHaveLength(20 - checked);
  });

  it('eine Flut von Fehlversuchen unter Zufallsnamen spült die PIN-Sperre nicht weg', async () => {
    await t.call('PUT', '/pin', { cookie: admin, body: { pin: '4711' } });
    for (let i = 0; i < 5; i++) await unlock(String(1000 + i));
    fillThrottleForTest(Array.from({ length: 10_050 }, (_, i) => `u:zufall-${i}`)); // wie viele Logins mit Zufallsnamen
    pruneThrottle();
    expect((await unlock('4711')).status).toBe(429);
  });

  it('Kinder dürfen anlegen: ein vorhandener Urlaub wird ohne PIN nicht verändert, sondern ein eigener angelegt', async () => {
    await t.call('PUT', '/settings', { cookie: admin, body: { wall: { kidsCreate: true } } });
    const vac = (memberIds: string[], title = 'Urlaub') => ({
      title,
      allDay: true,
      start: '2026-12-22',
      end: '2026-12-23',
      memberIds,
      vacation: true,
    });
    const first = (await t.call('POST', '/events', { cookie: admin, body: vac(['m-1']) })).json;
    const r = await t.call('POST', '/events', { cookie: wall, body: vac([], 'Freizeitpark') });
    expect(r.status).toBe(201);
    expect(getDb().events.find((e) => e.id === first.id)).toMatchObject({ title: 'Urlaub', memberIds: ['m-1'] });
  });

  it('Wand-iPad ohne PIN kann nicht beliebig viele Termine anlegen', async () => {
    await t.call('PUT', '/settings', { cookie: admin, body: { wall: { kidsCreate: true } } });
    const me = getDb().users.find((u) => u.role === 'display')!.id;
    const old = { ...ev, start: '2020-01-01', end: '2020-01-02' };
    getDb().events.push(
      ...Array.from(
        { length: MAX_WALL_EVENTS },
        (_, i) => ({ ...old, id: `a${i}`, repeat: 'none', repeatUntil: null, createdBy: me, updatedAt: '' }) as never,
      ),
    );
    expect((await t.call('POST', '/events', { cookie: wall, body: ev })).status).toBe(201); // Vergangenes zählt nicht
    const soon = { ...ev, start: '2099-01-01', end: '2099-01-02' };
    getDb().events.push(
      ...Array.from(
        { length: MAX_WALL_EVENTS },
        (_, i) => ({ ...soon, id: `w${i}`, repeat: 'none', repeatUntil: null, createdBy: me, updatedAt: '' }) as never,
      ),
    );
    expect((await t.call('POST', '/events', { cookie: wall, body: ev })).status).toBe(400);
    expect((await t.call('POST', '/events', { cookie: admin, body: ev })).status).toBe(201); // Eltern weiter
  });

  it('Schalter „Kinder dürfen anlegen“: Anlegen ohne PIN, Ändern/Löschen weiter nur mit PIN', async () => {
    await t.call('PUT', '/settings', { cookie: admin, body: { wall: { kidsCreate: true } } });
    const r = await t.call('POST', '/events', { cookie: wall, body: ev });
    expect(r.status).toBe(201);
    expect((await t.call('POST', '/todos', { cookie: wall, body: { title: 'Lesen', list: 'chores' } })).status).toBe(201);
    expect((await t.call('DELETE', `/events/${r.json.id}`, { cookie: wall })).status).toBe(403);
  });
});
