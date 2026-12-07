import { describe, expect, it, vi } from 'vitest';
import { canSpeak, speak } from './speak';

class U { lang = ''; rate = 1; voice: unknown = null; text: string; constructor(text: string) { this.text = text; } }
const synthWith = (voices: unknown[]) => ({ cancel: vi.fn(), speak: vi.fn(), getVoices: () => voices });

describe('Vorlesen', () => {
  it('nur mit Sprachausgabe', () => {
    expect(canSpeak({})).toBe(false);
    expect(canSpeak({ speechSynthesis: {} })).toBe(true);
  });
  it('bricht Laufendes ab, spricht Deutsch, nimmt eine gute deutsche Stimme statt Spaßstimme', () => {
    const anna = { lang: 'de-DE', name: 'Anna' };
    const synth = synthWith([{ lang: 'en-US', name: 'Sam' }, { lang: 'de-DE', name: 'Grandma (Deutsch (Deutschland))' }, anna]);
    speak('Hallo', synth as never, U as never);
    expect(synth.cancel).toHaveBeenCalled();
    expect(synth.speak.mock.calls[0]![0]).toMatchObject({ text: 'Hallo', lang: 'de-DE', voice: anna });
  });
  it('noch keine Stimmen geladen: liest trotzdem sofort vor (Gerät wählt)', () => {
    const synth = synthWith([]);
    speak('Hallo', synth as never, U as never);
    expect(synth.speak.mock.calls[0]![0]).toMatchObject({ voice: null, lang: 'de-DE' });
  });
});
