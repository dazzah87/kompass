import { afterEach, describe, expect, it, vi } from 'vitest';
import { canSpeak, speak, speakDevice, START_MS, stopSpeaking } from './speak';

type Utt = { text: string; lang: string; rate: number; voice: unknown; onstart?: () => void; onerror?: (e: { error: string }) => void };
class U {
  lang = '';
  rate = 1;
  voice: unknown = null;
  text: string;
  constructor(text: string) {
    this.text = text;
  }
}
const synthWith = (voices: unknown[], speaking = false) => ({
  cancel: vi.fn(),
  speak: vi.fn(),
  getVoices: () => voices,
  speaking,
  pending: false,
});
const said = (s: ReturnType<typeof synthWith>) => s.speak.mock.calls.map((c) => c[0] as Utt);
const anna = { lang: 'de-DE', name: 'Anna (Erweitert)' };
const petra = { lang: 'de-DE', name: 'Petra' };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Vorlesen', () => {
  it('nur mit Sprachausgabe', () => {
    expect(canSpeak({})).toBe(false);
    expect(canSpeak({ speechSynthesis: {} })).toBe(true);
  });
  it('spricht Deutsch mit der besten Stimme statt Spaßstimme', () => {
    const synth = synthWith([{ lang: 'en-US', name: 'Sam' }, { lang: 'de-DE', name: 'Grandma (Deutsch (Deutschland))' }, petra, anna]);
    speakDevice('Hallo', synth as never, U as never);
    expect(said(synth)[0]).toMatchObject({ text: 'Hallo', lang: 'de-DE', voice: anna });
  });
  it('bricht nur ab, wenn gerade etwas läuft (Safari verschluckt sonst den Satz)', () => {
    const idle = synthWith([anna]);
    speakDevice('Hallo', idle as never, U as never);
    expect(idle.cancel).not.toHaveBeenCalled();
    const busy = synthWith([anna], true);
    speakDevice('Hallo', busy as never, U as never);
    expect(busy.cancel).toHaveBeenCalled();
  });
  it('bleibt eine Stimme stumm, kommt die nächste und zuletzt die Gerätestimme', () => {
    vi.useFakeTimers();
    const synth = synthWith([anna, petra]);
    speakDevice('Hallo', synth as never, U as never);
    vi.advanceTimersByTime(START_MS + 60);
    expect(said(synth)[1]).toMatchObject({ voice: petra });
    said(synth)[1]!.onerror!({ error: 'synthesis-failed' });
    vi.advanceTimersByTime(60);
    expect(said(synth)[2]).toMatchObject({ voice: null, lang: 'de-DE' });
    vi.advanceTimersByTime(START_MS * 3);
    expect(synth.speak).toHaveBeenCalledTimes(3);
  });
  it('fängt sie an zu sprechen, bleibt es dabei', () => {
    vi.useFakeTimers();
    const synth = synthWith([anna, petra]);
    speakDevice('Hallo', synth as never, U as never);
    said(synth)[0]!.onstart!();
    vi.advanceTimersByTime(START_MS * 3);
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });
  it('neues Vorlesen stoppt die Ersatzversuche des alten', () => {
    vi.useFakeTimers();
    const synth = synthWith([anna, petra]);
    speakDevice('Alt', synth as never, U as never);
    speakDevice('Neu', synth as never, U as never);
    said(synth)[1]!.onstart!();
    vi.advanceTimersByTime(START_MS * 3);
    expect(said(synth).map((u) => u.text)).toEqual(['Alt', 'Neu']);
  });
  it('liest Zahlen als Wörter (Apples deutsche Stimmen sagen sonst „Homograph“)', () => {
    const synth = synthWith([anna]);
    speakDevice('Noch 3 Aufgaben: Zimmer aufräumen, um 7:30. Noch 5-mal schlafen bis Urlaub.', synth as never, U as never);
    expect(said(synth)[0]!.text).toBe('Noch drei Aufgaben: Zimmer aufräumen, um sieben Uhr dreißig. Noch fünfmal schlafen bis Urlaub.');
  });
  it('stoppen: bricht ab und keine Ersatzstimme mehr hinterher', () => {
    vi.useFakeTimers();
    const synth = synthWith([anna, petra]);
    speakDevice('Hallo', synth as never, U as never);
    stopSpeaking(synth as never);
    expect(synth.cancel).toHaveBeenCalled();
    vi.advanceTimersByTime(START_MS * 3);
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });
  it('noch keine Stimmen geladen: liest trotzdem sofort vor (Gerät wählt)', () => {
    const synth = synthWith([]);
    speakDevice('Hallo', synth as never, U as never);
    expect(said(synth)[0]).toMatchObject({ voice: null, lang: 'de-DE' });
  });
});

describe('Vorlesen: Stimme vom Server zuerst, sonst Gerätestimme', () => {
  const fakePlayer = (usable: boolean) => ({ usable: vi.fn(() => usable), play: vi.fn(), stop: vi.fn(), check: vi.fn() });
  const withDevice = () => {
    const synth = synthWith([anna], true);
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal('SpeechSynthesisUtterance', U);
    return synth;
  };
  it('Server kann ⇒ Ton vom Server (Zahlen als Wörter), laufende Gerätestimme verstummt', () => {
    const synth = withDevice();
    const p = fakePlayer(true);
    speak('Noch 3 Aufgaben', p as never);
    expect(p.play).toHaveBeenCalledWith('Noch drei Aufgaben', expect.any(Function));
    expect(synth.cancel).toHaveBeenCalled();
    expect(synth.speak).not.toHaveBeenCalled();
  });
  it('Server scheitert ⇒ Gerätestimme liest denselben Satz', () => {
    const synth = withDevice();
    const p = fakePlayer(true);
    speak('Hallo', p as never);
    (p.play.mock.calls[0]![1] as () => void)();
    expect(said(synth)[0]).toMatchObject({ text: 'Hallo', voice: anna });
  });
  it('Server kann nicht (offline, nicht eingerichtet) ⇒ gleich die Gerätestimme, Ton vom Server stoppt', () => {
    const synth = withDevice();
    const p = fakePlayer(false);
    speak('Hallo', p as never);
    expect(p.play).not.toHaveBeenCalled();
    expect(p.stop).toHaveBeenCalled();
    expect(said(synth)[0]).toMatchObject({ text: 'Hallo' });
  });
  it('ohne Gerätestimme und ohne Server: nichts passiert, kein Fehler', () => {
    const p = fakePlayer(false);
    expect(() => speak('Hallo', p as never)).not.toThrow();
  });
  it('stoppen beendet auch den Ton vom Server', () => {
    const p = fakePlayer(true);
    stopSpeaking(undefined, p as never);
    expect(p.stop).toHaveBeenCalled();
  });
});
