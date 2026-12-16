import { describe, expect, it } from 'vitest';
import { isDateKey } from './dates';

describe('isDateKey', () => {
  it.each(['2026-12-24', '2028-02-29', '2026-01-01'])('gültig: %s', (v) => expect(isDateKey(v)).toBe(true));
  it.each(['2026-02-30', '2027-02-29', '2026-13-01', '2026-1-1', '24.12.2026', '', null, 20261224])('ungültig: %s', (v) =>
    expect(isDateKey(v)).toBe(false),
  );
});
