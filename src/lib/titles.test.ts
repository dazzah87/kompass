import { describe, expect, it } from 'vitest';
import { glueSymbol } from './titles';

describe('glueSymbol', () => {
  it('bindet ein Symbol am Anfang an das erste Wort', () => {
    expect(glueSymbol('🛒 Wocheneinkauf')).toBe('🛒\u00A0Wocheneinkauf');
    expect(glueSymbol('👨‍👩‍👧 Ausflug')).toBe('👨‍👩‍👧\u00A0Ausflug'); // zusammengesetztes Symbol bleibt ganz
    expect(glueSymbol('⚽️  Training')).toBe('⚽️\u00A0Training');
    expect(glueSymbol('🇩🇪 Feiertag')).toBe('🇩🇪\u00A0Feiertag');
  });
  it('lässt Titel ohne Symbol am Anfang unverändert', () => {
    expect(glueSymbol('Zahnarzt 🦷')).toBe('Zahnarzt 🦷');
    expect(glueSymbol('Elternabend Klasse 3')).toBe('Elternabend Klasse 3');
    expect(glueSymbol('')).toBe('');
  });
});
