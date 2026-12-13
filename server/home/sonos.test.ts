// Sonos-Tagesbudget: eigene Datei, weil das Budget für das ganze Modul gilt (aufgebraucht ⇒ träfe sonst andere Tests)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeFetch, ok } from './fakeFetch.ts';
import { setLink } from './links.ts';
import { sonosCommand, sonosView } from './sonos.ts';
import { getDb } from '../store.ts';
import { testApp } from '../test-utils.ts';

const groups = [
  [/GET .*\/households$/, ok({ households: [{ id: 'H1' }] })],
  [/GET .*\/households\/H1\/groups$/, ok({ groups: [{ id: 'G1', name: 'Bad', playbackState: 'PLAYBACK_STATE_IDLE' }] })],
  [/GET .*\/groups\/G1\/(playbackMetadata|groupVolume)$/, ok({})],
] as [RegExp, Response][];

describe('Sonos: Tagesbudget', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('aufgebraucht ⇒ alter Stand nur mit Hinweis „evtl. veraltet“ (nicht wie aktuell bis Mitternacht)', async () => {
    Object.assign(process.env, { SONOS_CLIENT_ID: 'sid', SONOS_CLIENT_SECRET: 'ssec' });
    testApp();
    getDb().settings.features.home = true;
    setLink('sonos', { secret: { accessToken: 'a1', refreshToken: 'r1', expiresAt: Date.now() + 3_600_000 }, connectedAt: '2026-12-12T10:00:00Z', householdId: null });
    fakeFetch(groups);
    let v = await sonosView(true);
    expect(v.error).toBeNull();
    for (let i = 0; i < 2000 && !v.error; i++) v = await sonosView(true);
    expect(v.error).toMatch(/evtl\. veraltet/);
    expect(v.rooms.map((r) => r.id)).toEqual(['G1']);
    // Bedienen geht danach noch – zählt aber mit, bis zur Grenze
    fakeFetch([[/POST .*\/groups\/G1\/playback\/pause$/, ok({})]]);
    let refused: unknown = null;
    for (let i = 0; i < 5000 && !refused; i++) await sonosCommand('G1', { action: 'pause' }).catch((e: unknown) => { refused = e; });
    expect(refused).toMatchObject({ status: 429, message: expect.stringMatching(/genug an Sonos geschickt/) });
  });
});
