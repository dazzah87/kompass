// Ferienbetreuung (rein): wer ist an welchem Arbeitstag der Schulferien bei den Kindern – abgeleitet aus den Urlauben
// der Eltern. Lücken = Arbeitstage ohne Elternteil im Urlaub; Vorschlag = wer in diesen Ferien bisher weniger übernimmt.
import type { Block, PlanDay } from './vacation.ts';
import { addDay } from './zone.ts';
import { isKidAmong } from './timetable.ts';
import type { Member } from './types.ts';

export interface CareDay {
  day: string;
  /** Eltern mit Urlaub an diesem Tag */ free: string[];
}
export interface CareGap {
  from: string;
  to: string;
  days: number;
  /** Elternteil, das diese Lücke übernehmen könnte */ suggest: string | null;
  /** Eltern auf Dienstreise in dieser Lücke (Titel der Reise); blocked = an allen Tagen der Lücke weg */
  away: { id: string; title: string }[];
  blocked: string[];
}
export interface Care {
  name: string;
  from: string;
  to: string;
  kita?: boolean;
  /** nur zur Übersicht (Kita offen) */ info?: boolean;
  days: CareDay[];
  open: number;
  gaps: CareGap[];
}

const off = (p: PlanDay) => p.weekend || Boolean(p.holiday);
const awayOn = (p: PlanDay | undefined, id: string) => Boolean(p?.away.some((a) => a.memberIds.includes(id)));
/** Urlaub der ganzen Familie (niemand gewählt) zählt für alle Eltern – außer an Tagen auf Dienstreise */
const freeOn = (p: PlanDay, parentIds: string[]) =>
  parentIds.filter((id) => !awayOn(p, id) && p.vacation.some((v) => v.memberIds.length === 0 || v.memberIds.includes(id)));

/** Je Schulferien-Abschnitt: Arbeitstage mit den freien Eltern und die Lücken mit Vorschlag (gleichmäßig verteilt) */
export function holidayCare(days: Map<string, PlanDay>, blocks: Block[], parentIds: string[]): Care[] {
  return blocks
    .filter((b) => b.workdays > 0)
    .map((b) => {
      const list: CareDay[] = [];
      for (let d = b.from; d <= b.to; d = addDay(d, 1)) {
        const p = days.get(d);
        if (p && !off(p)) list.push({ day: d, free: freeOn(p, parentIds) });
      }
      const load = new Map(parentIds.map((id) => [id, list.filter((c) => c.free.includes(id)).length]));
      const gaps: CareGap[] = [];
      list.forEach((c, i) => {
        if (c.free.length || b.info) return;
        const last = gaps[gaps.length - 1];
        if (last && i > 0 && !list[i - 1]!.free.length) {
          last.to = c.day;
          last.days++;
        } else gaps.push({ from: c.day, to: c.day, days: 1, suggest: null, away: [], blocked: [] });
      });
      for (const g of gaps) {
        Object.assign(g, gapAway(days, g, parentIds));
        const id = [...load].filter(([pid]) => !g.blocked.includes(pid)).sort((a, z) => a[1] - z[1])[0]?.[0] ?? null;
        g.suggest = id;
        if (id) load.set(id, load.get(id)! + g.days);
      }
      return {
        name: b.name,
        from: b.from,
        to: b.to,
        ...(b.kita ? { kita: true } : {}),
        ...(b.info ? { info: true } : {}),
        days: list,
        open: gaps.reduce((a, g) => a + g.days, 0),
        gaps,
      };
    })
    .filter((c) => c.days.length > 0); // z. B. Ferienrest nach der Kita-Zeit nur am Wochenende
}

/** Dienstreisen der Eltern in einer Lücke (je Person und Reise einmal) und wer an allen Tagen der Lücke weg ist */
function gapAway(days: Map<string, PlanDay>, g: CareGap, parentIds: string[]): Pick<CareGap, 'away' | 'blocked'> {
  const work = [...days].filter(([d, p]) => d >= g.from && d <= g.to && !off(p));
  const seen = new Map<string, { id: string; title: string }>();
  for (const [, p] of work)
    for (const a of p.away) for (const id of a.memberIds) if (parentIds.includes(id)) seen.set(id + a.title, { id, title: a.title });
  return { away: [...seen.values()], blocked: parentIds.filter((id) => work.length > 0 && work.every(([, p]) => awayOn(p, id))) };
}

/** Wer betreut: Eltern = Personen mit eigenem Login; hat niemand einen Login, alle Erwachsenen (keine Kinder, keine Verwandten) */
export function careGivers<T extends Pick<Member, 'parent' | 'birthday' | 'relative'>>(members: readonly T[], today: string): T[] {
  const parents = members.filter((m) => m.parent);
  return parents.length ? parents : members.filter((m) => !m.relative && !isKidAmong(m, members, today));
}
