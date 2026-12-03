import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { SearchResult, Topic } from '../../shared/types.js';
import { sessionAlive, type Env } from '../auth.js';
import { bus } from '../bus.js';
import { getEvents } from '../calendar.js';
import { getDb } from '../store.js';
import { bad } from './util.js';

export const searchRoutes = new Hono<Env>();

/** Klein, ohne Akzente: "Fußball" findet "fussball", "Ärzte" findet "arzte" */
export const fold = (s: string) => s.toLocaleLowerCase('de').replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '');

/** Volltextsuche ueber Termine (-180 bis +365 Tage), Aufgaben/Listen und Essensplan */
searchRoutes.get('/search', async (c) => {
  const q = fold((c.req.query('q') ?? '').trim());
  if (q.length < 2) return bad(c, 'Mindestens 2 Zeichen');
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

/** Live-Aktualisierung (Server-Sent Events) */
/** Live-Aktualisierung (Server-Sent Events). Endet, sobald die Sitzung widerrufen wird oder ablaeuft. */
searchRoutes.get('/stream', (c) => {
  const sessionId = c.get('session').id;
  return streamSSE(c, async (stream) => {
    let open = true;
    const stop = () => { open = false; bus.off('change', on); };
    const on = (topic: Topic) => {
      if (!sessionAlive(sessionId)) { stop(); void stream.close(); return; }
      void stream.writeSSE({ event: 'change', data: topic });
    };
    bus.on('change', on);
    stream.onAbort(stop);
    await stream.writeSSE({ event: 'hello', data: 'ok' });
    while (open && !stream.aborted) {
      await stream.sleep(25_000);
      if (!sessionAlive(sessionId)) break;
      if (open && !stream.aborted) await stream.writeSSE({ event: 'ping', data: '' });
    }
    stop();
  });
});
