import { describe, expect, it, vi } from 'vitest';
import { createRadio } from './radio';

const fakeAudio = (fixedVolume = false) => {
  const a = { src: '', _v: 1, play: vi.fn(() => Promise.resolve()), pause: vi.fn(), load: vi.fn(), removeAttribute: vi.fn((k: string) => { if (k === 'src') a.src = ''; }), addEventListener: vi.fn(),
    get volume() { return a._v; }, set volume(v: number) { if (!fixedVolume) a._v = v; } };
  return a;
};

describe('Radio auf diesem Gerät', () => {
  it('startet den Stream des Senders, Pause, Stopp schließt die Verbindung', () => {
    const a = fakeAudio();
    const r = createRadio(() => a as never);
    r.play('eins');
    expect(a.src).toContain('radioeins');
    expect(r.get()).toMatchObject({ stationId: 'eins', playing: true });
    r.pause();
    expect(r.get().playing).toBe(false);
    r.stop();
    expect(a.src).toBe('');
    expect(r.get().stationId).toBeNull();
  });
  it('iPad/iPhone: Lautstärke per Seite geht nicht ⇒ volumeWorks false', () => {
    const r = createRadio(() => fakeAudio(true) as never);
    r.play('info');
    expect(r.get().volumeWorks).toBe(false);
    const ok = createRadio(() => fakeAudio() as never);
    ok.setVolume(30);
    expect(ok.get()).toMatchObject({ volume: 30, volumeWorks: true });
  });
});
