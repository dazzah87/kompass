import { describe, expect, it } from 'vitest';
import { initialOf, memberLabel, memberMark } from './initial';

describe('Anfangsbuchstabe statt Symbol', () => {
  it('erster Buchstabe groß, auch nach Emoji oder Leerzeichen; Umlaute bleiben', () => {
    expect(initialOf('nutzer 1')).toBe('N');
    expect(initialOf('  ömer')).toBe('Ö');
    expect(initialOf('🦊 Lena')).toBe('L');
    expect(initialOf('')).toBe('?');
  });
  it('Texte und Einzelzeichen: Symbol, wenn gewählt, sonst Name bzw. Buchstabe', () => {
    expect(memberLabel({ emoji: '🦊', name: 'Lena' })).toBe('🦊 Lena');
    expect(memberLabel({ emoji: '', name: 'Lena' })).toBe('Lena');
    expect(memberMark({ emoji: '', name: 'Lena' })).toBe('L');
    expect(memberMark({ emoji: '🦊', name: 'Lena' })).toBe('🦊');
  });
});
