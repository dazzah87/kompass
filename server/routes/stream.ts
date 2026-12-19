// API: Live-Aktualisierung per Server-Sent Events.
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { LIVE_PING_MS } from '../../shared/live.ts';
import type { Topic } from '../../shared/types.ts';
import { sessionAlive, type Env } from '../auth.ts';
import { bus } from '../bus.ts';

export const streamRoutes = new Hono<Env>()
  /** Live-Aktualisierung (Server-Sent Events). Endet, sobald die Sitzung widerrufen wird oder ablaeuft. */
  .get('/stream', (c) => {
    const sessionId = c.get('session').id;
    return streamSSE(c, async (stream) => {
      let open = true;
      const stop = () => {
        open = false;
        bus.off('change', on);
      };
      const on = (topic: Topic) => {
        if (!sessionAlive(sessionId)) {
          stop();
          void stream.close();
          return;
        }
        void stream.writeSSE({ event: 'change', data: topic });
      };
      bus.on('change', on);
      stream.onAbort(stop);
      await stream.writeSSE({ event: 'hello', data: 'ok' });
      while (open && !stream.aborted) {
        await stream.sleep(LIVE_PING_MS);
        if (!sessionAlive(sessionId)) break;
        if (open && !stream.aborted) await stream.writeSSE({ event: 'ping', data: '' });
      }
      stop();
    });
  });
