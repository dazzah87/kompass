import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPlayer, RECHECK_MS, WAIT_MS } from './ttsPlayer';

afterEach(() => vi.useRealTimers());

/** Nachgestelltes <audio>: play() gelingt oder wird abgelehnt; Ereignisse löst der Test aus */
function setup({ online = true, status = true, playRejects = '' } = {}) {
  vi.useFakeTimers();
  let now = 0;
  const el = {
    src: '',
    pause: vi.fn(),
    play: vi.fn(() => (playRejects ? Promise.reject(Object.assign(new Error('x'), { name: playRejects })) : Promise.resolve())),
    onplaying: null as (() => void) | null,
    onerror: null as (() => void) | null,
  };
  const deps = { make: vi.fn(() => el), online: () => online, now: () => now, status: vi.fn(async () => status) };
  const p = createPlayer(deps as never);
  return {
    p,
    el,
    deps,
    fallback: vi.fn(),
    tick: (ms: number) => {
      now += ms;
      vi.advanceTimersByTime(ms);
    },
  };
}

describe('Ton vom Kompass-Server', () => {
  it('spielt den Satz über ein einziges <audio>, direkt im Tipp', () => {
    const { p, el, deps, fallback, tick } = setup();
    p.play('Hallo Eva!', fallback);
    expect(el.src).toBe('/api/tts?text=Hallo%20Eva!');
    expect(el.play).toHaveBeenCalled();
    el.onplaying!();
    tick(WAIT_MS * 2);
    p.play('Noch was', fallback);
    expect(deps.make).toHaveBeenCalledTimes(1);
    expect(fallback).not.toHaveBeenCalled();
  });
  it('Fehler oder kein Ton in WAIT_MS ⇒ einmal Gerätestimme, dann eine Weile gleich die Gerätestimme', async () => {
    const { p, el, fallback, tick } = setup();
    p.play('Hallo', fallback);
    el.onerror!();
    el.onerror!();
    tick(WAIT_MS);
    expect(fallback).toHaveBeenCalledTimes(1);
    expect(p.usable()).toBe(false);
    const late = setup();
    late.p.play('Hallo', late.fallback);
    late.tick(WAIT_MS);
    expect(late.fallback).toHaveBeenCalledTimes(1);
    // nach der Pause wird neu nachgefragt
    tick(RECHECK_MS);
    expect(p.usable()).toBe(true);
    await vi.runAllTimersAsync();
    expect(p.usable()).toBe(true);
  });
  it('Safari verweigert das Abspielen ⇒ Gerätestimme; Abbruch durch neuen Satz ⇒ nicht', async () => {
    const denied = setup({ playRejects: 'NotAllowedError' });
    denied.p.play('Hallo', denied.fallback);
    await Promise.resolve();
    await Promise.resolve();
    expect(denied.fallback).toHaveBeenCalledTimes(1);
    const aborted = setup({ playRejects: 'AbortError' });
    aborted.p.play('Hallo', aborted.fallback);
    await Promise.resolve();
    await Promise.resolve();
    expect(aborted.fallback).not.toHaveBeenCalled();
  });
  it('neuer Satz oder Stopp: der alte löst keine Gerätestimme mehr aus', () => {
    const { p, el, fallback, tick } = setup();
    p.play('Alt', fallback);
    const oldError = el.onerror!;
    p.play('Neu', fallback);
    oldError();
    p.stop();
    tick(WAIT_MS * 2);
    expect(fallback).not.toHaveBeenCalled();
    expect(el.pause).toHaveBeenCalled();
  });
  it('offline oder Server meldet „keine Stimme“ ⇒ nicht benutzen', async () => {
    expect(setup({ online: false }).p.usable()).toBe(false);
    const { p, deps } = setup({ status: false });
    expect(p.usable()).toBe(true); // noch unbekannt: probieren
    await p.check();
    expect(p.usable()).toBe(false);
    deps.status.mockRejectedValueOnce(new Error('offline'));
    await p.check();
    expect(p.usable()).toBe(false);
  });
});
