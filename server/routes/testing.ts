// NUR für Oberflächen-Tests (KOMPASS_E2E=1): Datenstand merken und zurücksetzen, damit jede Testdatei frisch beginnt.
// Im echten Betrieb gibt es diese Routen nicht (app.ts bindet sie nur im Testbetrieb ein); zusätzlich nur für Admins.
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { getDb, replaceData, save } from '../store.ts';
import type { Db } from '../schema.ts';
import { adminOnly } from './util.ts';

export const testingRoutes = new Hono<Env>();
let snapshot: string | null = null;

testingRoutes.post('/test/snapshot', adminOnly, (c) => {
  snapshot = JSON.stringify(getDb());
  return c.json({ ok: true });
});

testingRoutes.post('/test/reset', adminOnly, (c) => {
  if (!snapshot) return c.json({ error: 'Noch kein Stand gemerkt' }, 409);
  replaceData(JSON.parse(snapshot) as Db);
  save('settings', 'members', 'calendars', 'events', 'todos', 'meals', 'users', 'timetables');
  return c.json({ ok: true });
});
