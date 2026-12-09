import { describe, expect, it } from 'vitest';
import { planDays, schoolBlocks } from './vacation.ts';
import { holidayCare } from './vacationCare.ts';

// Sommerferien Mo 3.8. – Fr 14.8.2026 (zwei Wochen, 10 Arbeitstage)
const school = { title: 'Sommerferien', start: '2026-08-03', end: '2026-08-15', allDay: true, origin: 'holiday' as const, memberIds: [], calendarName: 'Schulferien' };
const vac = (from: string, toExcl: string, memberIds: string[]) => ({ title: 'Urlaub', start: from, end: toExcl, allDay: true, origin: 'local' as const, memberIds, local: { vacation: true } });
const care = (events: object[], parents = ['m-1', 'm-2']) => {
  const days = planDays(events as never, '2026-08-01', '2026-08-31');
  return holidayCare(days, schoolBlocks(days), parents);
};

describe('holidayCare', () => {
  it('ohne Urlaub: alle Arbeitstage offen, eine Lücke am Stück über das Wochenende hinweg', () => {
    const [c] = care([school]);
    expect(c!.days).toHaveLength(10);
    expect(c!.open).toBe(10);
    expect(c!.gaps).toEqual([{ from: '2026-08-03', to: '2026-08-14', days: 10, suggest: 'm-1' }]);
  });
  it('Urlaub eines Elternteils deckt seine Tage; Vorschlag für den Rest ist das andere Elternteil', () => {
    const [c] = care([school, vac('2026-08-03', '2026-08-08', ['m-1'])]);
    expect(c!.days[0]!.free).toEqual(['m-1']);
    expect(c!.open).toBe(5);
    expect(c!.gaps).toEqual([{ from: '2026-08-10', to: '2026-08-14', days: 5, suggest: 'm-2' }]);
  });
  it('Familien-Urlaub (niemand gewählt) zählt für beide Eltern; Urlaub eines Kindes deckt nichts', () => {
    const [c] = care([school, vac('2026-08-03', '2026-08-04', []), vac('2026-08-05', '2026-08-06', ['m-3'])]);
    expect(c!.days[0]!.free).toEqual(['m-1', 'm-2']);
    expect(c!.days[2]!.free).toEqual([]);
    expect(c!.gaps.map((g) => [g.from, g.to])).toEqual([['2026-08-04', '2026-08-14']]);
  });
  it('mehrere Lücken werden auf die Eltern verteilt; ohne Eltern kein Vorschlag', () => {
    const [c] = care([school, vac('2026-08-06', '2026-08-07', ['m-2'])]);
    expect(c!.gaps.map((g) => g.suggest)).toEqual(['m-1', 'm-2']);
    expect(care([school], [])[0]!.gaps[0]!.suggest).toBeNull();
  });
});
