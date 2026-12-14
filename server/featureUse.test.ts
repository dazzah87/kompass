// Ungenutztes ausblenden: Melden, Frist, Ausblenden, Wiedereinschalten, Stundenplan in Gebrauch.
import { beforeEach, describe, expect, it } from 'vitest';
import { hideUnused, usageList } from './featureUse';
import { migrate } from './migrations';
import { DB_VERSION, seed } from './schema';
import { getDb } from './store';
import { testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin = '',
  wall = '';
const DAY = 86_400_000;
const now = Date.parse('2026-12-09T10:00:00Z');

beforeEach(async () => {
  t = testApp();
  admin = await t.setupAdmin();
  wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
});

describe('Ungenutztes ausblenden', () => {
  it('neu eingeschaltet: Frist beginnt; nach 28 Tagen ohne Öffnen aus und vermerkt', async () => {
    await t.call('PUT', '/settings', { cookie: admin, body: { features: { contacts: true } } });
    const since = getDb().featureUse.contacts!;
    expect(since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const start = Date.parse(`${since}T12:00:00Z`);
    expect(hideUnused(start + 27 * DAY)).toEqual([]);
    expect(hideUnused(start + 28 * DAY)).toEqual(['contacts']);
    expect(getDb().settings.features.contacts).toBe(false);
    expect(getDb().settings.autoHidden.contacts).toBeTruthy();
    // wieder eingeschaltet: Vermerk weg, neue Frist
    await t.call('PUT', '/settings', { cookie: admin, body: { features: { contacts: true } } });
    expect(getDb().settings.autoHidden).toEqual({});
    expect(getDb().settings.features.contacts).toBe(true);
  });

  it('Öffnen zählt – auch vom Wand-iPad; Unbekanntes wird abgelehnt', async () => {
    getDb().settings.features.vacation = true;
    getDb().featureUse.vacation = '2026-01-01';
    expect((await t.call('POST', '/usage', { cookie: wall, body: { feature: 'vacation' } })).status).toBe(200);
    expect(getDb().featureUse.vacation).not.toBe('2026-01-01');
    expect((await t.call('POST', '/usage', { cookie: wall, body: { feature: 'weather' } })).status).toBe(400);
    expect((await t.call('POST', '/usage', { body: { feature: 'vacation' } })).status).toBe(401);
  });

  it('Einkaufsliste zählt beim Eintragen und Abhaken', async () => {
    getDb().settings.features.shopping = true;
    getDb().featureUse.shopping = '2026-01-01';
    await t.call('POST', '/todos', { cookie: admin, body: { title: 'Milch', list: 'shopping' } });
    expect(getDb().featureUse.shopping).not.toBe('2026-01-01');
    getDb().featureUse.shopping = '2026-01-01';
    await t.call('POST', '/todos', { cookie: admin, body: { title: 'Zettel', list: 'todo' } });
    expect(getDb().featureUse.shopping).toBe('2026-01-01');
  });

  it('Listen aus: Einkaufsliste wird nicht still ausgeblendet; wieder an ⇒ volle Frist', () => {
    const db = getDb();
    db.settings.features.shopping = true;
    db.settings.features.lists = false;
    db.featureUse.shopping = '2026-01-01';
    expect(hideUnused(now)).toEqual([]);
    expect(db.settings.features.shopping).toBe(true);
    db.settings.features.lists = true; // wieder eingeschaltet: Frist läuft ab dem letzten Tag mit Listen aus
    expect(hideUnused(now + 27 * DAY)).toEqual([]);
    // Gegenprobe: Listen an und lange nicht benutzt ⇒ aus
    expect(hideUnused(now + 29 * DAY)).toContain('shopping');
  });

  it('Stundenplan eines Kindes bleibt, auch ungeöffnet (erscheint in „Mein Tag“)', () => {
    const kid = getDb().members[2]!.id;
    getDb().settings.features.school = true;
    getDb().featureUse.school = '2026-01-01';
    getDb().timetables = [{ memberId: kid, validFrom: null, periods: [], cells: { '1-0': { subject: 'Mathe' } } }];
    expect(hideUnused(now)).not.toContain('school');
    getDb().timetables = [];
    expect(hideUnused(now)).toContain('school');
  });

  it('Zustand: Nutzung je Bereich über GET /admin/status – nur für Eltern', async () => {
    const kid = getDb().members[2]!.id;
    getDb().settings.features.school = true;
    getDb().featureUse.school = '2026-12-01';
    getDb().timetables = [{ memberId: kid, validFrom: null, periods: [], cells: { '1-0': { subject: 'Mathe' } } }];
    getDb().settings.features.vacation = false;
    getDb().settings.autoHidden.vacation = '2026-12-02';
    const r = await t.call('GET', '/admin/status', { cookie: admin });
    expect(r.status).toBe(200);
    const usage = (r.json as { usage: ReturnType<typeof usageList> }).usage;
    expect(usage.find((u) => u.feature === 'school')).toEqual({
      feature: 'school',
      on: true,
      lastUsed: '2026-12-01',
      hiddenOn: null,
      inUse: true,
    });
    expect(usage.find((u) => u.feature === 'vacation')).toMatchObject({ on: false, hiddenOn: '2026-12-02', inUse: false });
    expect(usage.map((u) => u.feature)).toEqual(['shopping', 'school', 'contacts', 'vacation']);
    expect((await t.call('GET', '/admin/status', { cookie: wall })).status).toBe(403);
  });

  it('v43 → 44: nach dem Update verschwindet nichts sofort', () => {
    const old = {
      ...seed(),
      version: 43,
      settings: { ...seed().settings, features: { ...seed().settings.features, contacts: true } },
    } as Record<string, unknown>;
    delete old.featureUse;
    const db = migrate(old);
    expect(db.version).toBe(DB_VERSION);
    expect(db.featureUse).toEqual({});
    expect(db.settings.autoHidden).toEqual({});
  });
});
