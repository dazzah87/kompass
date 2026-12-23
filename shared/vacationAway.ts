// Dienstreisen in der Urlaubsplanung (rein): kommende Reisen der Eltern („Unterwegs“) und Tage, an denen alle Eltern
// gleichzeitig unterwegs sind („Beide unterwegs“ – auch wenn Kita oder Schule offen sind: wer bringt, holt ab, ist abends da?).
import { isTrip } from './business.ts';
import type { CalendarEvent, Member } from './types.ts';
import { daysOf, type PlanDay } from './vacation.ts';
import { addDay } from './zone.ts';

export interface AwayTrip {
  title: string;
  from: string;
  to: string;
  memberIds: string[];
}
export interface BothAway {
  from: string;
  to: string;
  days: number;
  trips: AwayTrip[];
}

type Ev = Pick<CalendarEvent, 'title' | 'start' | 'end' | 'allDay' | 'origin' | 'memberIds'>;

/** Dienstreisen mit Person, nach Beginn sortiert (letzter Tag einschließlich) */
export function awayTrips(events: readonly Ev[]): AwayTrip[] {
  return events
    .filter((e) => isTrip(e) && e.memberIds.length)
    .map((e) => {
      const ds = daysOf(e);
      return { title: e.title, from: ds[0]!, to: ds[ds.length - 1]!, memberIds: e.memberIds };
    })
    .sort((a, b) => a.from.localeCompare(b.from));
}

/** Zeiträume, in denen jedes Elternteil (mindestens zwei) auf Dienstreise ist – mit den Reisen darin */
export function bothAway(days: Map<string, PlanDay>, parentIds: readonly string[], trips: readonly AwayTrip[]): BothAway[] {
  if (parentIds.length < 2) return [];
  const out: BothAway[] = [];
  let cur: BothAway | null = null;
  for (const [d, p] of days) {
    const all = parentIds.every((id) => p.away.some((a) => a.memberIds.includes(id)));
    if (!all) {
      cur = null;
      continue;
    }
    if (!cur || addDay(cur.to, 1) !== d) out.push((cur = { from: d, to: d, days: 0, trips: [] }));
    cur.to = d;
    cur.days++;
  }
  for (const b of out) b.trips = trips.filter((t) => t.from <= b.to && t.to >= b.from && t.memberIds.some((id) => parentIds.includes(id)));
  return out;
}

/** Hintergrund eines Reisetags im Jahr: Farbe jeder Person, die an dem Tag weg ist (mehrere gleich breit nebeneinander,
 *  in der Reihenfolge der Familie); undefined = keine bekannte Person, dann gilt die neutrale Farbe */
export function awayPaint(away: PlanDay['away'], members: readonly Pick<Member, 'id' | 'color'>[]): string | undefined {
  const colors = members.filter((m) => away.some((a) => a.memberIds.includes(m.id))).map((m) => m.color);
  if (colors.length < 2) return colors[0];
  const at = (i: number) => `${Math.round((i / colors.length) * 100)}%`;
  return `linear-gradient(90deg, ${colors.map((c, i) => `${c} ${at(i)} ${at(i + 1)}`).join(', ')})`;
}
