import { describe, expect, it } from 'vitest';
import { ROW, waveX, wavePath } from './rankWave';

describe('rankWave', () => {
  it('rückt Stationen wellenförmig ein und wieder zurück', () => {
    expect([0, 1, 2, 3, 4, 5].map(waveX)).toEqual([0, 36, 56, 36, 0, 36]);
  });
  it('Pfad beginnt an der ersten Symbol-Mitte und hat einen Bogen je weitere Station', () => {
    expect(wavePath(0)).toBe('');
    expect(wavePath(1)).toBe(`M32 ${ROW / 2}`);
    const d = wavePath(3);
    expect(d.startsWith('M32 36')).toBe(true);
    expect(d.match(/C/g)).toHaveLength(2);
    expect(d.endsWith(`88 ${2 * ROW + ROW / 2}`)).toBe(true); // Station 2: 56 + 32
  });
});
