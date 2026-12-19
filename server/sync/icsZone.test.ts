// Zeitzonen-Block im iCal: mit Sommerzeit zwei Teile nach EU-Regel, ohne nur einer.
import { describe, expect, it } from 'vitest';
import { vtimezone } from './icsZone.ts';

describe('vtimezone', () => {
  it('Berlin: Winter +0100, Sommer +0200', () => {
    const z = vtimezone('Europe/Berlin', 2026).join('\n');
    expect(z).toContain('TZID:Europe/Berlin');
    expect(z).toContain('BEGIN:DAYLIGHT');
    expect(z).toContain('TZOFFSETTO:+0200');
    expect(z).toContain('TZOFFSETTO:+0100');
  });
  it('Zone ohne Sommerzeit: nur STANDARD', () => {
    const z = vtimezone('Asia/Tokyo', 2026).join('\n');
    expect(z).toContain('BEGIN:STANDARD');
    expect(z).not.toContain('BEGIN:DAYLIGHT');
    expect(z).toContain('TZOFFSETTO:+0900');
  });
  it('UTC: Versatz +0000', () => {
    expect(vtimezone('UTC', 2026).join('\n')).toContain('TZOFFSETTO:+0000');
  });
});
