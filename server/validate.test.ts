import { describe, expect, it } from 'vitest';
import { f, pick } from './validate.ts';

describe('zentrale Eingabeprüfung', () => {
  const shape = {
    title: f.string(),
    done: f.boolean(),
    list: f.oneOf(['todo', 'chores']),
    memberId: f.ref(),
    n: f.number(),
    tags: f.strings(),
    on: f.flags(),
  };
  it('nimmt nur beschriebene Felder im richtigen Typ', () => {
    expect(
      pick(shape, { title: 'A', done: true, list: 'todo', memberId: null, n: 3, tags: ['x', 1], on: { a: true, b: 'ja' }, extra: 'weg' }),
    ).toEqual({ title: 'A', done: true, list: 'todo', memberId: null, n: 3, tags: ['x'], on: { a: true } });
  });
  it('falscher Typ ⇒ wie nicht angegeben', () => {
    expect(pick(shape, { title: 5, done: 'ja', list: 'nope', memberId: 7, n: Number.NaN, tags: 'x', on: [] })).toEqual({});
  });
  it('kein Objekt ⇒ leer; Prototyp-Tricks kommen nicht durch', () => {
    expect(pick(shape, null)).toEqual({});
    expect(pick(shape, [1, 2])).toEqual({});
    const evil = JSON.parse('{"__proto__": {"admin": true}, "title": "x"}');
    const r = pick({ ...shape, __proto__: f.string() } as typeof shape, evil);
    expect(Object.getPrototypeOf(r)).toBe(Object.prototype);
    expect((r as Record<string, unknown>).admin).toBeUndefined();
  });
});
