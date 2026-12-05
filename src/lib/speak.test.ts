import { describe, expect, it, vi } from 'vitest';
import { canSpeak, speak } from './speak';

describe('Vorlesen', () => {
  it('nur mit Sprachausgabe', () => {
    expect(canSpeak({})).toBe(false);
    expect(canSpeak({ speechSynthesis: {} })).toBe(true);
  });
  it('bricht Laufendes ab, spricht Deutsch, nimmt eine deutsche Stimme', () => {
    const de = { lang: 'de-DE', name: 'Anna' };
    const synth = { cancel: vi.fn(), speak: vi.fn(), getVoices: () => [{ lang: 'en-US', name: 'Sam' }, de] };
    class U { lang = ''; rate = 1; voice: unknown = null; text: string; constructor(text: string) { this.text = text; } }
    speak('Hallo', synth as never, U as never);
    expect(synth.cancel).toHaveBeenCalled();
    const u = synth.speak.mock.calls[0]![0] as U;
    expect(u).toMatchObject({ text: 'Hallo', lang: 'de-DE', voice: de });
  });
});
