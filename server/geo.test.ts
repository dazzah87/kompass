// Karte im Termin: Nachschlagen nur einmal je Adresse, Bremse 1/s, Kacheln zwischengespeichert, Schalter aus = keine Anfrage.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { testApp } from './test-utils';

const calls: { url: string; at: number; ua?: string }[] = [];
let mode: 'ok' | 'none' | 'down' | 'html' = 'ok';
vi.mock('./net.js', async (orig) => ({
  ...(await orig<typeof import('./net.ts')>()),
  request: vi.fn(async (u: URL) => {
    calls.push({ url: u.toString(), at: Date.now() });
    if (mode === 'down') throw new Error('getaddrinfo ENOTFOUND');
    if (u.hostname === 'tile.openstreetmap.org') {
      if (mode === 'html') return { status: 200, body: '<html>', data: Buffer.from('<html>'), type: 'text/html' };
      return { status: 200, body: '', data: Buffer.from([0x89, 0x50, 0x4e, 0x47]), type: 'image/png' };
    }
    return { status: 200, body: JSON.stringify(mode === 'none' ? [] : [{ lat: '52.5163', lon: '13.3777', display_name: 'x' }]) };
  }),
}));
const { geocode, setGap, clearTiles } = await import('./geo');
const { getDb } = await import('./store');

let t: ReturnType<typeof testApp>;
let admin: string;
beforeEach(async () => {
  t = testApp(); admin = await t.setupAdmin();
  getDb().geoCache = {}; getDb().settings.calendar.map = true; clearTiles(); setGap(0);
  calls.length = 0; mode = 'ok';
});

describe('Ort nachschlagen', () => {
  it('fragt je Adresse nur einmal (auch anders geschrieben), Antwort lat/lon', async () => {
    const r = await t.call('GET', '/geo?q=Musterstraße%201,%20Berlin', { cookie: admin });
    expect(r.json).toEqual({ lat: 52.5163, lon: 13.3777 });
    expect((await t.call('GET', '/geo?q=musterstraße%20%201,%20berlin', { cookie: admin })).json).toEqual({ lat: 52.5163, lon: 13.3777 });
    expect(calls).toHaveLength(1);
    const u = new URL(calls[0].url);
    expect(u.hostname).toBe('nominatim.openstreetmap.org');
    expect(u.searchParams.get('limit')).toBe('1');
  });
  it('gleichzeitige Anfragen derselben Adresse ⇒ eine Abfrage', async () => {
    await Promise.all([geocode('Kita Sonnenschein'), geocode('Kita Sonnenschein'), geocode('kita sonnenschein')]);
    expect(calls).toHaveLength(1);
  });
  it('höchstens eine Anfrage pro Abstand (Regel: 1 pro Sekunde)', async () => {
    setGap(120);
    await Promise.all([geocode('Ort A'), geocode('Ort B'), geocode('Ort C')]);
    const gaps = calls.slice(1).map((c, i) => c.at - calls[i].at);
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(115);
  });
  it('zu viele wartende Anfragen werden abgelehnt statt endlos angestellt', async () => {
    setGap(30);
    const all = await Promise.allSettled(Array.from({ length: 25 }, (_, i) => geocode(`Ort Nummer ${i}`)));
    expect(all.filter((r) => r.status === 'rejected').length).toBeGreaterThanOrEqual(4);
    expect(calls.length).toBeLessThanOrEqual(21);
  });
  it('nicht gefunden wird gemerkt; Netzfehler nicht (nächstes Öffnen versucht es neu)', async () => {
    mode = 'none';
    expect((await t.call('GET', '/geo?q=Nirgendwo%20123', { cookie: admin })).json).toEqual({ lat: null, lon: null });
    await t.call('GET', '/geo?q=Nirgendwo%20123', { cookie: admin });
    expect(calls).toHaveLength(1);
    mode = 'down';
    expect((await t.call('GET', '/geo?q=Anderswo', { cookie: admin })).status).toBe(502);
    mode = 'ok';
    expect((await t.call('GET', '/geo?q=Anderswo', { cookie: admin })).json.lat).toBe(52.5163);
  });
  it('Schalter aus ⇒ keine Anfrage nach draußen; Links/Online-Treffen werden nie nachgeschlagen', async () => {
    getDb().settings.calendar.map = false;
    expect((await t.call('GET', '/geo?q=Musterstraße%201', { cookie: admin })).json).toEqual({ lat: null, lon: null });
    expect((await t.call('GET', '/geo/tile/16/35203/21493', { cookie: admin })).status).toBe(404);
    getDb().settings.calendar.map = true;
    expect((await t.call('GET', '/geo?q=https://example.org/zoom', { cookie: admin })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe('Kartenbilder', () => {
  it('holt über den Server, zwischengespeichert; ungültige Adressen und Nicht-Bilder abgelehnt', async () => {
    const a = await t.call('GET', '/geo/tile/16/35203/21493', { cookie: admin });
    expect(a.status).toBe(200);
    await t.call('GET', '/geo/tile/16/35203/21493', { cookie: admin });
    expect(calls.map((c) => c.url)).toEqual(['https://tile.openstreetmap.org/16/35203/21493.png']);
    expect((await t.call('GET', '/geo/tile/16/99999999/1', { cookie: admin })).status).toBe(400);
    expect((await t.call('GET', '/geo/tile/20/1/1', { cookie: admin })).status).toBe(400);
    expect((await t.call('GET', '/geo/tile/10/1/1', { cookie: admin })).status).toBe(400); // nur die Karten-Zoomstufe
    mode = 'html';
    expect((await t.call('GET', '/geo/tile/16/1/1', { cookie: admin })).status).toBe(502);
  });
  it('ohne Anmeldung gesperrt', async () => {
    expect((await t.call('GET', '/geo?q=Musterstraße%201')).status).toBe(401);
  });
});
