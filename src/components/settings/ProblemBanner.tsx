// Oben in den Einstellungen: was im Hintergrund nicht klappt, mit dem passenden Knopf (neu verbinden / ansehen).
// Ganz unter „Anzeige“ (dem ersten Reiter); auf den übrigen Reitern nur, was dort zu beheben ist, plus eine Zeile direkt zum passenden Reiter.
import { AlertTriangle, ChevronRight, LogIn } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useProblems } from '../../hooks';
import type { Problem } from '../../../shared/problems';
import { problemTab, splitProblems, type LookTab } from '../../lib/problemTabs';

export type { LookTab };

const LABEL: Record<LookTab | 'display', string> = {
  calendar: 'Kalender',
  admin: 'Verwaltung',
  account: 'Konto',
  features: 'Funktionen',
  display: 'Anzeige',
};

/** tab = offener Reiter; full = alle Hinweise (Anzeige). Sonst ganz nur, was hier zu beheben ist, und eine Zeile,
 *  die direkt zum Reiter der übrigen führt (onLook) – bei gemischten nach „Anzeige“ (onAll). */
export function ProblemBanner({
  tab,
  onLook,
  full,
  onAll,
}: {
  tab: string;
  onLook: (tab: LookTab) => void;
  full: boolean;
  onAll: () => void;
}) {
  const { canManage } = useApp();
  const problems = useProblems(canManage);
  if (!problems.length) return null;
  const { here, rest, restTab } = full ? { here: problems, rest: [], restTab: 'display' as const } : splitProblems(problems, tab);
  const n = rest.length;
  return (
    <>
      {here.length > 0 && (
        <div className="card problems" role="status" data-testid="problems">
          {here.map((p) => (
            <ProblemRow key={p.id} p={p} tab={tab} onLook={onLook} />
          ))}
        </div>
      )}
      {n > 0 && (
        <button
          className="card problems problems-line press"
          data-testid="problems-line"
          onClick={() => (restTab === 'display' ? onAll() : onLook(restTab))}
        >
          <AlertTriangle size={20} className="clash-ico" aria-hidden />
          <b className="grow">{n === 1 ? rest[0]!.title : `${n} Hinweise: etwas klappt nicht`}</b>
          <span className="muted">{LABEL[restTab]}</span>
          <ChevronRight size={20} aria-hidden />
        </button>
      )}
    </>
  );
}

function ProblemRow({ p, tab, onLook }: { p: Problem; tab: string; onLook: (tab: LookTab) => void }) {
  const target = problemTab(p);
  return (
    <div className="problem">
      <AlertTriangle size={20} className="clash-ico" />
      <div className="grow">
        <b>{p.title}</b>
        <span className="hint">{p.detail}</span>
      </div>
      {p.action === 'reconnect' && p.provider ? (
        <a className="btn sm" href={api.connectUrl(p.provider, p.memberId ?? null)}>
          <LogIn size={16} /> Neu verbinden
        </a>
      ) : (
        target !== 'display' &&
        target !== tab && (
          <button className="btn ghost sm" onClick={() => onLook(target)}>
            Ansehen
          </button>
        )
      )}
    </div>
  );
}
