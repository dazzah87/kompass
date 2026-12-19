// Zeitzonen-Block im iCal: mit Sommerzeit zwei Teile nach EU-Regel, ohne nur einer.
import { describe, expect, it } from 'vitest';
import { vtimezone } from './icsZone.ts';

describe('vtimezone', () => {
  it('Berlin: Winter +0100, Sommer +0200', () => {
    expect(vtimezone('Europe/Berlin', 2026)).toEqual([
      'BEGIN:VTIMEZONE',
      'TZID:Europe/Berlin',
      'BEGIN:DAYLIGHT',
      'DTSTART:19700329T020000',
      'TZOFFSETFROM:+0100',
      'TZOFFSETTO:+0200',
      'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
      'END:DAYLIGHT',
      'BEGIN:STANDARD',
      'DTSTART:19701025T030000',
      'TZOFFSETFROM:+0200',
      'TZOFFSETTO:+0100',
      'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
      'END:STANDARD',
      'END:VTIMEZONE',
    ]);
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
