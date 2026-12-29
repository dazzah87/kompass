// Wochenziel (rein): für ältere Kinder statt einzelner Sterne – „diese Woche N Aufgaben geschafft“, optional mit Taschengeld.
// Jedes Kind hat sein eigenes Ziel; Kompass vergleicht Geschwister nie miteinander (keine Ranglisten, Deci/Koestner/Ryan 1999).
// Gezählt wird wie bei den Sternen (je Aufgabe und Tag einmal, server/stars.ts) – die Sterne laufen im Hintergrund weiter,
// wer zurück auf Sterne schaltet, verliert nichts.
import { numberWord } from './numberWords.ts';

/** goal = Aufgaben je Woche (Mo–So); allowance = Taschengeld in Euro bei erreichtem Ziel (null = ohne) */
export interface WeekGoal {
  goal: number;
  allowance: number | null;
}

export const DEFAULT_GOAL = 15;
export const MAX_GOAL = 100;
export const MAX_ALLOWANCE = 500;
/** Höchstens so viele Kinder mit Wochenziel (Schutz gegen Unsinn) */
export const MAX_KIDS = 30;
export const MEMBER_ID = /^[\w-]{1,64}$/;

/** Taschengeld prüfen: 0,01–500 €, auf Cent gerundet; leer/0 = ohne */
export function parseAllowance(v: unknown): number | null | undefined {
  if (v === null || v === 0) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > MAX_ALLOWANCE) return undefined;
  const cents = Math.round(v * 100);
  return cents ? cents / 100 : null;
}

/** Ganze Liste prüfen (Person → Ziel); ungültige Einträge fallen weg. Kein Objekt ⇒ undefined (alte Liste behalten). */
export function parseWeekGoals(raw: unknown): Record<string, WeekGoal> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, WeekGoal> = {};
  for (const [id, v] of Object.entries(raw).slice(0, MAX_KIDS)) {
    if (!MEMBER_ID.test(id) || id === '__proto__' || !v || typeof v !== 'object') continue;
    const g = (v as { goal?: unknown }).goal;
    const allowance = parseAllowance((v as { allowance?: unknown }).allowance ?? null);
    if (typeof g !== 'number' || !Number.isInteger(g) || g < 1 || g > MAX_GOAL || allowance === undefined) continue;
    out[id] = { goal: g, allowance };
  }
  return out;
}

export interface GoalState {
  done: number;
  goal: number;
  left: number;
  reached: boolean;
  progress: number;
}

export function goalState(done: number, g: Pick<WeekGoal, 'goal'>): GoalState {
  const n = Math.max(0, Math.floor(done));
  return { done: n, goal: g.goal, left: Math.max(0, g.goal - n), reached: n >= g.goal, progress: Math.min(1, n / g.goal) };
}

/** „5 €“ / „2,50 €“ */
export const euro = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')} €`;

const tasks = (n: number) => (n === 1 ? 'eine Aufgabe' : `${numberWord(n)} Aufgaben`);

/** Zum Vorlesen und für VoiceOver */
export function goalSay(s: GoalState, allowance: number | null): string {
  if (s.reached) return `Wochenziel geschafft!${allowance ? ` Das Taschengeld ist verdient.` : ''}`;
  return `Wochenziel: Du hast ${tasks(s.done)} geschafft. Noch ${tasks(s.left)}.`;
}

/** Hinweis für die Eltern (Einstellungen → Kinder) */
export function goalHint(week: number, lastWeek: number, g: WeekGoal): string {
  const last = goalState(lastWeek, g).reached
    ? `letzte Woche geschafft${g.allowance ? ` (${euro(g.allowance)})` : ''}`
    : `letzte Woche ${lastWeek} von ${g.goal}`;
  return `Diese Woche ${week} von ${g.goal} · ${last}`;
}
