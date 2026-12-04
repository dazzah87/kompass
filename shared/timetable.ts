// Stundenplan: Pruefung und Hilfen (rein). Wochentage 1 = Montag … 5 = Freitag.
import { cyclic } from './arrays.ts';
import { PASTELS } from './palette.ts';
import type { Member, Period, Timetable, TimetableCell } from './types.ts';
import { ageOn } from './birthdays.ts';
import { isDateKey } from './dates.ts';
import { cleanText } from './text.ts';

export const SCHOOL_DAYS = [1, 2, 3, 4, 5] as const;
export const MAX_PERIODS = 12;
/** Pro Person: aktueller Plan + vorbereitete fuer spaetere Schuljahre */
export const MAX_PLANS_PER_MEMBER = 3;

/** Uebliche 45-Minuten-Stunden mit Pausen – nur Vorschlag, alles aenderbar */
export const DEFAULT_PERIODS: Period[] = ([
  ['08:00', '08:45'], ['08:50', '09:35'], ['09:55', '10:40'], ['10:45', '11:30'],
  ['11:50', '12:35'], ['12:40', '13:25'], ['13:35', '14:20'], ['14:25', '15:10'],
] as const).map(([start, end]) => ({ start, end }));

export const cellKey = (day: number, period: number) => `${day}-${period}`;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const text = (v: unknown, max: number) => cleanText(v, max);

/** Gleiches Fach = gleiche Farbe (Gross/Klein und Emoji egal) */
export function subjectColor(subject: string): string {
  const k = subject.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  let h = 0;
  for (const ch of k) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return cyclic(PASTELS, h).hex;
}

export type TimetableResult = { ok: true; v: Omit<Timetable, 'memberId'> } | { ok: false; error: string };

/** Prueft Eingaben vom Client. Leere Faecher werden entfernt. */
export function parseTimetable(input: unknown): TimetableResult {
  const b = (input && typeof input === 'object' ? input : {}) as { periods?: unknown; cells?: unknown; validFrom?: unknown };
  const validFrom = b.validFrom === undefined || b.validFrom === null || b.validFrom === '' ? null : b.validFrom;
  if (validFrom !== null && !isDateKey(validFrom)) return { ok: false, error: '„Gilt ab“: Datum prüfen' };
  if (!Array.isArray(b.periods) || b.periods.length === 0 || b.periods.length > MAX_PERIODS) return { ok: false, error: `1 bis ${MAX_PERIODS} Stunden angeben` };
  const periods: Period[] = [];
  for (const [i, p] of b.periods.entries()) {
    const { start, end } = (p ?? {}) as Partial<Period>;
    if (!TIME.test(String(start)) || !TIME.test(String(end)) || String(start) >= String(end)) return { ok: false, error: `${i + 1}. Stunde: Zeit prüfen (HH:MM, Beginn vor Ende)` };
    const prev = periods[i - 1];
    if (prev && String(start) < prev.end) return { ok: false, error: `${i + 1}. Stunde beginnt vor dem Ende der vorigen` };
    periods.push({ start: String(start), end: String(end) });
  }
  const cells: Record<string, TimetableCell> = {};
  const raw = (b.cells && typeof b.cells === 'object' ? b.cells : {}) as Record<string, unknown>;
  for (const [k, c] of Object.entries(raw)) {
    const m = /^([1-5])-(\d{1,2})$/.exec(k);
    if (!m || Number(m[2]) >= periods.length) continue;
    const subject = text((c as TimetableCell)?.subject, 40);
    const room = text((c as TimetableCell)?.room, 20);
    if (subject) cells[k] = room ? { subject, room } : { subject };
  }
  return { ok: true, v: { validFrom, periods, cells } };
}

// ---------- Welcher Plan gilt wann? (mehrere Plaene pro Person, z. B. ab Einschulung / neuem Schuljahr) ----------

const from = (t: Timetable) => t.validFrom ?? '';

/** Plan, der am Tag `day` (YYYY-MM-DD) gilt: der mit dem spaetesten Startdatum, das nicht in der Zukunft liegt. */
export function planFor(plans: Timetable[], memberId: string, day: string): Timetable | undefined {
  return plans.filter((t) => t.memberId === memberId && from(t) <= day).sort((a, b) => from(b).localeCompare(from(a)))[0];
}

/** Naechster Plan, der erst nach `day` beginnt (fuer „neuer Plan ab …“). */
export function upcomingPlan(plans: Timetable[], memberId: string, day: string): Timetable | undefined {
  return plans.filter((t) => t.memberId === memberId && from(t) > day).sort((a, b) => from(a).localeCompare(from(b)))[0];
}

/** Gleicher Plan (Person + Startdatum)? */
export const samePlan = (a: Pick<Timetable, 'memberId' | 'validFrom'>, b: Pick<Timetable, 'memberId' | 'validFrom'>) =>
  a.memberId === b.memberId && (a.validFrom ?? null) === (b.validFrom ?? null);

/** Bekommt diese Person einen Stundenplan? Nur Kinder: nicht mit Eltern-Login, nicht volljaehrig (falls Geburtsdatum bekannt). */
export const canHaveTimetable = (m: Pick<Member, 'parent' | 'birthday'>, today: string) =>
  !m.parent && !(m.birthday && ageOn(m.birthday, today) >= 18);
