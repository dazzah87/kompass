// Ferienbetreuung (rein): wer ist an welchem Arbeitstag der Schulferien bei den Kindern – abgeleitet aus den Urlauben
// der Eltern. Lücken = Arbeitstage ohne Elternteil im Urlaub; Vorschlag = wer in diesen Ferien bisher weniger übernimmt.
import type { Block, PlanDay } from './vacation.ts';
import { addDay } from './zone.ts';
import { isKidAmong } from './timetable.ts';
import type { Member } from './types.ts';

export interface CareDay { day: string; /** Eltern mit Urlaub an diesem Tag */ free: string[] }
export interface CareGap { from: string; to: string; days: number; /** Elternteil, das diese Lücke übernehmen könnte */ suggest: string | null }
export interface Care { name: string; from: string; to: string; kita?: boolean; days: CareDay[]; open: number; gaps: CareGap[] }

const off = (p: PlanDay) => p.weekend || Boolean(p.holiday);
/** Urlaub der ganzen Familie (niemand gewählt) zählt für alle Eltern */
const freeOn = (p: PlanDay, parentIds: string[]) =>
  parentIds.filter((id) => p.vacation.some((v) => v.memberIds.length === 0 || v.memberIds.includes(id)));

/** Je Schulferien-Abschnitt: Arbeitstage mit den freien Eltern und die Lücken mit Vorschlag (gleichmäßig verteilt) */
export function holidayCare(days: Map<string, PlanDay>, blocks: Block[], parentIds: string[]): Care[] {
  return blocks.filter((b) => b.workdays > 0).map((b) => {
    const list: CareDay[] = [];
    for (let d = b.from; d <= b.to; d = addDay(d, 1)) {
      const p = days.get(d);
      if (p && !off(p)) list.push({ day: d, free: freeOn(p, parentIds) });
    }
    const load = new Map(parentIds.map((id) => [id, list.filter((c) => c.free.includes(id)).length]));
    const gaps: CareGap[] = [];
    list.forEach((c, i) => {
      if (c.free.length) return;
      const last = gaps[gaps.length - 1];
      if (last && i > 0 && !list[i - 1]!.free.length) { last.to = c.day; last.days++; } else gaps.push({ from: c.day, to: c.day, days: 1, suggest: null });
    });
    for (const g of gaps) {
      const id = [...load].sort((a, z) => a[1] - z[1])[0]?.[0] ?? null;
      g.suggest = id;
      if (id) load.set(id, load.get(id)! + g.days);
    }
    return { name: b.name, from: b.from, to: b.to, ...(b.kita ? { kita: true } : {}), days: list, open: gaps.reduce((a, g) => a + g.days, 0), gaps };
  });
}

/** Wer betreut: Eltern = Personen mit eigenem Login; hat niemand einen Login, alle Erwachsenen (keine Kinder, keine Verwandten) */
export function careGivers<T extends Pick<Member, 'parent' | 'birthday' | 'relative'>>(members: readonly T[], today: string): T[] {
  const parents = members.filter((m) => m.parent);
  return parents.length ? parents : members.filter((m) => !m.relative && !isKidAmong(m, members, today));
}
