import { describe, expect, it } from 'vitest';
import { plainTitle, splitSymbol } from './titles';

describe('splitSymbol', () => {
  it('trennt ein Symbol am Anfang vom Titel', () => {
    expect(splitSymbol('🛒 Wocheneinkauf')).toEqual(['🛒', 'Wocheneinkauf']);
    expect(splitSymbol('👨‍👩‍👧 Ausflug')).toEqual(['👨‍👩‍👧', 'Ausflug']); // zusammengesetztes Symbol bleibt ganz
    expect(splitSymbol('⚽️  Training')).toEqual(['⚽️', 'Training']);
    expect(splitSymbol('🇩🇪 Feiertag')).toEqual(['🇩🇪', 'Feiertag']);
  });
  it('null bei Titeln ohne Symbol am Anfang', () => {
    expect(splitSymbol('Zahnarzt 🦷')).toBeNull();
    expect(splitSymbol('Elternabend Klasse 3')).toBeNull();
    expect(splitSymbol('🦷Zahnarzt')).toBeNull(); // ohne Leerzeichen: nichts zu binden
    expect(splitSymbol('')).toBeNull();
  });
});

it('plainTitle: Symbol am Anfang weg, sonst unverändert', () => {
  expect(['🎒 Weihnachtsferien', 'Zahnarzt 🦷', '⚽️ '].map(plainTitle)).toEqual(['Weihnachtsferien', 'Zahnarzt 🦷', '⚽️ ']);
});
