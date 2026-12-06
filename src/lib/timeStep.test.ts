import { describe, expect, it } from 'vitest';
import { hourStep } from './timeStep';

describe('hourStep', () => {
  it('gleich innerhalb einer Stunde, neu zur vollen Stunde und um Mitternacht', () => {
    expect(hourStep(new Date(2026, 11, 6, 14, 1))).toBe(hourStep(new Date(2026, 11, 6, 14, 59)));
    expect(hourStep(new Date(2026, 11, 6, 14, 59))).not.toBe(hourStep(new Date(2026, 11, 6, 15, 0)));
    expect(hourStep(new Date(2026, 11, 6, 23, 59))).not.toBe(hourStep(new Date(2026, 11, 7, 0, 0)));
    expect(hourStep(new Date(2026, 11, 6, 0, 0))).not.toBe(hourStep(new Date(2026, 11, 7, 0, 0))); // nächster Tag, gleiche Stunde
  });
});
