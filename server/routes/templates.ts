// API: Vorschläge aus bisherigen Terminen für „Neuer Termin“ – nichts gespeichert, jedes Mal frisch aus den Terminen.
import { Hono } from 'hono';
import type { Env } from '../auth.ts';
import { buildTemplates } from '../../shared/templates.ts';
import { getEvents } from '../calendar.ts';
import { getDb } from '../store.ts';

const DAY = 86_400_000;

export const templateRoutes = new Hono<Env>()
  // Wie GET /events für alle Angemeldeten. Zeitraum = Abgleich-Fenster der Online-Kalender (aus dem Zwischenspeicher,
  // kein zusätzlicher Abruf), dazu ältere eigene Termine aus dem Datenstand.
  .get('/events/templates', async (c) => {
    const now = new Date();
    const from = new Date(+now - 7 * DAY);
    const recent = await getEvents(from, new Date(+now + 56 * DAY));
    const older = getDb().events.filter((e) => Date.parse(e.end) < +from && e.repeat === 'none');
    return c.json(buildTemplates([...older, ...recent], now), 200);
  });
