import { describe, expect, it } from 'vitest';
import { geocodable, geoKey, tilePos, tilesFor, TILE, validTile } from './geo.ts';

describe('geocodable', () => {
  it('nimmt Adressen und Ortsnamen', () => {
    expect(geocodable('  Musterstraße 1,\\n 10115 Berlin ')).toBe('Musterstraße 1,\\n 10115 Berlin'.replace(/\s+/g, ' '));
    expect(geocodable('Kita Sonnenschein')).toBe('Kita Sonnenschein');
  });
  it('lässt Links, Online-Treffen und Unsinn weg', () => {
    for (const t of [
      'https://example.org/raum',
      'Zoom',
      'Microsoft Teams-Besprechung',
      'online',
      'ab',
      '12345',
      '',
      null,
      'x'.repeat(201),
    ]) {
      expect(geocodable(t), String(t)).toBeNull();
    }
  });
  it('Schlüssel ohne Groß-/Kleinschreibung und doppelte Leerzeichen', () => {
    expect(geoKey(' Kita  Sonnenschein ')).toBe(geoKey('kita sonnenschein'));
  });
});

describe('Kacheln', () => {
  const berlin = { lat: 52.5163, lon: 13.3777 }; // Brandenburger Tor
  it('rechnet wie OpenStreetMap (bekannte Kachel)', () => {
    const p = tilePos(berlin, 16);
    expect([Math.floor(p.x), Math.floor(p.y)]).toEqual([35203, 21493]); // nachgerechnet mit asinh-Formel (OSM-Wiki „Slippy map tilenames“)
  });
  it('füllen den Ausschnitt lückenlos, Punkt genau in der Mitte', () => {
    const w = 520,
      h = 170;
    const tiles = tilesFor(berlin, w, h);
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.left + TILE))).toBeGreaterThanOrEqual(w);
    expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(0);
    expect(Math.max(...tiles.map((t) => t.top + TILE))).toBeGreaterThanOrEqual(h);
    const p = tilePos(berlin, 16);
    const home = tiles.find((t) => t.x === Math.floor(p.x) && t.y === Math.floor(p.y))!;
    expect(home.left + (p.x - home.x) * TILE).toBeCloseTo(w / 2, 0);
    expect(home.top + (p.y - home.y) * TILE).toBeCloseTo(h / 2, 0);
    expect(tiles.length).toBeLessThanOrEqual(6);
  });
  it('prüft Kachel-Adressen', () => {
    expect(validTile(16, 35203, 21493)).toBe(true);
    expect(validTile(16, 2 ** 16, 0)).toBe(false);
    expect(validTile(19, 0, 0)).toBe(false);
    expect(validTile(16, -1, 0)).toBe(false);
    expect(validTile(16, 1.5, 0)).toBe(false);
  });
});
