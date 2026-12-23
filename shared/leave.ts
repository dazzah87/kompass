// Urlaubstage je Person (rein): Anspruch gilt jedes Jahr neu, Resturlaub aus dem Vorjahr trägt der Verwalter je Jahr ein.
// Verplant = Arbeitstage (Mo–Fr ohne gesetzliche Feiertage) mit eigenem oder Familien-Urlaub – abgeleitet aus dem Kalender,
// nichts davon wird gespeichert. Tage auf Dienstreise zählen nicht (wie in der Ferienbetreuung), freie Tage („Nutzer 1 frei“) auch nicht.
import { publicHolidays, type Region } from './holidays.ts';
import { daysOf, isVacation, off, planDays } from './vacation.ts';
import { freeOn } from './vacationCare.ts';

export interface Leave {
  /** Anspruch je Kalenderjahr (0 = nicht zählen) */
  days: number;
  /** Jahr → Resturlaub aus dem Vorjahr, der in diesem Jahr dazukommt */
  carry: Record<string, number>;
}

export const MAX_LEAVE = 100;

/** 0–100 Tage, auch halbe; sonst undefined */
export const parseDays = (v: unknown): number | undefined =>
  typeof v === 'number' && v >= 0 && v <= MAX_LEAVE && Number.isInteger(v * 2) ? v : undefined;

/** „2,5“ */
export const fmtDays = (n: number) => String(n).replace('.', ',');

type Result = { ok: true; v: Leave | undefined } | { ok: false; error: string };

/** Anspruch und/oder Resturlaub eines Jahres ändern (Resturlaub nur fürs Vorjahr, dieses und nächstes Jahr); nichts mehr eingetragen ⇒ undefined */
export function setLeave(cur: Leave | undefined, p: { days?: number; year?: number; carry?: number }, thisYear: number): Result {
  const next: Leave = { days: cur?.days ?? 0, carry: { ...cur?.carry } };
  const bad = { ok: false as const, error: `Urlaubstage: 0 bis ${MAX_LEAVE}, auch halbe` };
  if (p.days !== undefined) {
    const days = parseDays(p.days);
    if (days === undefined) return bad;
    next.days = days;
  }
  if (p.carry !== undefined || p.year !== undefined) {
    if (p.year === undefined || !Number.isInteger(p.year) || Math.abs(p.year - thisYear) > 1) return { ok: false, error: 'Jahr ungültig' };
    const carry = parseDays(p.carry);
    if (carry === undefined) return bad;
    if (carry) next.carry[p.year] = carry;
    else delete next.carry[p.year];
  }
  return { ok: true, v: next.days || Object.keys(next.carry).length ? next : undefined };
}

export interface LeaveState {
  /** Resturlaub aus dem Vorjahr */ carry: number;
  /** Anspruch + Resturlaub */ total: number;
  /** genommen und geplant */ planned: number;
  /** negativ = mehr verplant als da */ left: number;
}

/** „Nutzer 1 frei“ ohne „Urlaub“ (Ausgleichstag, fester freier Tag): die Person ist da, es kostet aber keinen Urlaubstag */
const isFreeDay = (e: Parameters<typeof planDays>[0][number]) => isVacation(e) && !e.local?.vacation && !/urlaub/i.test(e.title);

/** Stand je Person (nur Personen mit Anspruch) in einem Kalenderjahr. Die Feiertage rechnet Kompass selbst aus –
 *  sie zählen auch dann nicht als Urlaubstag, wenn sie im Kalender ausgeblendet sind. */
export function leaveStates(
  people: readonly { id: string; leave?: Leave }[],
  events: Parameters<typeof planDays>[0],
  year: number,
  region: Region,
): Map<string, LeaveState> {
  const days = planDays(events, `${year}-01-01`, `${year}-12-31`);
  const holidays = new Set(publicHolidays(year, region).map((h) => h.start));
  const work = [...days].filter(([d, p]) => !off(p) && !holidays.has(d));
  const freeDays = events.filter(isFreeDay);
  const out = new Map<string, LeaveState>();
  for (const { id, leave } of people) {
    if (!leave?.days) continue;
    const carry = leave.carry[year] ?? 0;
    const total = leave.days + carry;
    // auch mitten im Familien-Urlaub: wer an dem Tag ohnehin frei hat, braucht keinen Urlaubstag
    const free = new Set(freeDays.filter((e) => e.memberIds.includes(id)).flatMap((e) => daysOf(e)));
    const planned = work.filter(([d, p]) => !free.has(d) && freeOn(p, [id]).length).length;
    out.set(id, { carry, total, planned, left: total - planned });
  }
  return out;
}
