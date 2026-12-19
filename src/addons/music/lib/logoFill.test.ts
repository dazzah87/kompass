import { describe, expect, it } from 'vitest';
import { cornerColor, isSquare, tintOf } from './logoFill';

describe('Senderlogo füllt den Knopf', () => {
  it('Eckfarbe wird Hintergrund, durchsichtige Ecke bleibt weiß', () => {
    expect(cornerColor([34, 85, 160, 255])).toBe('rgb(34 85 160)');
    expect(cornerColor([0, 0, 0, 0])).toBeNull();
  });
  it('quadratisch füllt den Kreis, breite Logos nicht', () => {
    expect(isSquare(180, 180)).toBe(true);
    expect(isSquare(180, 170)).toBe(true);
    expect(isSquare(400, 120)).toBe(false);
    expect(isSquare(0, 0)).toBe(false);
  });
});

describe('Farbe für den Hintergrund der Bühne', () => {
  const px = (...c: number[][]) => c.flat();
  it('Logo auf Weiß: nur die Logofarbe zählt, nicht das Weiß', () => {
    expect(tintOf(px([255, 255, 255, 255], [255, 255, 255, 255], [200, 20, 40, 255]))).toBe('rgb(200 20 40)');
  });
  it('kräftige Bildpunkte zählen mehr als blasse', () => {
    const t = tintOf(px([0, 0, 220, 255], [120, 120, 130, 255]))!;
    const [, , b] = t.match(/\d+/g)!.map(Number);
    expect(b).toBeGreaterThan(190);
  });
  it('nur Schwarz, Weiß oder Durchsichtiges ⇒ keine Farbe', () => {
    expect(tintOf(px([0, 0, 0, 255], [255, 255, 255, 255], [200, 20, 40, 0]))).toBeNull();
    expect(tintOf([])).toBeNull();
  });
});
