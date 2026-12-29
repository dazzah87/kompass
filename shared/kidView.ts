// Ansicht von „Mein Tag“ je Kind (rein): wächst mit – „Bilder“ für Kinder, die noch nicht lesen, „Liste“ für ältere.
// Diese Datei ist die eine Stelle, die festlegt, was zu einer Ansicht gehört. Eine weitere Ansicht = ein weiterer Eintrag in KID_VIEWS
// und ihr Fall in kidDayRules; alle anderen Dateien fragen nur kidDayRules. Eltern schalten um, Kompass nie von selbst.
import { ageOn } from './birthdays.ts';
import type { Member } from './types.ts';
import { DEFAULT_GOAL, MAX_KIDS, MEMBER_ID, type WeekGoal } from './weekGoal.ts';

/** In der Reihenfolge des Alters; id wird gespeichert (nie umbenennen) */
export const KID_VIEWS = [
  { id: 'pictures', label: 'Bilder' }, // große Bildkarten, Sterne sammeln – geht ohne Lesen
  { id: 'list', label: 'Liste' }, // Zeilen zum Abhaken und ein Ziel für die Woche statt einzelner Sterne
] as const;
export type KidViewId = (typeof KID_VIEWS)[number]['id'];

/** asked = Vorschlag „passt jetzt die Liste?“ ist beantwortet: selbst umgeschaltet oder „Nicht jetzt“ (kommt nicht wieder) */
export interface KidViewChoice {
  view: KidViewId;
  asked?: true;
}

const isView = (v: unknown): v is KidViewId => KID_VIEWS.some((x) => x.id === v);

/** Ganze Liste prüfen (Person → Ansicht); ungültige Einträge fallen weg (= Bilder). Kein Objekt ⇒ undefined (alte Liste behalten). */
export function parseKidViews(raw: unknown): Record<string, KidViewChoice> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, KidViewChoice> = {};
  for (const [id, v] of Object.entries(raw).slice(0, MAX_KIDS)) {
    if (!MEMBER_ID.test(id) || id === '__proto__' || !v || typeof v !== 'object') continue;
    const { view, asked } = v as { view?: unknown; asked?: unknown };
    if (isView(view)) out[id] = asked === true ? { view, asked: true } : { view };
  }
  return out;
}

interface TodoSettings {
  ranks: boolean;
  rewards: boolean;
  weekGoals: Record<string, WeekGoal>;
  kidViews?: Record<string, KidViewChoice>;
}

export const kidViewOf = (t: Pick<TodoSettings, 'kidViews'>, memberId: string): KidViewId => t.kidViews?.[memberId]?.view ?? 'pictures';

export interface KidDayRules {
  view: KidViewId;
  /** Ziel der Woche; null = einzelne Sterne */
  goal: WeekGoal | null;
  ranks: boolean;
  rewards: boolean;
}

/** Was sieht dieses Kind in „Mein Tag“? */
export function kidDayRules(t: TodoSettings, memberId: string): KidDayRules {
  const view = kidViewOf(t, memberId);
  if (view === 'list')
    return { view, goal: t.weekGoals[memberId] ?? { goal: DEFAULT_GOAL, allowance: null }, ranks: false, rewards: false };
  return { view, goal: null, ranks: t.ranks, rewards: t.rewards };
}

/** Ab diesem Alter schlägt Kompass den Eltern einmal die Liste vor (Lesen sitzt meist) */
export const LIST_FROM_AGE = 8;

/** Alter, wenn der Vorschlag dran ist, sonst null: Kind hat noch Bilder, ist alt genug und niemand hat „Nicht jetzt“ gesagt */
export function suggestList(t: Pick<TodoSettings, 'kidViews'>, m: Pick<Member, 'id' | 'birthday'>, today: string): number | null {
  if (!m.birthday || kidViewOf(t, m.id) !== 'pictures' || t.kidViews?.[m.id]?.asked) return null;
  const age = ageOn(m.birthday, today);
  return age >= LIST_FROM_AGE ? age : null;
}
