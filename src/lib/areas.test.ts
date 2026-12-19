import { describe, expect, it } from 'vitest';
import { NAV_FEATURES } from '../../shared/navOrder';
import { AUTO_FEATURES } from '../../shared/featureUse';
import { AREA_NAME } from './areas';

describe('Namen der Bereiche', () => {
  it('jeder Bereich hat genau einen, eigenen Namen', () => {
    for (const k of [...NAV_FEATURES, ...AUTO_FEATURES]) expect(AREA_NAME[k]).toBeTruthy();
    const names = Object.values(AREA_NAME);
    expect(new Set(names).size).toBe(names.length);
  });
  it('Gegenprobe: die früheren Zweitnamen kommen nicht mehr vor', () => {
    expect(Object.values(AREA_NAME)).not.toContain('Urlaubsansicht');
    expect(Object.values(AREA_NAME)).not.toContain('Stundenplan');
  });
});
