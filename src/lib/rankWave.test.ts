import { describe, expect, it } from 'vitest';
import { COL, segmentPath, waveAt, wavePath } from './rankWave';

describe('rankWave', () => {
  it('Stationen gehen nach rechts und wellenförmig auf und ab', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => waveAt(i).y)).toEqual([72, 52, 42, 52, 72, 92, 102, 92, 72]);
    expect(waveAt(3).x).toBe(3 * COL + COL / 2);
  });
  it('Pfad beginnt an der ersten Symbol-Mitte und hat einen Bogen je weitere Station', () => {
    expect(wavePath(0)).toBe('');
    expect(wavePath(1)).toBe(`M${COL / 2} 72`);
    const d = wavePath(3);
    expect(d.match(/C/g)).toHaveLength(2);
    expect(d.endsWith(`${2 * COL + COL / 2} 42`)).toBe(true);
  });
  it('Stück zur nächsten Station ist genau der passende Bogen des ganzen Wegs', () => {
    const seg = segmentPath(2);
    expect(seg.startsWith(`M${waveAt(2).x} ${waveAt(2).y} C`)).toBe(true);
    expect(wavePath(4).endsWith(seg.slice(seg.indexOf('C')))).toBe(true);
  });
});
