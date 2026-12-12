import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { testApp } from '../test-utils.ts';
import { getDb } from '../store.ts';
import { fakeFetch, ok } from './fakeFetch.ts';
import { appliances, ensureHomeConnect, forgetHomeConnect, homeConnectError } from './homeConnect.ts';
import { linkOf, setLink } from './links.ts';

const OP = 'BSH.Common.Status.OperationState';
const enc = new TextEncoder();
const list = ok({ data: { homeappliances: [
  { haId: 'W1', name: 'Waschmaschine', type: 'Washer', connected: true },
  { haId: 'D1', name: '', type: 'Dryer', connected: false },
  { haId: 'O1', name: 'Ofen', type: 'Oven', connected: true },
] } });

/** Ereignis-Strom, in den der Test Nachrichten schreibt */
function stream() {
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => { ctrl = c; } });
  return { res: new Response(body, { status: 200 }), send: (t: string) => ctrl.enqueue(enc.encode(t)) };
}
const until = (fn: () => boolean) => vi.waitFor(() => { if (!fn()) throw new Error('noch nicht'); }, { timeout: 2000, interval: 10 });

describe('Home Connect', () => {
  beforeEach(async () => {
    process.env.HOMECONNECT_CLIENT_ID = 'hid'; process.env.HOMECONNECT_CLIENT_SECRET = 'hsec';
    testApp();
    forgetHomeConnect();
    getDb().settings.features.home = true;
    setLink('homeconnect', { secret: { accessToken: 'hc', refreshToken: 'r', expiresAt: Date.now() + 3_600_000 }, connectedAt: '2026-12-12T10:00:00Z', householdId: null });
  });
  afterEach(() => { forgetHomeConnect(); vi.unstubAllGlobals(); });

  it('„Home“ ausgeschaltet ⇒ der laufende Ereignis-Strom endet beim nächsten Lebenszeichen', async () => {
    const s = stream();
    let cancelled = false;
    const body = s.res.body!;
    const res = new Response(new ReadableStream({ pull: async (c) => { const r = await reader.read(); if (r.done) c.close(); else c.enqueue(r.value); }, cancel: () => { cancelled = true; } }), { status: 200 });
    const reader = body.getReader();
    const seen = fakeFetch([[/GET .*\/homeappliances$/, ok({ data: { homeappliances: [] } })], [/GET .*\/events$/, () => res]]);
    ensureHomeConnect();
    await until(() => seen.some((x) => x.url.endsWith('/events')));
    getDb().settings.features.home = false;
    s.send('event: KEEP-ALIVE\ndata: \n\n');
    await until(() => cancelled);
  });

  it('Zugang abgelehnt ⇒ fragt erst nach neuem Verbinden wieder beim Anbieter an (nicht bei jedem Abruf der App)', async () => {
    setLink('homeconnect', { secret: { accessToken: 'alt', refreshToken: 'r', expiresAt: Date.now() - 1000 }, connectedAt: '2026-12-12T10:00:00Z', householdId: null });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const seen = fakeFetch([[/^POST /, ok({ error: 'invalid_grant' }, 400)], [/GET .*\/homeappliances$/, ok({ error: { key: 'invalid_token' } }, 401)]]);
    ensureHomeConnect();
    await until(() => homeConnectError() !== null);
    const calls = seen.length;
    for (let i = 0; i < 3; i++) ensureHomeConnect();
    await new Promise((r) => setTimeout(r, 50));
    expect(seen.length).toBe(calls);
    expect(homeConnectError()).toMatch(/neu verbinden/);
    forgetHomeConnect(); // neu verbunden ⇒ wieder erlaubt
    ensureHomeConnect();
    await until(() => seen.length > calls);
    warn.mockRestore();
  });

  it('lädt Waschmaschine und Trockner und folgt dem Ereignis-Strom', async () => {
    const s = stream();
    const seen = fakeFetch([
      [/GET .*\/homeappliances$/, list],
      [/GET .*\/W1\/status$/, ok({ data: { status: [{ key: OP, value: 'BSH.Common.EnumType.OperationState.Run' }] } })],
      [/GET .*\/W1\/programs\/active$/, ok({ data: { options: [{ key: 'BSH.Common.Option.RemainingProgramTime', value: 3600 }, { key: 'BSH.Common.Option.ProgramProgress', value: 40 }] } })],
      [/GET .*\/events$/, () => s.res],
    ]);
    ensureHomeConnect();
    await until(() => appliances().length === 2);
    expect(appliances().map((a) => [a.id, a.name, a.kind, a.state, a.left, a.progress, a.connected])).toEqual([
      ['D1', 'Trockner', 'dryer', 'off', null, null, false],
      ['W1', 'Waschmaschine', 'washer', 'running', 3600, 40, true],
    ]);
    expect(seen.some((x) => x.url.includes('/D1/'))).toBe(false); // getrenntes Gerät nicht abfragen
    expect(seen[0]!.headers.accept).toBe('application/vnd.bsh.sdk.v1+json');
    await until(() => seen.some((x) => x.url.endsWith('/events')));
    s.send(`event: STATUS\nid: W1\ndata: {"items":[{"key":"BSH.Common.Option.RemainingProgramTime","value":600},{"key":"egal","value":1}]}\n\n`);
    await until(() => appliances()[1]!.left === 600);
    s.send(`event: EVENT\nid: W1\ndata: {"items":[{"key":"BSH.Common.Event.ProgramFinished","value":"x"}]}\n\nevent: DISCONNECTED\nid: W1\ndata: \n\n`);
    await until(() => appliances()[1]!.connected === false);
    expect(appliances()[1]!.state).toBe('done');
    s.send(`event: KEEP-ALIVE\ndata: \n\nevent: STATUS\nid: W1\ndata: kaputt\n\n`); // Unsinn bricht den Strom nicht
    s.send(`event: STATUS\nid: unbekannt\ndata: {}\n\n`);
    expect(homeConnectError()).toBeNull();
  });

  it('entzogener Zugang ⇒ Fehler sichtbar, kein neuer Versuch bis zum neuen Verbinden', async () => {
    fakeFetch([[/GET .*\/homeappliances$/, new Response('', { status: 403 })]]);
    ensureHomeConnect();
    await until(() => homeConnectError() !== null);
    expect(homeConnectError()).toContain('neu verbinden');
    expect(linkOf('homeconnect')).not.toBeNull();
  });

  it('Dienst gestört ⇒ Fehler, später neuer Versuch', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      let n = 0;
      fakeFetch([[/GET .*\/homeappliances$/, () => (++n === 1 ? new Response('', { status: 500 }) : ok({ data: { homeappliances: [] } }))], [/GET .*\/events$/, () => stream().res]]);
      ensureHomeConnect();
      await vi.waitFor(() => expect(homeConnectError()).toContain('500'));
      await vi.advanceTimersByTimeAsync(60_000);
      await vi.waitFor(() => expect(homeConnectError()).toBeNull());
      expect(n).toBe(2);
    } finally { vi.useRealTimers(); }
  });
});
