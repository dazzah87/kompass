// Oben in den Einstellungen: was im Hintergrund nicht klappt, mit dem passenden Knopf (neu verbinden / ansehen).
// Ganz nur unter „Allgemein“; auf den übrigen Reitern eine Zeile, die dorthin führt (am iPhone sonst ein großer Kasten überall).
import { AlertTriangle, ChevronRight, LogIn } from 'lucide-react';
import { api } from '../../api';
import { useApp } from '../../ctx';
import { useProblems } from '../../hooks';
import type { Problem } from '../../../shared/problems';

export type LookTab = 'calendar' | 'admin' | 'account';
const TAB: Partial<Record<Problem['action'], LookTab>> = { look: 'calendar', data: 'admin', account: 'account' };

/** onLook(tab): passender Reiter; full = alle Hinweise, sonst eine Zeile mit onAll (→ Allgemein) */
export function ProblemBanner({ onLook, full, onAll }: { onLook: (tab: LookTab) => void; full: boolean; onAll: () => void }) {
  const { canManage, isAdmin } = useApp();
  const problems = useProblems(canManage, isAdmin);
  if (!problems.length) return null;
  if (!full) {
    const n = problems.length;
    return (
      <button className="card problems problems-line press" data-testid="problems" onClick={onAll}>
        <AlertTriangle size={18} className="clash-ico" aria-hidden />
        <b className="grow">{n === 1 ? problems[0]!.title : `${n} Hinweise: etwas klappt nicht`}</b>
        <span className="muted">Allgemein</span><ChevronRight size={18} aria-hidden />
      </button>
    );
  }
  return (
    <div className="card problems" role="status" data-testid="problems">
      {problems.map((p) => {
        const tab = TAB[p.action];
        return (
          <div key={p.id} className="problem">
            <AlertTriangle size={18} className="clash-ico" />
            <div className="grow"><b>{p.title}</b><span className="hint">{p.detail}</span></div>
            {p.action === 'reconnect' && p.provider
              ? <a className="btn sm" href={api.connectUrl(p.provider, p.memberId ?? null)}><LogIn size={15} /> Neu verbinden</a>
              : tab && <button className="btn ghost sm" onClick={() => onLook(tab)}>Ansehen</button>}
          </div>
        );
      })}
    </div>
  );
}
