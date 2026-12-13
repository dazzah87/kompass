import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeFetch, ok } from '../home/fakeFetch.ts';
import { linkOf, setLink } from '../home/links.ts';
import { forgetSonos } from '../home/sonos.ts';
import { forgetHomeConnect } from '../home/homeConnect.ts';
import { getDb } from '../store.ts';
import { testApp } from '../test-utils.ts';

const ENV = { SONOS_CLIENT_ID: 'sid', SONOS_CLIENT_SECRET: 'ssec', HOMECONNECT_CLIENT_ID: 'hid', HOMECONNECT_CLIENT_SECRET: 'hsec', PUBLIC_URL: '' };
const SONOS = 'https://api.ws.sonos.com/control/api/v1';
const sonosLink = (expiresAt = Date.now() + 3_600_000) => setLink('sonos', { secret: { accessToken: 'a1', refreshToken: 'r1', expiresAt }, connectedAt: '2026-12-12T10:00:00Z', householdId: null });

const groups = [
  [/GET .*\/households$/, ok({ households: [{ id: 'H1' }] })],
  [/GET .*\/households\/H1\/groups$/, ok({ groups: [{ id: 'G2', name: 'Wohnzimmer', playbackState: 'PLAYBACK_STATE_PLAYING' }, { id: 'G1', name: 'Bad', playbackState: 'PLAYBACK_STATE_IDLE' }, { name: 'kaputt' }] })],
  [/GET .*\/groups\/G2\/playbackMetadata$/, ok({ container: { name: 'radioeins' }, currentItem: { track: { name: 'Lied', artist: { name: 'Band' } } } })],
  [/GET .*\/groups\/G2\/groupVolume$/, ok({ volume: 30, fixed: false })],
  [/GET .*\/groups\/G1\/playbackMetadata$/, new Response('{}', { status: 500 })],
  [/GET .*\/groups\/G1\/groupVolume$/, ok({ fixed: true })],
] as [RegExp, Response][];

describe('API: Home', () => {
  let t: ReturnType<typeof testApp>;
  let admin: string;
  beforeEach(async () => {
    Object.assign(process.env, ENV);
    t = testApp();
    admin = await t.setupAdmin();
    forgetSonos(); forgetHomeConnect();
  });
  afterEach(() => { forgetHomeConnect(); vi.unstubAllGlobals(); });

  it('aus ⇒ 404; an ⇒ Status ohne Verbindungen', async () => {
    expect((await t.call('GET', '/home/status', { cookie: admin })).status).toBe(404);
    getDb().settings.features.home = true;
    const r = await t.call('GET', '/home/status', { cookie: admin });
    expect(r.json).toEqual({ sonos: { configured: true, connected: false, error: null }, homeConnect: { configured: true, connected: false, error: null } });
    expect((await t.call('GET', '/home/sonos', { cookie: admin })).json).toEqual({ rooms: [], error: null });
    expect((await t.call('GET', '/home/appliances', { cookie: admin })).json).toMatchObject({ items: [] });
    expect((await t.call('GET', '/home/logo/gibtsnicht', { cookie: admin })).status).toBe(404);
  });

  it('Verbinden: state und Sitzung werden geprüft, Code wird gegen Tokens getauscht (Sonos: Basic-Auth)', async () => {
    getDb().settings.features.home = true;
    const seen = fakeFetch([[/POST https:\/\/api\.sonos\.com\/login\/v3\/oauth\/access/, ok({ access_token: 'neu', refresh_token: 'rt', expires_in: 86400 })]]);
    const start = await t.call('GET', '/home/oauth/sonos/start', { cookie: admin });
    expect(start.status).toBe(302);
    const to = new URL(start.headers.get('location')!);
    expect(to.origin + to.pathname).toBe('https://api.sonos.com/login/v3/oauth');
    expect(to.searchParams.get('redirect_uri')).toMatch(/\/api\/home\/oauth\/sonos\/callback$/);
    const state = to.searchParams.get('state')!;
    // falscher state ⇒ abgelehnt, nichts gespeichert
    const badState = await t.call('GET', `/home/oauth/sonos/callback?code=c&state=falsch`, { cookie: admin });
    expect(decodeURIComponent(badState.headers.get('location')!)).toContain('abgelaufen');
    expect(linkOf('sonos')).toBeNull();
    const done = await t.call('GET', `/home/oauth/sonos/callback?code=c1&state=${state}`, { cookie: admin });
    expect(done.headers.get('location')).toBe('/#/settings?home=ok');
    expect(linkOf('sonos')?.secret.accessToken).toBe('neu');
    expect(seen[0]!.headers.authorization).toBe(`Basic ${Buffer.from('sid:ssec').toString('base64')}`);
    expect(seen[0]!.body).toContain('grant_type=authorization_code');
    // state gilt nur einmal
    const again = await t.call('GET', `/home/oauth/sonos/callback?code=c1&state=${state}`, { cookie: admin });
    expect(decodeURIComponent(again.headers.get('location')!)).toContain('abgelaufen');
    expect((await t.call('GET', '/home/oauth/sonos/callback?error=access_denied', { cookie: admin })).headers.get('location')).toContain('abgebrochen');
    // Trennen
    expect((await t.call('DELETE', '/home/oauth/sonos', { cookie: admin })).status).toBe(200);
    expect(linkOf('sonos')).toBeNull();
    expect((await t.call('DELETE', '/home/oauth/foo', { cookie: admin })).status).toBe(404);
  });

  it('Home Connect: Zugangsdaten im Formular, nicht eingerichtet ⇒ Hinweis', async () => {
    getDb().settings.features.home = true;
    const seen = fakeFetch([[/POST .*security\/oauth\/token/, ok({ access_token: 'hc', expires_in: 60 })], [/GET .*homeappliances$/, ok({ data: { homeappliances: [] } })]]);
    const start = await t.call('GET', '/home/oauth/homeconnect/start', { cookie: admin });
    const state = new URL(start.headers.get('location')!).searchParams.get('state')!;
    await t.call('GET', `/home/oauth/homeconnect/callback?code=x&state=${state}`, { cookie: admin });
    expect(seen[0]!.body).toContain('client_secret=hsec');
    expect(seen[0]!.headers.authorization).toBeUndefined();
    process.env.SONOS_CLIENT_ID = '';
    const off = await t.call('GET', '/home/oauth/sonos/start', { cookie: admin });
    expect(decodeURIComponent(off.headers.get('location')!)).toContain('nicht eingerichtet');
  });

  it('Sonos: Räume mit Sender, Titel, Lautstärke; fehlende Angaben brechen nichts', async () => {
    getDb().settings.features.home = true;
    sonosLink();
    fakeFetch(groups);
    const r = await t.call('GET', '/home/sonos', { cookie: admin });
    expect(r.json.error).toBeNull();
    expect(r.json.rooms).toEqual([
      { id: 'G1', name: 'Bad', state: 'idle', stationId: null, title: null, subtitle: null, volume: null, fixedVolume: true, error: 'Was hier läuft, ist gerade nicht abrufbar' },
      { id: 'G2', name: 'Wohnzimmer', state: 'playing', stationId: 'eins', title: 'radioeins', subtitle: 'Lied · Band', volume: 30, fixedVolume: false },
    ]);
    expect(linkOf('sonos')?.householdId).toBe('H1');
  });

  it('Sonos: Befehle gehen nur an bekannte Räume; Sender startet eine Sitzung und lädt den Stream', async () => {
    getDb().settings.features.home = true;
    sonosLink();
    const seen = fakeFetch([...groups,
      [/POST .*\/groups\/G2\/playbackSession$/, ok({ sessionId: 'S1' })],
      [/POST .*\/playbackSessions\/S1\/playbackSession\/loadStreamUrl$/, ok({})],
      [/POST .*\/groups\/G2\/(playback|groupVolume)/, ok({})],
    ]);
    expect((await t.call('POST', '/home/sonos/G2', { cookie: admin, body: { action: 'play' } })).status).toBe(404); // noch unbekannt
    await t.call('GET', '/home/sonos', { cookie: admin });
    for (const action of ['play', 'pause', 'next']) expect((await t.call('POST', '/home/sonos/G2', { cookie: admin, body: { action } })).status).toBe(200);
    expect((await t.call('POST', '/home/sonos/G2', { cookie: admin, body: { action: 'volume', volume: 140 } })).status).toBe(200);
    expect(JSON.parse(seen.find((s) => s.url.endsWith('/groupVolume') && s.method === 'POST')!.body)).toEqual({ volume: 100 });
    expect((await t.call('POST', '/home/sonos/G2', { cookie: admin, body: { action: 'station', station: 'jam' } })).status).toBe(200);
    const load = seen.find((s) => s.url.endsWith('/loadStreamUrl'))!;
    expect(JSON.parse(load.body)).toMatchObject({ streamUrl: 'https://rtlberlin.streamabc.net/rtlb-jamfmlive-mp3-128-6002587', playOnCompletion: true });
    expect(load.url).toBe(`${SONOS}/playbackSessions/S1/playbackSession/loadStreamUrl`);
    expect((await t.call('POST', '/home/sonos/G2', { cookie: admin, body: { action: 'station', station: 'gibtsnicht' } })).status).toBe(400);
    expect((await t.call('POST', '/home/sonos/G2', { cookie: admin, body: { action: 'rm' } })).status).toBe(400);
  });

  it('Sonos: abgelaufenes Token wird erneuert; entzogener Zugang ⇒ „neu verbinden“', async () => {
    getDb().settings.features.home = true;
    sonosLink(0);
    const seen = fakeFetch([[/POST .*oauth\/access/, ok({ access_token: 'a2', expires_in: 86400 })], ...groups]);
    await t.call('GET', '/home/sonos', { cookie: admin });
    expect(linkOf('sonos')?.secret).toMatchObject({ accessToken: 'a2', refreshToken: 'r1' });
    expect(seen.find((s) => s.url.endsWith('/households'))!.headers.authorization).toBe('Bearer a2');
    expect(seen.find((s) => s.url.includes('oauth/access'))!.body).toContain('grant_type=refresh_token');

    forgetSonos();
    sonosLink(0);
    fakeFetch([[/POST .*oauth\/access/, ok({ error: 'invalid_grant' }, 400)]]);
    const r = await t.call('GET', '/home/sonos', { cookie: admin });
    expect(r.status).toBe(401);
    expect(r.json).toEqual({ error: 'Zugang abgelaufen – bitte in den Einstellungen neu verbinden', reconnect: true });
  });

  it('Sonos: 401 ⇒ einmal erneuern und wiederholen; 429 und andere Fehler verständlich', async () => {
    getDb().settings.features.home = true;
    sonosLink();
    let first = true;
    fakeFetch([[/POST .*oauth\/access/, ok({ access_token: 'a3', expires_in: 86400 })],
      [/GET .*\/households$/, () => (first ? ((first = false), new Response('', { status: 401 })) : ok({ households: [{ id: 'H1' }] }))],
      [/GET .*\/households\/H1\/groups$/, new Response('', { status: 429 })]]);
    const r = await t.call('GET', '/home/sonos', { cookie: admin });
    expect(r.status).toBe(429);
    expect(linkOf('sonos')?.secret.accessToken).toBe('a3');
    fakeFetch([[/GET .*\/households\/H1\/groups$/, new Response('', { status: 503 })]]);
    expect((await t.call('GET', '/home/sonos', { cookie: admin })).json.error).toContain('503');
    fakeFetch([[/GET .*\/households\/H1\/groups$/, () => { throw new Error('netz weg'); }]]);
    expect((await t.call('GET', '/home/sonos', { cookie: admin })).status).toBe(502);
  });
});
