// Stundenplan „gilt ab“ (Einschulung/Schuljahreswechsel) und Geburtstage aus dem Geburtsdatum – ueber die echte API
import { beforeAll, describe, expect, it } from 'vitest';
import { getDb } from './store';
import { testApp } from './test-utils';

const t = testApp();
let admin = '';
let kid = '';
beforeAll(async () => { admin = await t.setupAdmin(); kid = getDb().members[2]!.id; });
const plan = (subject: string, validFrom?: string | null, extra: object = {}) =>
  ({ periods: [{ start: '08:00', end: '08:45' }], cells: { '1-0': { subject } }, ...(validFrom !== undefined ? { validFrom } : {}), ...extra });
const put = (body: object) => t.call('PUT', `/timetables/${kid}`, { cookie: admin, body });
const mine = async () => ((await t.call('GET', '/timetables', { cookie: admin })).json as { memberId: string; validFrom: string | null; cells: Record<string, { subject: string }> }[])
  .filter((p) => p.memberId === kid).sort((a, b) => (a.validFrom ?? '').localeCompare(b.validFrom ?? ''));

describe('Stundenplan „gilt ab“', () => {
  it('Einschulung: Plan mit Startdatum; weiterer Plan fürs nächste Schuljahr', async () => {
    expect((await put(plan('Mathe', '2027-08-09'))).json.validFrom).toBe('2027-08-09');
    await put(plan('Englisch', '2028-08-14'));
    expect((await mine()).map((p) => [p.validFrom, p.cells['1-0']?.subject])).toEqual([['2027-08-09', 'Mathe'], ['2028-08-14', 'Englisch']]);
  });
  it('Bearbeiten mit geändertem Datum ersetzt den alten Plan – aber nie einen anderen', async () => {
    await put(plan('Mathe+', '2027-08-16', { previousValidFrom: '2027-08-09' }));
    expect((await mine()).map((p) => p.validFrom)).toEqual(['2027-08-16', '2028-08-14']);
    const clash = await put(plan('X', '2028-08-14', { previousValidFrom: '2027-08-16' }));
    expect(clash.json.error).toMatch(/schon einen Stundenplan/);
    expect((await mine()).map((p) => p.cells['1-0']?.subject)).toEqual(['Mathe+', 'Englisch']);
  });
  it('höchstens 3 Pläne pro Person; Löschen nur des gewählten Plans', async () => {
    await put(plan('Alt', null));
    expect((await put(plan('Zuviel', '2029-08-01'))).json.error).toMatch(/Höchstens 3/);
    await t.call('DELETE', `/timetables/${kid}?validFrom=2027-08-16`, { cookie: admin });
    expect((await mine()).map((p) => p.validFrom)).toEqual([null, '2028-08-14']);
    await t.call('DELETE', `/timetables/${kid}?validFrom=`, { cookie: admin });
    expect((await mine()).map((p) => p.validFrom)).toEqual(['2028-08-14']);
    await t.call('DELETE', `/timetables/${kid}`, { cookie: admin });
    expect(await mine()).toEqual([]);
  });
  it('Eltern (mit Eltern-Login) bekommen keinen Stundenplan', async () => {
    const parent = getDb().members[0]!.id;
    await t.userCookie(admin, 'mama', 'member', { memberId: parent });
    const members = (await t.call('GET', '/members', { cookie: admin })).json as { id: string; parent: boolean }[];
    expect(members.find((m) => m.id === parent)?.parent).toBe(true);
    expect(members.find((m) => m.id === kid)?.parent).toBe(false);
    const r = await t.call('PUT', `/timetables/${parent}`, { cookie: admin, body: plan('Mathe') });
    expect(r.json.error).toMatch(/nur für Kinder/);
    expect(getDb().members.find((m) => m.id === parent)).not.toHaveProperty('parent'); // wird nicht gespeichert
  });
  it('ungültiges Datum wird abgelehnt', async () => {
    expect((await put(plan('Mathe', '09.08.2027'))).status).toBe(400);
  });
});

describe('Geburtstage aus dem Geburtsdatum', () => {
  const events = async () => ((await t.call('GET', '/events?from=2027-07-01T00:00:00.000Z&to=2027-08-01T00:00:00.000Z', { cookie: admin })).json as { title: string; start: string; origin: string; memberIds: string[] }[])
    .filter((e) => e.origin === 'birthday');
  it('Geburtsdatum an der Person ⇒ „🎂 … wird N“ jedes Jahr, ohne Termin anzulegen', async () => {
    const r = await t.call('PATCH', `/members/${kid}`, { cookie: admin, body: { birthday: '2021-07-22' } });
    expect(r.json.birthday).toBe('2021-07-22');
    const name = getDb().members.find((m) => m.id === kid)!.name;
    expect(await events()).toMatchObject([{ title: `🎂 ${name} wird 6`, start: '2027-07-22', memberIds: [kid] }]);
  });
  it('Zukunft/Unsinn abgelehnt; leer löscht', async () => {
    expect((await t.call('PATCH', `/members/${kid}`, { cookie: admin, body: { birthday: '2999-01-01' } })).status).toBe(400);
    expect((await t.call('PATCH', `/members/${kid}`, { cookie: admin, body: { birthday: 'gestern' } })).status).toBe(400);
    const cleared = await t.call('PATCH', `/members/${kid}`, { cookie: admin, body: { birthday: '' } });
    expect(cleared.json.birthday).toBeUndefined();
    expect(await events()).toEqual([]);
  });
  it('null löscht ebenfalls (so schickt es die App)', async () => {
    await t.call('PATCH', `/members/${kid}`, { cookie: admin, body: { birthday: '2021-07-22' } });
    const cleared = await t.call('PATCH', `/members/${kid}`, { cookie: admin, body: { birthday: null } });
    expect(cleared.json.birthday).toBeUndefined();
  });
});

describe('Urlaubstage und A/B-Wochen', () => {
  it('Jahresanspruch: 1–100 gespeichert, 0 = nicht mehr verfolgen, Unsinn abgelehnt; nur Eltern', async () => {
    const id = getDb().members[0]!.id;
    expect((await t.call('PATCH', `/members/${id}`, { cookie: admin, body: { vacationDays: 30 } })).json.vacationDays).toBe(30);
    expect((await t.call('PATCH', `/members/${id}`, { cookie: admin, body: { vacationDays: 101 } })).status).toBe(400);
    expect((await t.call('PATCH', `/members/${id}`, { cookie: admin, body: { vacationDays: 2.5 } })).status).toBe(400);
    expect((await t.call('PATCH', `/members/${id}`, { cookie: admin, body: { vacationDays: 0 } })).json.vacationDays).toBeUndefined();
  });

  it('A/B-Plan wird gespeichert (Startwoche auf Montag) und ohne B-Plan wieder entfernt', async () => {
    const periods = [{ start: '08:00', end: '08:45' }];
    const r = await t.call('PUT', `/timetables/${kid}`, { cookie: admin, body: { periods, cells: { '1-0': { subject: 'Mathe' } }, cellsB: { '1-0': { subject: 'Kunst' } }, abStart: '2026-12-09' } });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ cellsB: { '1-0': { subject: 'Kunst' } }, abStart: '2026-12-07' });
    const plain = await t.call('PUT', `/timetables/${kid}`, { cookie: admin, body: { periods, cells: { '1-0': { subject: 'Mathe' } } } });
    expect(plain.json.cellsB).toBeUndefined();
  });
});
