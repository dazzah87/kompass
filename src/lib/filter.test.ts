import { describe, expect, it } from 'vitest';
import { memberState, toggleMember } from './filter';

const all = ['a', 'b', 'c'];

describe('toggleMember', () => {
  it('wählt an und ab', () => {
    expect(toggleMember([], 'a', all)).toEqual(['a']);
    expect(toggleMember(['a', 'b'], 'a', all)).toEqual(['b']);
    expect(toggleMember(['a'], 'a', all)).toEqual([]); // letzte abgewählt ⇒ Alle
  });
  it('alle einzeln gewählt ⇒ wieder „Alle“', () => {
    expect(toggleMember(['a', 'b'], 'c', all)).toEqual([]);
  });
  it('ohne Personen nichts Besonderes', () => {
    expect(toggleMember([], 'x', [])).toEqual(['x']);
  });
});

describe('memberState', () => {
  it('„Alle“: jeder sichtbar, keiner extra gewählt', () => {
    expect(memberState([], 'a')).toEqual({ shown: true, picked: false });
  });
  it('Auswahl: gewählte sichtbar und markiert, übrige ausgeblendet', () => {
    expect(memberState(['a'], 'a')).toEqual({ shown: true, picked: true });
    expect(memberState(['a'], 'b')).toEqual({ shown: false, picked: false });
  });
});
