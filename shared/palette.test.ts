import { describe, expect, it } from 'vitest';
import { PASTELS, nextFreePastel } from './palette';

describe('PASTELS', () => {
  it('hat 10 eindeutige, gültige Farben', () => {
    expect(PASTELS).toHaveLength(10);
    expect(new Set(PASTELS.map((p) => p.hex)).size).toBe(10);
    for (const p of PASTELS) expect(p.hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('nextFreePastel wählt die erste freie Farbe', () => {
    expect(nextFreePastel([])).toBe(PASTELS[0].hex);
    expect(nextFreePastel([PASTELS[0]!.hex.toUpperCase()])).toBe(PASTELS[1]!.hex);
  });
});
