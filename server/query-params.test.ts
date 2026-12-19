// Suchparameter (?a=b) laufen wie JSON-Eingaben über query(…) aus validate.ts: Form, Länge, Datum.
import { beforeAll, expect, it } from 'vitest';
import { testApp } from './test-utils';

let t: ReturnType<typeof testApp>;
let admin = '';
beforeAll(async () => {
  t = testApp();
  admin = await t.setupAdmin();
});

it('Suche: zu langer Suchtext wird abgelehnt statt über alle Termine eines Jahres gesucht', async () => {
  expect((await t.call('GET', `/search?q=${'a'.repeat(101)}`, { cookie: admin })).status).toBe(400);
  expect((await t.call('GET', `/search?q=${'a'.repeat(100)}`, { cookie: admin })).status).toBe(200);
});
