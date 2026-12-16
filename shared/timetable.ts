// Stundenplan: Pruefung und Hilfen (rein). Wochentage 1 = Montag … 5 = Freitag.
import { cyclic } from './arrays.ts';
import { PASTELS } from './palette.ts';
import type { Member, Period, Timetable, TimetableCell } from './types.ts';
import { ageOn } from './birthdays.ts';
import { isDateKey, isTime } from './dates.ts';
import { cleanText } from './text.ts';
import { addDay, mondayKey } from './zone.ts';

export const SCHOOL_DAYS = [1, 2, 3, 4, 5] as const;
export const MAX_PERIODS = 12;
/** Pro Person: aktueller Plan + vorbereitete fuer spaetere Schuljahre */
export const MAX_PLANS_PER_MEMBER = 3;

/** Uebliche 45-Minuten-Stunden mit Pausen – nur Vorschlag, alles aenderbar */
export const DEFAULT_PERIODS: Period[] = (
  [
    ['08:00', '08:45'],
    ['08:50', '09:35'],
    ['09:55', '10:40'],
    ['10:45', '11:30'],
    ['11:50', '12:35'],
    ['12:40', '13:25'],
    ['13:35', '14:20'],
    ['14:25', '15:10'],
  ] as const
).map(([start, end]) => ({ start, end }));

export const cellKey = (day: number, period: number) => `${day}-${period}`;

const text = (v: unknown, max: number) => cleanText(v, max);

/** Fächerfarben: die Pastelltöne ohne Koralle – volle Kacheln in Koralle wirken rot, und Rot steht nur für Heute/Jetzt (docs/PRODUKT.md) */
const SUBJECT_COLORS = PASTELS.filter((p) => p.name !== 'Koralle') as unknown as typeof PASTELS;

/** Gleiches Fach = gleiche Farbe (Gross/Klein und Emoji egal) */
export function subjectColor(subject: string): string {
  const k = subject.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  let h = 0;
  for (const ch of k) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return cyclic(SUBJECT_COLORS, h).hex;
}

export type TimetableResult = { ok: true; v: Omit<Timetable, 'memberId'> } | { ok: false; error: string };

/** Prueft Eingaben vom Client. Leere Faecher werden entfernt. */
export function parseTimetable(input: unknown): TimetableResult {
  const b = (input && typeof input === 'object' ? input : {}) as { periods?: unknown; cells?: unknown; validFrom?: unknown };
  const validFrom = b.validFrom === undefined || b.validFrom === null || b.validFrom === '' ? null : b.validFrom;
  if (validFrom !== null && !isDateKey(validFrom)) return { ok: false, error: '„Gilt ab“: Datum prüfen' };
  if (!Array.isArray(b.periods) || b.periods.length === 0 || b.periods.length > MAX_PERIODS)
    return { ok: false, error: `1 bis ${MAX_PERIODS} Stunden angeben` };
  const periods: Period[] = [];
  for (const [i, p] of b.periods.entries()) {
    const { start, end } = (p ?? {}) as Partial<Period>;
    if (!isTime(start) || !isTime(end) || String(start) >= String(end))
      return { ok: false, error: `${i + 1}. Stunde: Zeit prüfen (HH:MM, Beginn vor Ende)` };
    const prev = periods[i - 1];
    if (prev && String(start) < prev.end) return { ok: false, error: `${i + 1}. Stunde beginnt vor dem Ende der vorigen` };
    periods.push({ start: String(start), end: String(end) });
  }
  const cells = parseCells(b.cells, periods.length);
  // A/B-Wochen: zweiter Plan + Startwoche (auf Montag gerundet)
  const ab = (input as { cellsB?: unknown; abStart?: unknown }) ?? {};
  if (ab.cellsB === undefined || ab.cellsB === null) return { ok: true, v: { validFrom, periods, cells } };
  if (!isDateKey(ab.abStart)) return { ok: false, error: 'A/B-Wochen: angeben, welche Woche die A-Woche ist' };
  return { ok: true, v: { validFrom, periods, cells, cellsB: parseCells(ab.cellsB, periods.length), abStart: mondayKey(ab.abStart) } };
}

function parseCells(v: unknown, periods: number): Record<string, TimetableCell> {
  const cells: Record<string, TimetableCell> = {};
  const raw = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  for (const [k, c] of Object.entries(raw)) {
    const m = /^([1-5])-(\d{1,2})$/.exec(k);
    if (!m || Number(m[2]) >= periods) continue;
    const subject = text((c as TimetableCell)?.subject, 40);
    const room = text((c as TimetableCell)?.room, 20);
    if (subject) cells[k] = room ? { subject, room } : { subject };
  }
  return cells;
}

// ---------- A/B-Wochen ----------

/** Montag der Woche (YYYY-MM-DD) */

/** Welche Woche ist am Tag `day`? null = keine A/B-Wochen. Wechsel jede Woche ab `abStart` (auch über Ferien hinweg). */
export function weekLetter(plan: Pick<Timetable, 'cellsB' | 'abStart'>, day: string): 'A' | 'B' | null {
  if (!plan.cellsB || !plan.abStart) return null;
  const weeks = Math.round((Date.parse(mondayKey(day)) - Date.parse(mondayKey(plan.abStart))) / (7 * 86400_000));
  return ((weeks % 2) + 2) % 2 === 0 ? 'A' : 'B';
}

/** Fächer der Woche von `day` (bei A/B-Wochen die passende) */
export const cellsFor = (plan: Pick<Timetable, 'cells' | 'cellsB' | 'abStart'>, day: string) =>
  weekLetter(plan, day) === 'B' ? plan.cellsB! : plan.cells;

/** Startwoche so wählen, dass die Woche von `day` die Woche `letter` ist („Diese Woche ist eine B-Woche“) */
export const abStartFor = (day: string, letter: 'A' | 'B') => (letter === 'A' ? mondayKey(day) : addDay(mondayKey(day), -7));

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

/** Bekommt diese Person einen Stundenplan? Nur Kinder: nicht mit Eltern-Login, nicht als Verwandte markiert, nicht volljaehrig (falls Geburtsdatum bekannt). */
export const canHaveTimetable = (m: Pick<Member, 'parent' | 'birthday' | 'relative'>, today: string) =>
  !m.parent && !m.relative && !(m.birthday && ageOn(m.birthday, today) >= 18);

/** Kind in dieser Familie? Dieselbe Regel wie beim Stundenplan. Nicht allgemein an ein verknüpftes Elternteil koppeln:
 *  Logins ohne eigene Person sind üblich (z. B. der Verwalter aus der Ersteinrichtung) – sonst gäbe es in solchen
 *  Familien gar keine Kinder mehr. Nur unbearbeitete Platzhalter der Ersteinrichtung warten auf ein verknüpftes Elternteil. */
export const isKidAmong = (
  m: Pick<Member, 'parent' | 'birthday' | 'relative' | 'placeholder'>,
  members: readonly Pick<Member, 'parent'>[],
  today: string,
) => canHaveTimetable(m, today) && (!m.placeholder || members.some((x) => x.parent));

/** Alle Kinder der Familie */
export const kidsAmong = <T extends Pick<Member, 'parent' | 'birthday' | 'relative' | 'placeholder'>>(
  members: readonly T[],
  today: string,
): T[] => members.filter((m) => isKidAmong(m, members, today));
