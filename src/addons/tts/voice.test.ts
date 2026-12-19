import { describe, expect, it } from 'vitest';
import { rankVoices } from './voice';

const pickVoice = <V extends Parameters<typeof rankVoices>[0][number]>(v: readonly V[]) => rankVoices(v)[0];

const v = (name: string, lang = 'de-DE') => ({ name, lang });

describe('Stimme wählen', () => {
  it('nimmt nie Spaß- oder Eloquence-Stimmen, auch wenn sie zuerst kommen', () => {
    const anna = v('Anna');
    expect(pickVoice([v('Grandma (Deutsch (Deutschland))'), v('Rocko (Deutsch (Deutschland))'), v('Eddy'), anna])).toBe(anna);
  });
  it('nur Spaßstimmen ⇒ keine (Gerät wählt selbst)', () => {
    expect(pickVoice([v('Shelley (Deutsch (Deutschland))'), v('Flo')])).toBeUndefined();
  });
  it('Premium vor Erweitert vor einfacher Stimme', () => {
    const prem = v('Petra (Premium)');
    expect(pickVoice([v('Anna'), v('Anna (Erweitert)'), prem])).toBe(prem);
    const enh = v('Markus (Erweitert)');
    expect(pickVoice([v('Anna'), enh])).toBe(enh);
  });
  it('nur Deutsch, Hochdeutsch bevorzugt', () => {
    const de = v('Unbekannt');
    expect(pickVoice([v('Samantha', 'en-US'), v('Unbekannt', 'de-CH'), de])).toBe(de);
    expect(pickVoice([v('Samantha', 'en-US')])).toBeUndefined();
  });
  it('Chrome/Edge: Google- und Natural-Stimmen sind gut', () => {
    const g = v('Google Deutsch');
    expect(pickVoice([v('eSpeak German', 'de'), g])).toBe(g);
  });
});
