// Sonos-Abfrage: gleichzeitige Abfragen teilen sich eine; Fehler erscheint unter Funktionen; Befehl verwirft laufende Abfrage
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeFetch, ok } from './fakeFetch.ts';
import { setLink } from './links.ts';
import { forgetSonos, sonosCommand, sonosError, sonosView } from './sonos.ts';
import { getDb } from '../store.ts';
import { testApp } from '../test-utils.ts';

const groups = [
  [/GET .*\/households$/, ok({ households: [{ id: 'H1' }] })],
  [/GET .*\/households\/H1\/groups$/, ok({ groups: [{ id: 'G1', name: 'Bad', playbackState: 'PLAYBACK_STATE_IDLE' }] })],
  [/GET .*\/groups\/G1\/playbackMetadata$/, ok({}, 404)],
  [/GET .*\/groups\/G1\/groupVolume$/, ok({ volume: 10 })],
  [/POST .*\/groups\/G1\/playback\/play$/, ok({})],
] as [RegExp, Response][];

beforeEach(() => {
  Object.assign(process.env, { SONOS_CLIENT_ID: 'sid', SONOS_CLIENT_SECRET: 'ssec' });
  testApp();
  getDb().settings.features.home = true;
  forgetSonos();
  setLink('sonos', { secret: { accessToken: 'a1', refreshToken: 'r1', expiresAt: Date.now() + 3_600_000 }, connectedAt: '2026-12-12T10:00:00Z', householdId: 'H1' });
});
afterEach(() => vi.unstubAllGlobals());

describe('Sonos-Abfrage', () => {
  it('mehrere Geräte gleichzeitig ⇒ Sonos wird nur einmal gefragt; „nicht gefunden“ = nichts läuft (kein Fehler)', async () => {
    const seen = fakeFetch(groups);
    const views = await Promise.all([sonosView(), sonosView(), sonosView()]);
    expect(seen.filter((s) => s.url.endsWith('/groups')).length).toBe(1);
    expect(views[0]!.rooms[0]).toMatchObject({ id: 'G1', title: null, volume: 10 });
    expect(views[0]!.rooms[0]!.error).toBeUndefined();
  });

  it('Fehler steht unter Funktionen, bis die nächste Abfrage klappt', async () => {
    fakeFetch([[/GET .*\/households\/H1\/groups$/, new Response('', { status: 500 })]]);
    await expect(sonosView()).rejects.toThrow(/nicht wie erwartet/);
    expect(sonosError()).toMatch(/nicht wie erwartet \(500\)/);
    fakeFetch(groups);
    await sonosView();
    expect(sonosError()).toBeNull();
  });

  it('Befehl während einer laufenden Abfrage ⇒ deren alter Stand wird nicht gespeichert', async () => {
    const seen = fakeFetch(groups);
    const inner = globalThis.fetch;
    let release = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    let first = true;
    vi.stubGlobal('fetch', async (u: string, i?: RequestInit) => {
      if (u.endsWith('/groups') && first) { first = false; await gate; }
      return inner(u, i);
    });
    const before = sonosView();
    await sonosCommand('G1', { action: 'play' });
    const after = sonosView(); // darf sich nicht an die alte, noch laufende Abfrage hängen
    release();
    await Promise.all([before, after]);
    expect(seen.filter((s) => s.url.endsWith('/groups')).length).toBe(2);
  });
});
