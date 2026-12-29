import { describe, expect, it, vi } from 'vitest';
import { STALL_MS, createRadio, isAppleTouch, shuffled } from './radio';

const fakeAudio = (fixedVolume = false) => {
  const a = {
    src: '',
    _v: 1,
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
    load: vi.fn(),
    removeAttribute: vi.fn((k: string) => {
      if (k === 'src') a.src = '';
    }),
    addEventListener: vi.fn(),
    setAttribute: vi.fn(),
    get volume() {
      return a._v;
    },
    set volume(v: number) {
      if (!fixedVolume) a._v = v;
    },
  };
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
    // neueres iPadOS: liest den Wert zurück, ändert aber nichts ⇒ am Gerät erkennen
    const ipad = createRadio(() => fakeAudio() as never, true);
    ipad.play('info');
    expect(ipad.get().volumeWorks).toBe(false);
  });
  it('iPad/iPhone erkennen (iPad meldet sich als Mac mit Touch)', () => {
    expect(isAppleTouch('Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X)', 5)).toBe(true);
    expect(isAppleTouch('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 5)).toBe(true);
    expect(isAppleTouch('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 0)).toBe(false);
    expect(isAppleTouch('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0)).toBe(false);
  });
  it('AirPlay: nur mit Safari-Auswahl; Auswahl da ⇒ airplay, Ton über AirPlay ⇒ wireless', () => {
    const plain = createRadio(() => fakeAudio() as never);
    plain.watchTargets();
    plain.pickTarget(); // ohne Safari-Auswahl: nichts passiert
    expect(plain.get()).toMatchObject({ airplay: false, wireless: false });

    const on: Record<string, (e: unknown) => void> = {};
    const a = Object.assign(fakeAudio(), { webkitShowPlaybackTargetPicker: vi.fn(), webkitCurrentPlaybackTargetIsWireless: false });
    a.addEventListener = vi.fn((t: string, f: (e: unknown) => void) => {
      on[t] = f;
    });
    const r = createRadio(() => a as never);
    r.watchTargets();
    expect(a.setAttribute).toHaveBeenCalledWith('x-webkit-airplay', 'allow');
    expect(r.get().airplay).toBe(true);
    r.pickTarget();
    expect(a.webkitShowPlaybackTargetPicker).toHaveBeenCalledOnce();
    a.webkitCurrentPlaybackTargetIsWireless = true;
    on.webkitcurrentplaybacktargetiswirelesschanged!({});
    expect(r.get().wireless).toBe(true);
  });

  it('„verbindet“, bis Ton kommt; Boxen gewechselt ⇒ wieder „verbindet“; ohne Ton einmal neu, dann Störung', () => {
    vi.useFakeTimers();
    try {
      const on: Record<string, () => void> = {};
      const a = Object.assign(fakeAudio(), { webkitShowPlaybackTargetPicker: vi.fn(), webkitCurrentPlaybackTargetIsWireless: false });
      a.addEventListener = vi.fn((t: string, f: () => void) => {
        on[t] = f;
      });
      const r = createRadio(() => a as never);
      r.play('eins');
      expect(r.get()).toMatchObject({ playing: true, connecting: true });
      on.playing!();
      expect(r.get().connecting).toBe(false);
      vi.advanceTimersByTime(STALL_MS * 2);
      expect(r.get()).toMatchObject({ playing: true, error: false }); // Ton kam ⇒ kein Neustart
      expect(a.load).not.toHaveBeenCalled();
      a.webkitCurrentPlaybackTargetIsWireless = true;
      on.webkitcurrentplaybacktargetiswirelesschanged!();
      expect(r.get()).toMatchObject({ wireless: true, connecting: true });
      vi.advanceTimersByTime(STALL_MS);
      expect(a.load).toHaveBeenCalledOnce(); // einmal neu verbunden
      expect(r.get()).toMatchObject({ playing: true, connecting: true });
      vi.advanceTimersByTime(STALL_MS);
      expect(r.get()).toMatchObject({ playing: false, connecting: false, error: true });
      r.play('eins');
      r.pause();
      vi.advanceTimersByTime(STALL_MS * 2);
      expect(r.get()).toMatchObject({ playing: false, connecting: false, error: false }); // Pause ⇒ keine Störung
    } finally {
      vi.useRealTimers();
    }
  });

  it('Senderwechsel, Pause oder Stopp während des Verbindens ist keine Störung (AbortError), echter Fehler schon', async () => {
    const a = fakeAudio();
    const abort = Object.assign(new Error('interrupted'), { name: 'AbortError' });
    const r = createRadio(() => a as never);
    a.play.mockImplementationOnce(() => Promise.reject(abort));
    r.play('info');
    r.play('eins'); // der erste play() wird vom Browser abgebrochen
    await Promise.resolve();
    await Promise.resolve();
    expect(r.get()).toMatchObject({ stationId: 'eins', playing: true, error: false });
    a.play.mockImplementationOnce(() => Promise.reject(new Error('NotSupported')));
    r.play('info');
    await Promise.resolve();
    await Promise.resolve();
    expect(r.get()).toMatchObject({ playing: false, connecting: false, error: true });
  });

  it('Plex: Warteschlange spielt von selbst weiter, überspringt nicht abspielbare, Weiter/Zurück; Radio beendet Plex', () => {
    const on: Record<string, () => void> = {};
    const a = fakeAudio();
    a.addEventListener = vi.fn((t: string, f: () => void) => {
      on[t] = f;
    });
    const r = createRadio(() => a as never);
    const t = (id: string, playable = true) => ({
      id,
      title: id,
      artist: null,
      artistId: null,
      album: null,
      albumId: null,
      duration: null,
      cover: null,
      playable,
    });
    r.playTracks([t('1'), t('2', false), t('3'), t('4')], 2);
    expect(r.get()).toMatchObject({ source: 'plex', index: 1, playing: true });
    expect(r.get().queue.map((x) => x.id)).toEqual(['1', '3', '4']);
    expect(a.src).toBe('/api/home/plex/stream/3');
    on.ended!();
    expect(a.src).toBe('/api/home/plex/stream/4');
    on.ended!(); // Ende der Liste ⇒ anhalten
    expect(r.get()).toMatchObject({ index: 2, playing: false });
    r.prev();
    expect(a.src).toBe('/api/home/plex/stream/3');
    r.play('eins');
    expect(r.get()).toMatchObject({ source: 'radio', stationId: 'eins', queue: [] });
    r.prev(); // voriger Sender
    expect(r.get().stationId).toBe('info');
  });
  it('Nach Störung oder Pause: gleicher Sender/Titel lädt neu (live statt alter Puffer); läuft er schon, nichts tun', () => {
    const on: Record<string, () => void> = {};
    const a = fakeAudio();
    a.addEventListener = vi.fn((t: string, f: () => void) => {
      on[t] = f;
    });
    const r = createRadio(() => a as never);
    r.play('eins');
    r.play('eins'); // läuft schon ⇒ kein Neuladen
    expect(a.load).not.toHaveBeenCalled();
    on.error!();
    expect(r.get()).toMatchObject({ playing: false, error: true });
    r.resume();
    expect(a.load).toHaveBeenCalledTimes(1);
    expect(r.get()).toMatchObject({ playing: true, error: false });
    r.pause();
    r.resume(); // Radio nach Pause ⇒ wieder live
    expect(a.load).toHaveBeenCalledTimes(2);

    const t = (id: string) => ({
      id,
      title: id,
      artist: null,
      artistId: null,
      album: null,
      albumId: null,
      duration: null,
      cover: null,
      playable: true,
    });
    r.playTracks([t('1'), t('2')]);
    r.pause();
    r.resume(); // Plex nach Pause ⇒ an derselben Stelle weiter
    expect(a.load).toHaveBeenCalledTimes(2);
    on.error!();
    r.resume(); // Plex nach Störung ⇒ neu laden
    expect(a.load).toHaveBeenCalledTimes(3);
    r.prev(); // erster Titel ⇒ von vorn
    expect(a.load).toHaveBeenCalledTimes(4);
    expect(a.src).toBe('/api/home/plex/stream/1');
  });
  it('Zufällig: jede Reihenfolge, nichts geht verloren', () => {
    const seq = [0.9, 0.1, 0.5];
    expect(shuffled([1, 2, 3, 4], () => seq.shift() ?? 0).sort()).toEqual([1, 2, 3, 4]);
    expect(shuffled([1, 2, 3], () => 0)).toEqual([2, 3, 1]);
  });
});
