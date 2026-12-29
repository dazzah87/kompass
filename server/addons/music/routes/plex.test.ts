import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fakeFetch, ok, type Seen } from '../../../fakeFetch.ts';
import { PlexError, plexFetch } from '../plex/client.ts';
import { resetPlex, SHELF_MAX } from '../plex/library.ts';
import { parseItems } from '../../../../shared/addons/music/plexParse.ts';
import { withIdleTimeout } from '../plex/stream.ts';
import { forgetLists, warmPlex } from '../plex/warm.ts';
import { jobList } from '../../../jobs.ts';
import { resetJobs, runJob } from '../../../schedule.ts';
import { DATA_DIR, flush, getDb } from '../../../store.ts';
import { testApp } from '../../../test-utils.ts';
import { bugText } from '../../../errorKind.ts';

const TOKEN = 'abcDEF123-geheim';
const URL_ = 'http://127.0.0.1:32400';
const P = 'http:\\/\\/127\\.0\\.0\\.1:32400';
const audio = Buffer.from('ID3-fake-flac-0123456789');
const track = {
  type: 'track',
  ratingKey: '41',
  title: 'Lied',
  grandparentTitle: 'Band',
  parentTitle: 'Album',
  parentRatingKey: '40',
  grandparentRatingKey: '30',
  parentThumb: '/library/metadata/40/thumb/1',
  Media: [{ Part: [{ key: '/library/parts/9/1/file.flac', container: 'flac' }] }],
};
const album = { type: 'album', ratingKey: '40', title: 'Album', parentTitle: 'Band', thumb: '/library/metadata/40/thumb/1' };
const artist = { type: 'artist', ratingKey: '30', title: 'Band', thumb: '/library/metadata/30/thumb/2' };
const authed = (s: Seen, body: () => Response) => (s.headers['x-plex-token'] === TOKEN ? body() : new Response('', { status: 401 }));

/** Plex-Server zum Nachstellen: Bibliothek, Alben, Titel, Suche, Cover, Datei mit Range */
const plex = () =>
  fakeFetch([
    [
      new RegExp(`GET ${P}/library/sections$`),
      (s) => authed(s, () => ok({ MediaContainer: { Directory: [{ type: 'artist', key: '4' }] } })),
    ],
    [new RegExp(`GET ${P}/library/sections/4/all\\?type=9`), (s) => authed(s, () => ok({ MediaContainer: { Metadata: [album] } }))],
    [new RegExp(`GET ${P}/library/sections/4/all\\?type=8`), (s) => authed(s, () => ok({ MediaContainer: { Metadata: [artist] } }))],
    [new RegExp(`GET ${P}/library/metadata/40$`), (s) => authed(s, () => ok({ MediaContainer: { Metadata: [album] } }))],
    [new RegExp(`GET ${P}/library/metadata/40/children$`), (s) => authed(s, () => ok({ MediaContainer: { Metadata: [track] } }))],
    [new RegExp(`GET ${P}/library/metadata/41$`), (s) => authed(s, () => ok({ MediaContainer: { Metadata: [track] } }))],
    [
      new RegExp(`GET ${P}/hubs/search\\?`),
      (s) =>
        authed(s, () =>
          ok({
            MediaContainer: {
              Hub: [
                { type: 'album', Metadata: [album] },
                { type: 'track', Metadata: [track] },
              ],
            },
          }),
        ),
    ],
    [
      new RegExp(`GET ${P}/photo/:/transcode\\?`),
      (s) => authed(s, () => new Response(Buffer.from('89504e47', 'hex'), { headers: { 'content-type': 'image/png' } })),
    ],
    [
      new RegExp(`GET ${P}/library/parts/9/1/file\\.flac$`),
      (s) =>
        authed(s, () =>
          s.headers.range === 'bytes=4-7'
            ? new Response(audio.subarray(4, 8), {
                status: 206,
                headers: { 'content-type': 'audio/flac', 'content-range': `bytes 4-7/${audio.length}`, 'content-length': '4' },
              })
            : s.headers.range === 'bytes=999-'
              ? new Response('', { status: 416, headers: { 'content-range': `bytes */${audio.length}` } })
              : new Response(audio, { headers: { 'content-type': 'audio/flac', 'content-length': String(audio.length) } }),
        ),
    ],
  ]);

describe('API: Plex-Musik', () => {
  let t: ReturnType<typeof testApp>;
  let admin: string;
  beforeEach(async () => {
    t = testApp();
    admin = await t.setupAdmin();
    resetPlex();
    forgetLists();
    getDb().settings.features.home = true;
  });
  afterEach(() => vi.unstubAllGlobals());
  const connect = () => t.call('POST', '/plex/connect', { cookie: admin, body: { url: URL_, token: TOKEN } });

  it('Verbinden: falscher Schlüssel ⇒ 400, nichts gespeichert; richtig ⇒ gespeichert, Schlüssel nie in der Antwort und nur verschlüsselt in db.json', async () => {
    plex();
    const wrong = await t.call('POST', '/plex/connect', { cookie: admin, body: { url: URL_, token: 'falsch-falsch' } });
    expect(wrong).toMatchObject({ status: 400, json: { error: 'Plex-Schlüssel stimmt nicht' } });
    expect(getDb().plex).toBeNull();
    expect((await t.call('POST', '/plex/connect', { cookie: admin, body: { url: 'file:///etc/passwd', token: TOKEN } })).status).toBe(400);

    const r = await connect();
    expect(r).toMatchObject({ status: 200, json: { connected: true, url: URL_ } });
    expect(JSON.stringify(r.json)).not.toContain(TOKEN);
    await flush();
    const file = readFileSync(join(DATA_DIR, 'db.json'), 'utf8');
    expect(file).not.toContain(TOKEN);
    expect(JSON.parse(file).plex.url).toBe(URL_);
  });

  it('Ohne Musikbibliothek ⇒ 400 mit Hinweis', async () => {
    fakeFetch([[/library\/sections$/, () => ok({ MediaContainer: { Directory: [{ type: 'movie', key: '1' }] } })]]);
    expect((await connect()).json.error).toBe('Keine Musikbibliothek auf dem Plex-Server gefunden');
  });

  it('Alle (auch Wand-iPad): Alben, Album öffnen, Suche, Cover, Musik mit Range – Schlüssel nie in einer Antwort', async () => {
    const seen = plex();
    await connect();
    const wall = (await t.userCookie(admin, 'nutzer3', 'display')).cookie;
    expect((await t.call('GET', '/home/plex', { cookie: wall })).json).toEqual({ configured: true });
    const albums = await t.call('GET', '/home/plex/browse/album', { cookie: wall });
    expect(albums.json.items).toEqual([
      { kind: 'album', id: '40', title: 'Album', sub: 'Band', cover: expect.stringMatching(/^c[\d-]+$/) },
    ]);
    const opened = await t.call('GET', '/home/plex/open/album/40', { cookie: wall });
    expect(opened.json.tracks).toEqual([
      {
        id: '41',
        title: 'Lied',
        artist: 'Band',
        artistId: '30',
        album: 'Album',
        albumId: '40',
        duration: null,
        cover: expect.any(String),
        playable: true,
      },
    ]);
    const found = await t.call('GET', '/home/plex/search?q=Lie', { cookie: wall });
    expect(found.json.tracks).toHaveLength(1);
    for (const r of [albums, opened, found]) expect(JSON.stringify(r.json)).not.toContain(TOKEN);

    const cover = await t.app.request(`/api/home/plex/cover/${albums.json.items[0].cover}`, { headers: { cookie: wall } });
    expect(cover.status).toBe(200);
    await t.app.request(`/api/home/plex/cover/${albums.json.items[0].cover}`, { headers: { cookie: wall } });
    expect(seen.filter((s) => s.url.includes('/photo/'))).toHaveLength(1); // zweites Mal aus dem Speicher

    const whole = await t.app.request('/api/home/plex/stream/41', { headers: { cookie: wall } });
    expect(whole.status).toBe(200);
    expect(whole.headers.get('content-type')).toBe('audio/flac');
    expect(Buffer.from(await whole.arrayBuffer())).toEqual(audio);
    const part = await t.app.request('/api/home/plex/stream/41', { headers: { cookie: wall, range: 'bytes=4-7' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe(`bytes 4-7/${audio.length}`);
    expect(Buffer.from(await part.arrayBuffer())).toEqual(audio.subarray(4, 8));
    const past = await t.app.request('/api/home/plex/stream/41', { headers: { cookie: wall, range: 'bytes=999-' } });
    expect(past.status).toBe(416); // hinter das Ende gespult: echte Antwort statt 502
    expect(past.headers.get('content-range')).toBe(`bytes */${audio.length}`);
  });

  it('Alben „Neueste“ ⇒ Plex sortiert nach Hinzufügen; Unbekanntes ⇒ Fehler; Wiedergabelisten gibt es nicht mehr', async () => {
    const seen = plex();
    await connect();
    const order = async (q: string) => {
      expect((await t.call('GET', `/home/plex/browse/album${q}`, { cookie: admin })).status).toBe(200);
      return new URL(seen.filter((s) => s.url.includes('/all?')).at(-1)!.url).searchParams.get('sort');
    };
    expect(await order('?sort=new')).toBe('addedAt:desc');
    expect(await order('?sort=title')).toBe('titleSort');
    expect((await t.call('GET', '/home/plex/browse/album?sort=addedAt:desc', { cookie: admin })).status).toBe(400); // Unbekanntes: Fehler
    expect(await order('')).toBe('titleSort');
    expect((await t.call('GET', '/home/plex/browse/playlist', { cookie: admin })).status).toBe(404);
  });

  it('Vorwärmen: Listen und erste Cover liegen bereit, bevor jemand „Musik“ öffnet – danach kein Warten auf Plex', async () => {
    const seen = plex();
    await connect();
    forgetLists(); // geplantes Vorwärmen nach dem Verbinden nicht abwarten, hier direkt
    await warmPlex();
    const calls = seen.length;
    expect(seen.filter((s) => s.url.includes('/photo/'))).toHaveLength(2); // Album- und Interpretenbild
    const albums = await t.call('GET', '/home/plex/browse/album?sort=new', { cookie: admin });
    const artists = await t.call('GET', '/home/plex/browse/artist', { cookie: admin });
    for (const r of [albums, artists]) expect(r.json.items).toHaveLength(1);
    expect((await t.app.request(`/api/home/plex/cover/${albums.json.items[0].cover}`, { headers: { cookie: admin } })).status).toBe(200);
    expect(seen.length).toBe(calls); // alles aus dem Vorrat
    getDb().settings.features.home = false;
    forgetLists();
    await warmPlex();
    expect(seen.length).toBe(calls); // Musik aus ⇒ kein Abruf
  });

  it('Zustand: Vorwärmen steht in der Übersicht, mit letztem Erfolg; ohne Musik nicht', async () => {
    plex();
    await connect();
    resetJobs();
    const job = () => jobList().find((j) => j.key === 'plex');
    expect(job()).toEqual({ key: 'plex', lastOkAt: null });
    expect(await runJob({ name: 'plex', run: warmPlex })).toBe(true);
    expect(job()?.lastOkAt).toEqual(expect.any(String));
    getDb().settings.features.home = false;
    expect(job()).toBeUndefined();
  });

  it('Cover bleiben auf dem Kompass-Rechner: einmal von Plex, danach von der Platte (auch nach Neustart); Geräte behalten sie ein Jahr; Trennen leert', async () => {
    const seen = plex();
    await connect();
    const photos = () => seen.filter((s) => s.url.includes('/photo/')).length;
    const key = (await t.call('GET', '/home/plex/browse/album', { cookie: admin })).json.items[0].cover as string;
    expect(key).toBe('c40-1');
    const first = await t.app.request(`/api/home/plex/cover/${key}`, { headers: { cookie: admin } });
    expect(first.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect(readFileSync(join(DATA_DIR, 'plex-covers', 'c40-1.png'))).toEqual(Buffer.from('89504e47', 'hex'));
    expect(photos()).toBe(1);

    // Neustart: Arbeitsspeicher leer, Datei liegt noch da ⇒ Bild ohne Plex-Abruf, sogar ohne vorher geöffnete Liste
    writeFileSync(join(DATA_DIR, 'plex-covers', 'c77-5.png'), Buffer.from('89504e47', 'hex'));
    const again = await t.app.request('/api/home/plex/cover/c77-5', { headers: { cookie: admin } });
    expect(again.status).toBe(200);
    expect(photos()).toBe(1);

    await t.call('DELETE', '/plex', { cookie: admin });
    expect(existsSync(join(DATA_DIR, 'plex-covers'))).toBe(false);
    expect((await t.call('GET', '/home/plex/cover/c77-5', { cookie: admin })).status).toBe(404);
  });

  it('Cover: Neuverbinden mit derselben Adresse (neuer Schlüssel) behält sie; keine halben Dateien (erst Hilfsdatei, dann umbenennen)', async () => {
    plex();
    await connect();
    await t.call('GET', '/home/plex/browse/album', { cookie: admin });
    await t.app.request('/api/home/plex/cover/c40-1', { headers: { cookie: admin } });
    expect(readdirSync(join(DATA_DIR, 'plex-covers'))).toEqual(['c40-1.png']);
    expect((await connect()).status).toBe(200);
    expect(existsSync(join(DATA_DIR, 'plex-covers', 'c40-1.png'))).toBe(true);
  });

  it('Gerät bricht ab (Spulen in Safari) ⇒ keine Warnung im Protokoll; echte Störung ⇒ Warnung', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('aborted', 'AbortError');
      }),
    );
    const link = { url: URL_, secret: { accessToken: TOKEN }, connectedAt: '' };
    const gone = new AbortController();
    gone.abort();
    await expect(plexFetch(link, '/x', { signal: gone.signal })).rejects.toThrow(PlexError);
    expect(warn).not.toHaveBeenCalled();
    await expect(plexFetch(link, '/x')).rejects.toThrow(PlexError);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it('Regal: höchstens 200 Alben bzw. Interpreten (Plex liefert nur so viele, mehr wird auch nicht angezeigt)', async () => {
    const seen = plex();
    await connect();
    await t.call('GET', '/home/plex/browse/album', { cookie: admin });
    await t.call('GET', '/home/plex/browse/artist', { cookie: admin });
    const lists = seen.filter((s) => s.url.includes('/all?'));
    expect(lists.length).toBeGreaterThan(0);
    for (const s of lists) expect(s.url).toContain('X-Plex-Container-Size=200');
    const many = { MediaContainer: { Metadata: Array.from({ length: 250 }, (_, i) => ({ ...album, ratingKey: String(1000 + i) })) } };
    expect(parseItems(many, SHELF_MAX).items).toHaveLength(200);
  });

  it('Musik: hängt Plex mitten im Titel, bricht der Kompass-Rechner ab', async () => {
    let cancelled = false;
    const stalled = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new Uint8Array([1, 2]));
      },
      cancel() {
        cancelled = true;
      },
    });
    const reader = withIdleTimeout(stalled, 20).getReader();
    expect((await reader.read()).value).toEqual(new Uint8Array([1, 2]));
    await expect(reader.read()).rejects.toThrow();
    expect(cancelled).toBe(true);
  });

  it('Gegenproben: unbekanntes Cover/kaputte Id ⇒ 404 ohne Abruf; Verbinden nur Eltern; Musik aus ⇒ 404; Trennen', async () => {
    const seen = plex();
    await connect();
    const wall = (await t.userCookie(admin, 'nutzer3', 'display')).cookie;
    const n = seen.length;
    expect((await t.call('GET', '/home/plex/cover/c999', { cookie: wall })).status).toBe(404);
    expect((await t.call('GET', '/home/plex/stream/..%2F..%2Fprefs', { cookie: wall })).status).toBe(404);
    expect((await t.call('GET', '/home/plex/open/movie/1', { cookie: wall })).status).toBe(404);
    expect(seen.length).toBe(n);
    expect((await t.call('POST', '/plex/connect', { cookie: wall, body: { url: URL_, token: TOKEN } })).status).toBe(403);
    expect((await t.call('DELETE', '/plex', { cookie: wall })).status).toBe(403);
    getDb().settings.features.home = false;
    expect((await t.call('GET', '/home/plex/browse/album', { cookie: admin })).status).toBe(404);
    getDb().settings.features.home = true;
    await t.call('DELETE', '/plex', { cookie: admin });
    expect((await t.call('GET', '/home/plex', { cookie: admin })).json.configured).toBe(false);
    expect((await t.call('GET', '/home/plex/browse/album', { cookie: admin })).status).toBe(502);
  });

  it('Plex weg oder Antwort riesig ⇒ verständlicher Fehler (502), nie 401', async () => {
    plex();
    await connect();
    resetPlex();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed');
      }),
    );
    expect(await t.call('GET', '/home/plex/browse/album', { cookie: admin })).toMatchObject({
      status: 502,
      json: { error: 'Plex-Server nicht erreichbar' },
    });
    // Programmfehler in Kompass (hier: Antwort ohne Kopfzeilen ⇒ TypeError) heißt nicht „Plex nicht erreichbar“
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ status: 200, ok: true })),
    );
    expect(await t.call('GET', '/home/plex/browse/album', { cookie: admin })).toMatchObject({
      status: 502,
      json: { error: bugText('Plex') },
    });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    const huge = new ReadableStream({
      pull(c) {
        c.enqueue(new Uint8Array(256 * 1024));
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(huge, { status: 200 })),
    );
    expect((await t.call('GET', '/home/plex/browse/album', { cookie: admin })).json.error).toBe('Antwort vom Plex-Server zu groß');
  });
});
