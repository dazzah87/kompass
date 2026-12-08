// Suchparameter (?a=b) laufen wie JSON-Eingaben über query(…) aus validate.ts: Form, Länge, Datum.
import { beforeAll, expect, it } from 'vitest';
import { testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin = '';
beforeAll(async () => { t = testApp(); admin = await t.setupAdmin(); });

it('Suche: zu langer Suchtext wird abgelehnt statt über alle Termine eines Jahres gesucht', async () => {
  expect((await t.call('GET', `/search?q=${'a'.repeat(101)}`, { cookie: admin })).status).toBe(400);
  expect((await t.call('GET', `/search?q=${'a'.repeat(100)}`, { cookie: admin })).status).toBe(200);
});

it('Essensplan: Zeitraum nur als Datum (YYYY-MM-DD), ohne Angabe alles', async () => {
  expect((await t.call('GET', '/meals?from=gestern&to=2026-12-31', { cookie: admin })).status).toBe(400);
  expect((await t.call('GET', '/meals?from=2026-12-01&to=2026-12-31', { cookie: admin })).status).toBe(200);
  expect((await t.call('GET', '/meals', { cookie: admin })).status).toBe(200);
});
