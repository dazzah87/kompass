// Wohin ein Hinweis am Zahnrad führt – und was ein Reiter davon selbst zeigt (keine Zeile, die im Kreis führt).
import type { Problem } from '../../shared/problems';

export type LookTab = 'calendar' | 'admin' | 'account';
const TAB: Partial<Record<Problem['action'], LookTab>> = { look: 'calendar', reconnect: 'calendar', data: 'admin', account: 'account' };

/** Reiter, auf dem sich der Hinweis beheben lässt; ohne (Ruhezustand, nur Info) „Allgemein“ */
export const problemTab = (p: Problem): LookTab | 'general' => TAB[p.action] ?? 'general';

/** Auf einem Reiter: `here` = Hinweise, die genau hier zu beheben sind (ganz zeigen, ohne „Ansehen“);
 *  `rest` = die übrigen als eine Zeile, die direkt zu ihrem gemeinsamen Reiter führt – sonst zu „Allgemein“. */
export function splitProblems(problems: Problem[], current: string): { here: Problem[]; rest: Problem[]; restTab: LookTab | 'general' } {
  const here = problems.filter((p) => problemTab(p) === current);
  const rest = problems.filter((p) => problemTab(p) !== current);
  const tabs = new Set(rest.map(problemTab));
  const restTab = tabs.size === 1 ? [...tabs][0]! : 'general';
  return { here, rest, restTab };
}
