import { describe, expect, it } from 'vitest';
import { addDay, addMonth, localDay, msOfLocalDay, tzOffsetMinutes, weekday, zonedMs, zonedTime } from './zone.ts';

describe('zone', () => {
  it('Berlin: Winter +60, Sommer +120; Indien +330; New York -300', () => {
    expect(tzOffsetMinutes(Date.UTC(2026, 0, 10), 'Europe/Berlin')).toBe(60);
    expect(tzOffsetMinutes(Date.UTC(2026, 6, 10), 'Europe/Berlin')).toBe(120);
    expect(tzOffsetMinutes(Date.UTC(2026, 0, 10), 'Asia/Kolkata')).toBe(330);
    expect(tzOffsetMinutes(Date.UTC(2026, 0, 10), 'America/New_York')).toBe(-300);
  });
  it('Ortszeit → Zeitpunkt, auch an Tagen der Zeitumstellung', () => {
    expect(new Date(zonedTime('2026-03-10', '18:00', 'Europe/Berlin')).toISOString()).toBe('2026-03-10T17:00:00.000Z');
    expect(new Date(zonedTime('2026-03-29', '18:00', 'Europe/Berlin')).toISOString()).toBe('2026-03-29T16:00:00.000Z'); // Umstellung auf Sommerzeit
    expect(new Date(zonedTime('2026-10-25', '01:30', 'Europe/Berlin')).toISOString()).toBe('2026-10-24T23:30:00.000Z');
  });
  it('Ortsdatum, Wochentag, Tage addieren', () => {
    expect(localDay(Date.UTC(2026, 2, 10, 23, 30), 'Europe/Berlin')).toBe('2026-03-11');
    expect(weekday('2026-12-07')).toBe(1); // Montag
    expect(weekday('2026-12-06')).toBe(7); // Sonntag
    expect(addDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDay('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('baut Intl.DateTimeFormat je Zeitzone nur einmal (Anlegen ist teuer, Urlaubsansicht rechnet hunderte Tage)', () => {
    const Real = Intl.DateTimeFormat;
    let built = 0;
    Intl.DateTimeFormat = class extends Real {
      constructor(...a: ConstructorParameters<typeof Real>) {
        super(...a);
        built++;
      }
    } as typeof Real;
    try {
      for (let i = 0; i < 50; i++) {
        localDay(Date.UTC(2026, 0, 1) + i * 86400_000, 'Pacific/Chatham');
        tzOffsetMinutes(Date.UTC(2026, 0, 1) + i * 86400_000, 'Pacific/Chatham');
      }
    } finally {
      Intl.DateTimeFormat = Real;
    }
    expect(built).toBeLessThanOrEqual(2);
  });
});

describe('Monate und Uhrzeit in der Zone', () => {
  it('addMonth: 31. -> Monatsende, Schaltjahr, Jahreswechsel', () => {
    expect(addMonth('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonth('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonth('2027-11-15', 3)).toBe('2028-02-15');
    expect(addMonth('2028-02-29', 12)).toBe('2029-02-28');
  });
  it('msOfLocalDay und zonedMs passen zusammen, auch am Tag der Zeitumstellung', () => {
    const t = Date.parse('2027-03-28T16:00:00.000Z'); // 18:00 in Berlin (Sommerzeit seit heute)
    expect(msOfLocalDay(t, 'Europe/Berlin')).toBe(18 * 3_600_000);
    expect(zonedMs('2027-03-28', 18 * 3_600_000, 'Europe/Berlin')).toBe(t);
  });
});
