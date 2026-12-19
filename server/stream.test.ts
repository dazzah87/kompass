// Live-Aktualisierung (SSE): Aenderungen kommen an, widerrufene Sitzungen werden getrennt, nichts bleibt haengen
import { beforeAll, describe, expect, it } from 'vitest';
import { bus } from './bus';
import { testApp } from './test-utils';

const t = testApp();
let admin = '';
beforeAll(async () => {
  admin = await t.setupAdmin();
});

/** Oeffnet den Stream und liefert eine Funktion, die bis zum naechsten Ereignis liest (oder null bei Ende). */
async function open(cookie: string) {
  const ctl = new AbortController();
  const res = await t.app.request('/api/stream', { headers: { cookie }, signal: ctl.signal });
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const next = async (): Promise<{ event: string; data: string } | null> => {
    for (;;) {
      const i = buf.indexOf('\n\n');
      if (i >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        return { event: /event: (.*)/.exec(block)?.[1] ?? '', data: /data: (.*)/.exec(block)?.[1] ?? '' };
      }
      const { value, done } = await reader.read();
      if (done) return null;
      buf += dec.decode(value, { stream: true });
    }
  };
  return {
    res,
    next,
    close: () => {
      ctl.abort();
      return reader.cancel().catch(() => {});
    },
  };
}

describe('Live-Aktualisierung', () => {
  it('ohne Anmeldung keine Verbindung', async () => {
    expect((await t.app.request('/api/stream')).status).toBe(401);
  });

  it('meldet Änderungen an alle offenen Geräte', async () => {
    const wall = (await t.userCookie(admin, 'wand', 'display')).cookie;
    const a = await open(admin);
    const b = await open(wall);
    expect(a.res.headers.get('content-type')).toMatch(/text\/event-stream/);
    expect(await a.next()).toEqual({ event: 'hello', data: 'ok' });
    expect(await b.next()).toEqual({ event: 'hello', data: 'ok' });
    await t.call('POST', '/todos', { cookie: admin, body: { title: 'Butter', list: 'shopping' } });
    expect(await a.next()).toEqual({ event: 'change', data: 'todos' });
    expect(await b.next()).toEqual({ event: 'change', data: 'todos' });
    await a.close();
    await b.close();
  });

  it('widerrufene Sitzung: Verbindung endet bei der nächsten Änderung', async () => {
    const { cookie } = await t.userCookie(admin, 'eltern2', 'member');
    const s = await open(cookie);
    await s.next(); // hello
    await t.call('POST', '/auth/logout', { cookie });
    bus.emit('change', 'todos');
    expect(await s.next()).toBeNull();
  });

  it('getrennte Verbindungen hinterlassen keine Zuhörer (kein Speicherleck)', async () => {
    const base = bus.listenerCount('change');
    const conns = await Promise.all(Array.from({ length: 5 }, () => open(admin)));
    for (const c of conns) await c.next();
    expect(bus.listenerCount('change')).toBe(base + 5);
    for (const c of conns) await c.close();
    await new Promise((r) => setTimeout(r, 50));
    expect(bus.listenerCount('change')).toBe(base);
  });
});
