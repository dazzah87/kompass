import { describe, expect, it } from 'vitest';
import { hourOptions } from './hours';

describe('hourOptions', () => {
  it('liefert jede volle Stunde mit zweistelliger Anzeige', () => {
    const o = hourOptions(0, 23);
    expect(o).toHaveLength(24);
    expect(o[0]).toEqual([0, '00:00']);
    expect(o[7]).toEqual([7, '07:00']);
    expect(o[23]).toEqual([23, '23:00']);
  });
  it('hält sich an die Grenzen (Kalender bis 24:00)', () => {
    expect(hourOptions(13, 24).map(([h]) => h)).toEqual([13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);
    expect(hourOptions(-3, 30).at(-1)).toEqual([24, '24:00']);
  });
});
