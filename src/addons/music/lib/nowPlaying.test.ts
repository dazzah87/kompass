import { describe, expect, it, vi } from 'vitest';
import { createRadio } from './radio';
import { bindNowPlaying, nowMeta } from './nowPlaying';

const fakeAudio = () => {
  const on: Record<string, () => void> = {};
  const a = {
    src: '',
    volume: 1,
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    load: vi.fn(),
    removeAttribute: vi.fn(),
    setAttribute: vi.fn(),
    addEventListener: vi.fn((t: string, f: () => void) => {
      on[t] = f;
    }),
  };
  return { a, on };
};
const t = (id: string) => ({
  id,
  title: `Lied ${id}`,
  artist: 'Band',
  artistId: '30',
  album: 'Album',
  albumId: '40',
  duration: null,
  cover: `c${id}-1`,
  playable: true,
});
class Meta {
  init: MediaMetadataInit;
  constructor(init: MediaMetadataInit) {
    this.init = init;
  }
}
const session = () => ({
  metadata: null as unknown as MediaMetadata | null,
  handlers: {} as Record<string, unknown>,
  setActionHandler(a: string, f: unknown) {
    this.handlers[a] = f;
  },
});

describe('Sperrbildschirm folgt dem Player – ohne Bühne', () => {
  it('Plex springt von selbst weiter ⇒ neuer Titel und Cover; am Ende kein „Weiter“; Stopp leert', () => {
    vi.stubGlobal('location', { href: 'https://kompass.example/' });
    const { a, on } = fakeAudio();
    const r = createRadio(() => a as never);
    const ms = session();
    bindNowPlaying(r, ms as never, Meta as never);
    r.playTracks([t('1'), t('2')]);
    expect((ms.metadata as unknown as Meta).init).toMatchObject({ title: 'Lied 1', artist: 'Band', album: 'Album' });
    expect(ms.handlers.nexttrack).toBe(r.next);
    on.ended!();
    expect((ms.metadata as unknown as Meta).init.title).toBe('Lied 2');
    expect(String((ms.metadata as unknown as Meta).init.artwork?.[0]?.src)).toContain('/api/home/plex/cover/c2-1');
    expect(ms.handlers.nexttrack).toBeNull();
    r.stop();
    expect(ms.metadata).toBeNull();
    vi.unstubAllGlobals();
  });
  it('Radio: „Läuft gerade“ nur beim Sender, zu dem es gehört', () => {
    const s = { source: 'radio', stationId: 'eins', queue: [], index: 0 } as never;
    expect(nowMeta(s, { stationId: 'eins', line: 'A – B' })).toMatchObject({ title: 'radioeins', artist: 'A – B' });
    expect(nowMeta(s, { stationId: 'info', line: 'A – B' })?.artist).toBe('');
    expect(nowMeta({ source: null, stationId: null, queue: [], index: 0 } as never, null)).toBeNull();
  });
  it('Ohne Media Session (ältere Browser): nichts passiert, kein Fehler', () => {
    const r = createRadio(() => fakeAudio().a as never);
    const n = bindNowPlaying(r, null, undefined);
    r.play('eins');
    expect(() => n.setOnAir('eins', 'x')).not.toThrow();
  });
});
