// API: Suche ueber Termine, Aufgaben und Listen.
import { Hono } from 'hono';
import type { SearchResult } from '../../shared/types.ts';
import type { Env } from '../auth.ts';
import { getEvents } from '../calendar.ts';
import { getDb } from '../store.ts';
import { f, query } from '../validate.ts';
import { bad } from './util.ts';

const MAX_QUERY = 100;

/** Klein, ohne Akzente: "Fußball" findet "fussball", "Ärzte" findet "arzte" */
export const fold = (s: string) => s.toLocaleLowerCase('de').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '');

export const searchRoutes = new Hono<Env>()
  /** Volltextsuche ueber Termine (-180 bis +365 Tage), Aufgaben/Listen und Essensplan */
  .get('/search', query({ q: f.string() }), async (c) => {
    const q = fold((c.req.valid('query').q ?? '').trim());
    if (q.length < 2) return bad(c, 'Mindestens 2 Zeichen');
    // Jeder Suchbegriff läuft über alle Termine eines Jahres – Länge begrenzen
    if (q.length > MAX_QUERY) return bad(c, `Höchstens ${MAX_QUERY} Zeichen`);
    const terms = q.split(/\s+/);
    const hit = (...fields: (string | undefined)[]) => {
      const text = fold(fields.filter(Boolean).join(' '));
      return terms.every((t) => text.includes(t));
    };
    const now = Date.now();
    const events = (await getEvents(new Date(now - 180 * 86400_000), new Date(now + 365 * 86400_000)))
      .filter((e) => hit(e.title, e.location, e.notes))
      // Kommende zuerst (aufsteigend), danach vergangene (neueste zuerst)
      .sort((a, b) => {
        const da = Date.parse(a.end) - now;
        const db = Date.parse(b.end) - now;
        if (da >= 0 !== db >= 0) return da >= 0 ? -1 : 1;
        return da >= 0 ? da - db : db - da;
      })
      .slice(0, 50);
    const db = getDb();
    const result: SearchResult = {
      events,
      todos: db.todos.filter((t) => hit(t.title)).slice(0, 50),
      meals: db.meals.filter((m) => hit(m.title)).slice(0, 20),
    };
    return c.json(result);
  });
