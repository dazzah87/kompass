import { describe, expect, it } from 'vitest';
import { matches } from './ctx';

describe('Personen-Filter', () => {
  it.each([
    [[], 'm-1', true],
    [['m-1'], 'm-1', true],
    [['m-2'], 'm-1', false],
    [['m-2'], null, true],
    [['m-2'], ['m-1', 'm-2'], true],
    [['m-3'], ['m-1', 'm-2'], false],
    [['m-3'], [], true],
  ] as const)('Filter %j, Eintrag %j -> %s', (filter, who, ok) => expect(matches([...filter], who as string | null | string[])).toBe(ok));
});
