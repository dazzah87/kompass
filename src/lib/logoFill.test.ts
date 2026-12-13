import { describe, expect, it } from 'vitest';
import { cornerColor, isSquare } from './logoFill';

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
