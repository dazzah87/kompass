// NUR für Oberflächen-Tests (KOMPASS_E2E=1): Datenstand merken und zurücksetzen, damit jede Testdatei frisch beginnt.
// Im echten Betrieb gibt es diese Routen nicht (app.ts bindet sie nur im Testbetrieb ein); zusätzlich nur für Admins.
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { getDb, replaceData, save } from '../store.ts';
import type { Db } from '../schema.ts';
import { publicHolidays, type HolidayItem } from '../../shared/holidays.ts';
import { adminOnly } from './util.ts';
import { isAutoFeature, UNUSED_DAYS } from '../../shared/featureUse.ts';
import { today } from '../config.ts';
import { hideUnused } from '../featureUse.ts';

export const testingRoutes = new Hono<Env>();
let snapshot: string | null = null;

testingRoutes.post('/test/snapshot', adminOnly, (c) => {
  snapshot = JSON.stringify(getDb());
  return c.json({ ok: true });
});

testingRoutes.post('/test/reset', adminOnly, (c) => {
  if (!snapshot) return c.json({ error: 'Noch kein Stand gemerkt' }, 409);
  replaceData(JSON.parse(snapshot) as Db);
  save('settings', 'members', 'calendars', 'events', 'todos', 'users', 'timetables', 'rewards', 'contacts');
  return c.json({ ok: true });
});

// Ungenutztes ausblenden ohne vier Wochen zu warten: Bereich gilt als zuletzt vor 28 Tagen benutzt, dann prüfen
testingRoutes.post('/test/hide-unused', adminOnly, async (c) => {
  const { feature } = (await c.req.json()) as { feature: unknown };
  if (!isAutoFeature(feature)) return c.json({ error: 'Unbekannter Bereich' }, 400);
  getDb().featureUse[feature] = today(Date.now() - UNUSED_DAYS * 86_400_000);
  return c.json(hideUnused());
});

// Schulferien vorgeben (die Testumgebung hat kein Internet zu OpenHolidays): wie frisch abgerufen speichern
testingRoutes.post('/test/holidays', adminOnly, async (c) => {
  const items = (await c.req.json()) as HolidayItem[];
  const s = getDb().settings.holidays;
  const y = new Date().getFullYear();
  // Feiertage wie im echten Abruf dabei (hier selbst berechnet)
  const pub = s.public ? [y - 1, y, y + 1].flatMap((year) => publicHolidays(year, s.region)) : [];
  getDb().holidayCache = {
    publicRegion: s.public ? s.region : null,
    schoolRegions: s.school ? s.schoolRegions : [],
    fetchedAt: new Date().toISOString(),
    from: `${y - 1}-07-01`,
    to: `${y + 1}-12-31`,
    items: [...pub, ...items],
  };
  save('events');
  return c.json({ ok: true });
});
