import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fakeFetch, ok } from '../fakeFetch.ts';
import { resetPlex } from '../plex/api.ts';
import { DATA_DIR, flush, getDb } from '../store.ts';
import { testApp } from '../test-utils.ts';

const TOKEN = 'abcDEF123-geheim';
const URL_ = 'http://127.0.0.1:32400';
const sessions = { MediaContainer: { Metadata: [{ type: 'track', sessionKey: '7', ratingKey: '42', title: 'Lied', grandparentTitle: 'Band', parentTitle: 'Album', parentThumb: '/library/metadata/40/thumb/1', Player: { title: 'iPhone', state: 'playing' } }] } };
const png = Buffer.from('89504e470d0a1a0a', 'hex');

/** Plex-Server zum Nachstellen: richtiger Schlüssel ⇒ Sitzungen und Cover, sonst 401 */
const plex = () => fakeFetch([
  [/GET http:\/\/127\.0\.0\.1:32400\/status\/sessions$/, (s) => (s.headers['x-plex-token'] === TOKEN ? ok(sessions) : new Response('', { status: 401 }))],
  [/GET http:\/\/127\.0\.0\.1:32400\/photo\/:\/transcode\?/, (s) => (s.headers['x-plex-token'] === TOKEN ? new Response(png, { headers: { 'content-type': 'image/png' } }) : new Response('', { status: 401 }))],
]);

describe('API: Plexamp-Karte', () => {
  let t: ReturnType<typeof testApp>;
  let admin: string;
  beforeEach(async () => { t = testApp(); admin = await t.setupAdmin(); resetPlex(); getDb().settings.features.home = true; });
  afterEach(() => vi.unstubAllGlobals());

  it('Verbinden: falscher Schlüssel ⇒ 400, nichts gespeichert; richtig ⇒ gespeichert, Schlüssel nie in der Antwort und nur verschlüsselt in db.json', async () => {
    plex();
    const wrong = await t.call('POST', '/plex/connect', { cookie: admin, body: { url: URL_, token: 'falsch-falsch' } });
    expect(wrong).toMatchObject({ status: 400, json: { error: 'Plex-Schlüssel stimmt nicht' } });
    expect(getDb().plex).toBeNull();
    const badUrl = await t.call('POST', '/plex/connect', { cookie: admin, body: { url: 'file:///etc/passwd', token: TOKEN } });
    expect(badUrl.status).toBe(400);

    const r = await t.call('POST', '/plex/connect', { cookie: admin, body: { url: `${URL_}/`, token: TOKEN } });
    expect(r).toMatchObject({ status: 200, json: { connected: true, url: URL_ } });
    expect(JSON.stringify(r.json)).not.toContain(TOKEN);
    await flush();
    const file = readFileSync(join(DATA_DIR, 'db.json'), 'utf8');
    expect(file).not.toContain(TOKEN);
    expect(JSON.parse(file).plex.url).toBe(URL_);
  });

  it('Karte: alle sehen Titel und Cover (ohne Schlüssel); Trennen ⇒ Karte weg', async () => {
    const seen = plex();
    expect((await t.call('GET', '/home/plex', { cookie: admin })).json).toEqual({ configured: false, now: [], error: null });
    await t.call('POST', '/plex/connect', { cookie: admin, body: { url: URL_, token: TOKEN } });
    const kid = (await t.userCookie(admin, 'nutzer3', 'display')).cookie;
    const home = await t.call('GET', '/home/plex', { cookie: kid });
    expect(home.json).toEqual({ configured: true, error: null, now: [{ key: '7', title: 'Lied', artist: 'Band', album: 'Album', player: 'iPhone', playing: true, cover: 'c42' }] });
    expect(JSON.stringify(home.json)).not.toContain(TOKEN);
    const cover = await t.app.request('/api/home/plex/cover/c42', { headers: { cookie: kid } });
    expect(cover.status).toBe(200);
    expect(cover.headers.get('content-type')).toBe('image/png');
    expect(seen.find((s) => s.url.includes('/photo/'))!.url).toContain(encodeURIComponent('/library/metadata/40/thumb/1'));
    // Gegenprobe: unbekannter Schlüssel ⇒ kein Abruf beim Plex-Server
    const n = seen.length;
    expect((await t.call('GET', '/home/plex/cover/c999', { cookie: kid })).status).toBe(404);
    expect(seen.length).toBe(n);
    // Verbinden/Trennen nur Eltern
    expect((await t.call('DELETE', '/plex', { cookie: kid })).status).toBe(403);
    await t.call('DELETE', '/plex', { cookie: admin });
    expect((await t.call('GET', '/home/plex', { cookie: kid })).json.configured).toBe(false);
  });

  it('zwischengespeichert: zwei Abfragen kurz hintereinander ⇒ ein Abruf; Plex weg ⇒ verständlicher Fehler', async () => {
    const seen = plex();
    await t.call('POST', '/plex/connect', { cookie: admin, body: { url: URL_, token: TOKEN } });
    resetPlex();
    const before = seen.length;
    await Promise.all([t.call('GET', '/home/plex', { cookie: admin }), t.call('GET', '/home/plex', { cookie: admin })]); // gleichzeitig
    await t.call('GET', '/home/plex', { cookie: admin });
    expect(seen.length - before).toBe(1);
    // Cover: einmal bei Plex umgerechnet, danach aus dem Speicher
    await t.call('GET', '/home/plex/cover/c42', { cookie: admin });
    await t.call('GET', '/home/plex/cover/c42', { cookie: admin });
    expect(seen.filter((s) => s.url.includes('/photo/'))).toHaveLength(1);
    // Riesige Antwort ohne Längenangabe ⇒ abgebrochen, verständlicher Fehler
    resetPlex();
    const huge = new ReadableStream({ pull(c) { c.enqueue(new Uint8Array(64 * 1024)); } });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(huge, { status: 200 })));
    expect((await t.call('GET', '/home/plex', { cookie: admin })).json.error).toBe('Antwort vom Plex-Server zu groß');
    resetPlex();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    expect((await t.call('GET', '/home/plex', { cookie: admin })).json).toEqual({ configured: true, now: [], error: 'Plex-Server nicht erreichbar' });
  });

  it('HomeKit aus ⇒ 404', async () => {
    getDb().settings.features.home = false;
    expect((await t.call('GET', '/home/plex', { cookie: admin })).status).toBe(404);
  });
});
