// Serien, die in den Schulferien pausieren (Training, AG …) – mit echten Ferien-Daten aus dem Zwischenspeicher
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb } from './store';
import { testApp } from './test-utils';

const t = testApp();
let admin = '';
beforeAll(async () => {
  admin = await t.setupAdmin();
  const h = getDb().settings.holidays;
  getDb().holidayCache = {
    publicRegion: h.region,
    schoolRegions: h.schoolRegions,
    fetchedAt: new Date().toISOString(),
    from: '2026-07-01',
    to: '2028-12-31',
    items: [{ start: '2027-03-29', end: '2027-04-09', name: 'Osterferien', kind: 'school', regions: h.schoolRegions }],
  };
});

// Di 16:00 woechentlich ab 16.03.2027; Osterferien 29.03.–09.04. -> 30.03. und 06.04. fallen aus
const training = {
  title: 'Fußball',
  start: '2027-03-16T15:00:00.000Z',
  end: '2027-03-16T16:30:00.000Z',
  allDay: false,
  memberIds: [],
  repeat: 'weekly',
};
const days = async (title: string) => {
  const r = await t.call('GET', '/events?from=2027-03-15T00:00:00.000Z&to=2027-04-20T00:00:00.000Z', { cookie: admin });
  return (r.json as { title: string; start: string }[]).filter((e) => e.title === title).map((e) => e.start.slice(0, 10));
};

describe('Serie pausiert in den Schulferien', () => {
  it('mit Schalter: Termine in den Ferien fallen weg, davor und danach bleiben', async () => {
    await t.call('POST', '/events', { cookie: admin, body: { ...training, title: 'Training A', pauseInHolidays: true } });
    expect(await days('Training A')).toEqual(['2027-03-16', '2027-03-23', '2027-04-13']);
  });
  it('ohne Schalter: alle Termine bleiben', async () => {
    await t.call('POST', '/events', { cookie: admin, body: { ...training, title: 'Training B' } });
    expect(await days('Training B')).toEqual(['2027-03-16', '2027-03-23', '2027-03-30', '2027-04-06', '2027-04-13']);
  });
  it('nur für Serien; Schalter bleibt beim Bearbeiten erhalten und lässt sich ausschalten', async () => {
    const once = await t.call('POST', '/events', {
      cookie: admin,
      body: { ...training, title: 'Einmal', repeat: 'none', pauseInHolidays: true },
    });
    expect(once.json.pauseInHolidays).toBeUndefined();
    const s = await t.call('POST', '/events', { cookie: admin, body: { ...training, title: 'Training C', pauseInHolidays: true } });
    const renamed = await t.call('PATCH', `/events/${s.json.id}`, { cookie: admin, body: { title: 'Training C2' } });
    expect(renamed.json.pauseInHolidays).toBe(true);
    const off = await t.call('PATCH', `/events/${s.json.id}`, { cookie: admin, body: { pauseInHolidays: false } });
    expect(off.json.pauseInHolidays).toBeUndefined();
    expect(await days('Training C2')).toContain('2027-03-30');
  });
  it('Schulferien ausgeschaltet: nichts pausiert (keine Ferien-Daten)', async () => {
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { school: false } } });
    expect(await days('Training A')).toContain('2027-03-30');
    await t.call('PUT', '/settings', { cookie: admin, body: { holidays: { school: true } } });
  });
});
