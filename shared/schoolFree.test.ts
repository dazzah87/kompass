import { describe, expect, it } from 'vitest';
import { schoolFreeLocal, schoolFreeOn } from './schoolFree.ts';
import type { LocalEvent } from './types.ts';

const ev = (p: Partial<LocalEvent>): LocalEvent => ({
  id: 'e',
  title: 'Krank',
  start: '2026-12-09',
  end: '2026-12-11',
  allDay: true,
  memberIds: ['k1'],
  repeat: 'none',
  repeatUntil: null,
  skip: [],
  schoolFree: true,
  createdBy: null,
  updatedAt: '',
  ...p,
});

describe('schulfrei', () => {
  it('Kalender-Einträge: nur mit Schalter, ganztägig, für die Person oder die ganze Familie', () => {
    const list = [
      { ...ev({}), local: ev({}) },
      { ...ev({ memberIds: [] }), local: ev({ memberIds: [] }), start: '2026-12-14', end: '2026-12-15' },
    ];
    expect(schoolFreeOn(list, '2026-12-10', 'k1')).toHaveLength(1);
    expect(schoolFreeOn(list, '2026-12-10', 'k2')).toHaveLength(0);
    expect(schoolFreeOn(list, '2026-12-10', null)).toHaveLength(0); // Aufgabe „für alle“: ein krankes Kind reicht nicht
    expect(schoolFreeOn(list, '2026-12-14', null)).toHaveLength(1);
    expect(schoolFreeOn(list, '2026-12-11', 'k1')).toHaveLength(0); // Ende ausschließlich
    expect(schoolFreeOn([{ ...list[0]!, local: ev({ schoolFree: undefined }) }], '2026-12-10', 'k1')).toHaveLength(0);
  });

  it('Server: eigene Termine inkl. Serien (z. B. jeden Mittwoch frei), ausgelassene Tage zählen nicht', () => {
    const wed = ev({ start: '2026-12-02', end: '2026-12-03', repeat: 'weekly', skip: ['2026-12-16'] });
    expect(schoolFreeLocal([wed], '2026-12-09', 'k1')).toBe(true);
    expect(schoolFreeLocal([wed], '2026-12-10', 'k1')).toBe(false);
    expect(schoolFreeLocal([wed], '2026-12-16', 'k1')).toBe(false);
    expect(schoolFreeLocal([wed], '2026-12-09', 'k2')).toBe(false);
    expect(schoolFreeLocal([ev({ schoolFree: undefined })], '2026-12-09', 'k1')).toBe(false);
    expect(
      schoolFreeLocal([ev({ allDay: false, start: '2026-12-09T08:00:00.000Z', end: '2026-12-09T09:00:00.000Z' })], '2026-12-09', 'k1'),
    ).toBe(false);
  });
});
