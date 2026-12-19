import { describe, expect, it } from 'vitest';
import { PASTELS, nextFreePastel, pastelName } from './palette';

describe('PASTELS', () => {
  it('hat 10 eindeutige, gültige Farben', () => {
    expect(PASTELS).toHaveLength(10);
    expect(new Set(PASTELS.map((p) => p.hex)).size).toBe(10);
    for (const p of PASTELS) expect(p.hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  // Kräftiger als früher, aber Schrift (dunkel, --text #1c2b2f / Anfangsbuchstabe #20363b) bleibt sehr gut lesbar
  const lum = (hex: string) =>
    [1, 3, 5]
      .map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      })
      .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  it.each(PASTELS.map((p) => [p.name, p.hex]))('dunkle Schrift auf %s ≥ 6,5:1', (_n, hex) => {
    expect(ratio('#1c2b2f', hex)).toBeGreaterThanOrEqual(6.5);
    expect(ratio('#20363b', hex)).toBeGreaterThanOrEqual(6.4);
  });

  it('nextFreePastel wählt die erste freie Farbe', () => {
    expect(nextFreePastel([])).toBe(PASTELS[0].hex);
    expect(nextFreePastel([PASTELS[0]!.hex.toUpperCase()])).toBe(PASTELS[1]!.hex);
  });
  it('alle Farben vergeben: reihum weiter', () => {
    const all = PASTELS.map((p) => p.hex);
    expect(nextFreePastel(all)).toBe(PASTELS[0]!.hex);
    expect(nextFreePastel([...all, all[0]!])).toBe(PASTELS[1]!.hex);
  });
  it('pastelName nennt bekannte Farben beim Namen, fremde bleiben der Farbwert', () => {
    expect(pastelName(PASTELS[0]!.hex.toUpperCase())).toBe(PASTELS[0]!.name);
    expect(pastelName('#123456')).toBe('#123456');
  });
});
