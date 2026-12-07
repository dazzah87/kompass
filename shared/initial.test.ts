import { describe, expect, it } from 'vitest';
import { initialOf, initialsOf, memberLabel } from './initial';

describe('Anfangsbuchstabe statt Symbol', () => {
  it('erster Buchstabe groß, auch nach Emoji oder Leerzeichen; Umlaute bleiben', () => {
    expect(initialOf('nutzer 1')).toBe('N');
    expect(initialOf('  ömer')).toBe('Ö');
    expect(initialOf('🦊 Lena')).toBe('L');
    expect(initialOf('')).toBe('?');
  });
  it('Texte: Symbol vor dem Namen, wenn gewählt', () => {
    expect(memberLabel({ emoji: '🦊', name: 'Lena' })).toBe('🦊 Lena');
    expect(memberLabel({ emoji: '', name: 'Lena' })).toBe('Lena');
    // mit Foto: altes Symbol nicht mehr zeigen
    expect(memberLabel({ emoji: '🦊', name: 'Lena', photo: 'p1' })).toBe('Lena');
  });
  it('gleicher Anfang: erster Buchstabe, der unterscheidet (Dora/Dina ⇒ Do/Di); Foto oder Symbol zählen nicht mit', () => {
    const m = (id: string, name: string, emoji = '', photo?: string) => ({ id, name, emoji, photo });
    const map = initialsOf([m('a', 'Dora'), m('b', 'Dina'), m('c', 'Tom'), m('d', 'Dana', '🦊'), m('e', 'Doris', '', 'v3')]);
    expect(Object.fromEntries(map)).toEqual({ a: 'Do', b: 'Di', c: 'T' });
    expect(Object.fromEntries(initialsOf([m('a', 'Tim'), m('b', 'Tom'), m('c', 'Toni')]))).toEqual({ a: 'Ti', b: 'To', c: 'Tn' });
    expect(Object.fromEntries(initialsOf([m('a', 'Lena'), m('b', 'Lena')]))).toEqual({ a: 'Le', b: 'Le' }); // gleicher Name: nichts zu machen
  });
});
