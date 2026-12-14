import { describe, expect, it } from 'vitest';
import { FALLBACK_EMOJIS, fallbackEmojis, firstFreeEmoji, memberLabel } from './initial';

const m = (id: string, emoji = '', photo?: string) => ({ id, emoji, photo });

describe('Gesicht: Foto oder Symbol, keine Kürzel', () => {
  it('Texte: Symbol vor dem Namen, wenn gewählt', () => {
    expect(memberLabel({ emoji: '🦊', name: 'Lena' })).toBe('🦊 Lena');
    expect(memberLabel({ emoji: '', name: 'Lena' })).toBe('Lena');
    expect(memberLabel({ emoji: '🦊', name: 'Lena', photo: 'p1' })).toBe('Lena');
  });
  it('ohne Foto und Symbol: freies Tier, in Reihenfolge, nie doppelt mit einem gewählten', () => {
    const map = fallbackEmojis([m('a'), m('b', '🦊'), m('c'), m('d', '', 'p1')]);
    expect(Object.fromEntries(map)).toEqual({ a: '🐻', c: '🐼' });
  });
  it('ein Symbol mit Foto zählt nicht als vergeben', () => {
    expect(fallbackEmojis([m('a'), m('b', '🦊', 'p1')]).get('a')).toBe('🦊');
  });
  it('alle vergeben: reihum statt nichts', () => {
    const taken = FALLBACK_EMOJIS.map((e, i) => m(`t${i}`, e));
    expect(fallbackEmojis([...taken, m('x')]).get('x')).toBe(FALLBACK_EMOJIS[0]);
  });
  it('neue Person bekommt das erste freie Symbol', () => {
    expect(firstFreeEmoji([{ emoji: '🦊' }, { emoji: '' }])).toBe('🐻');
    expect(firstFreeEmoji(FALLBACK_EMOJIS.map((emoji) => ({ emoji })))).toBe('🦊');
  });
});
