import { afterEach, describe, expect, it, vi } from 'vitest';
import { canSpeak, speak, START_MS, stopSpeaking } from './speak';

type Utt = { text: string; lang: string; rate: number; voice: unknown; onstart?: () => void; onerror?: (e: { error: string }) => void };
class U { lang = ''; rate = 1; voice: unknown = null; text: string; constructor(text: string) { this.text = text; } }
const synthWith = (voices: unknown[], speaking = false) => ({ cancel: vi.fn(), speak: vi.fn(), getVoices: () => voices, speaking, pending: false });
const said = (s: ReturnType<typeof synthWith>) => s.speak.mock.calls.map((c) => c[0] as Utt);
const anna = { lang: 'de-DE', name: 'Anna (Erweitert)' };
const petra = { lang: 'de-DE', name: 'Petra' };

afterEach(() => vi.useRealTimers());

describe('Vorlesen', () => {
  it('nur mit Sprachausgabe', () => {
    expect(canSpeak({})).toBe(false);
    expect(canSpeak({ speechSynthesis: {} })).toBe(true);
  });
  it('spricht Deutsch mit der besten Stimme statt Spaßstimme', () => {
    const synth = synthWith([{ lang: 'en-US', name: 'Sam' }, { lang: 'de-DE', name: 'Grandma (Deutsch (Deutschland))' }, petra, anna]);
    speak('Hallo', synth as never, U as never);
    expect(said(synth)[0]).toMatchObject({ text: 'Hallo', lang: 'de-DE', voice: anna });
  });
  it('bricht nur ab, wenn gerade etwas läuft (Safari verschluckt sonst den Satz)', () => {
    const idle = synthWith([anna]);
    speak('Hallo', idle as never, U as never);
    expect(idle.cancel).not.toHaveBeenCalled();
    const busy = synthWith([anna], true);
    speak('Hallo', busy as never, U as never);
    expect(busy.cancel).toHaveBeenCalled();
  });
  it('bleibt eine Stimme stumm, kommt die nächste und zuletzt die Gerätestimme', () => {
    vi.useFakeTimers();
    const synth = synthWith([anna, petra]);
    speak('Hallo', synth as never, U as never);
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
    speak('Hallo', synth as never, U as never);
    said(synth)[0]!.onstart!();
    vi.advanceTimersByTime(START_MS * 3);
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });
  it('neues Vorlesen stoppt die Ersatzversuche des alten', () => {
    vi.useFakeTimers();
    const synth = synthWith([anna, petra]);
    speak('Alt', synth as never, U as never);
    speak('Neu', synth as never, U as never);
    said(synth)[1]!.onstart!();
    vi.advanceTimersByTime(START_MS * 3);
    expect(said(synth).map((u) => u.text)).toEqual(['Alt', 'Neu']);
  });
  it('liest Zahlen als Wörter (Apples deutsche Stimmen sagen sonst „Homograph“)', () => {
    const synth = synthWith([anna]);
    speak('Noch 3 Aufgaben: Zimmer aufräumen, um 7:30. Noch 5-mal schlafen bis Urlaub.', synth as never, U as never);
    expect(said(synth)[0]!.text).toBe('Noch drei Aufgaben: Zimmer aufräumen, um sieben Uhr dreißig. Noch fünfmal schlafen bis Urlaub.');
  });
  it('stoppen: bricht ab und keine Ersatzstimme mehr hinterher', () => {
    vi.useFakeTimers();
    const synth = synthWith([anna, petra]);
    speak('Hallo', synth as never, U as never);
    stopSpeaking(synth as never);
    expect(synth.cancel).toHaveBeenCalled();
    vi.advanceTimersByTime(START_MS * 3);
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });
  it('noch keine Stimmen geladen: liest trotzdem sofort vor (Gerät wählt)', () => {
    const synth = synthWith([]);
    speak('Hallo', synth as never, U as never);
    expect(said(synth)[0]).toMatchObject({ voice: null, lang: 'de-DE' });
  });
});
